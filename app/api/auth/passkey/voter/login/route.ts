import { randomBytes } from "node:crypto"
import { checkRateLimit } from "@/lib/rate-limit"
import { NextRequest, NextResponse } from "next/server"
import { and, eq, inArray, or, sql } from "drizzle-orm"
import { SignJWT } from "jose/jwt/sign"
import { generateAuthenticationOptions, verifyAuthenticationResponse } from "@simplewebauthn/server"
import { db, schema } from "@/lib/db"
import { redis } from "@/lib/redis"
import { jwtSecret } from "@/lib/session"
import { getExpectedOrigin, getRpID, normalizeVoterId } from "@/lib/webauthn-utils"

const loginPath = "/api/auth/passkey/voter/login"
const attemptCookie = (attempt: string) => `voterAttempt_${attempt}`
const loginKey = (id: number, attempt: string, proof: string, version: number) =>
  `voter_login_challenge:${id}:${version}:${attempt}:${proof}`

export async function POST(request: NextRequest) {
  try {
    const { voterId: input, step, assertionResponse, attemptId } = await request.json().catch(() => ({}))
    if (step !== "options" && step !== "verify") {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }
    const ip = request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || request.headers.get("x-real-ip") || "unknown"
    const rate = await checkRateLimit(`voter-login:${ip}:${step}`, { interval: 60000, maxRequests: 120 })
    if (!rate.success) return NextResponse.json({ error: "Too many requests. Try again shortly." }, { status: 429 })
    // Voters may type their voter ID or their verified electoral-roll ID.
    const identifier = normalizeVoterId(input)
    if (!identifier || identifier.length > 255) {
      return NextResponse.json({ error: "Valid voter ID or roll ID required" }, { status: 400 })
    }
    const [voter] = await db.select().from(schema.voters).where(or(
      sql`upper(trim(${schema.voters.voterId})) = ${identifier}`,
      sql`upper(trim(${schema.voters.rollId})) = ${identifier}`,
    )).limit(1)
    if (!voter) {
      return NextResponse.json({ error: "Voter ID or roll ID not found" }, { status: 404 })
    }
    if (voter.status !== "approved") {
      return NextResponse.json({ error: "Voter is not approved to vote" }, { status: 403 })
    }

    if (step === "options") {
      const credentials = await db.select().from(schema.voterPasskeyCredentials)
        .where(eq(schema.voterPasskeyCredentials.voterId, voter.id))
      if (!credentials.length) {
        return NextResponse.json({ error: "No passkey registered for this voter" }, { status: 404 })
      }
      const options = await generateAuthenticationOptions({
        rpID: getRpID(),
        userVerification: "required",
        timeout: 60000,
        allowCredentials: credentials.map(({ credentialId }) => ({
          id: Buffer.from(credentialId, "base64").toString("base64url"),
        })),
      })
      const attempt = randomBytes(18).toString("hex")
      const proof = randomBytes(24).toString("hex")
      const key = loginKey(voter.id, attempt, proof, voter.sessionVersion)
      if (!await redis.set(key, options.challenge, "EX", 60)) {
        return NextResponse.json({ error: "Passkey login is temporarily unavailable" }, { status: 503 })
      }
      const response = NextResponse.json({ ...options, attemptId: attempt })
      response.cookies.set(attemptCookie(attempt), proof, {
        httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict",
        maxAge: 60, path: loginPath,
      })
      return response
    }

    if (typeof attemptId !== "string" || !/^[a-f0-9]{36}$/.test(attemptId) ||
        typeof assertionResponse?.id !== "string") {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }
    const proof = request.cookies.get(attemptCookie(attemptId))?.value
    if (!proof || !/^[a-f0-9]{48}$/.test(proof)) {
      return NextResponse.json({ error: "Passkey login attempt expired" }, { status: 400 })
    }
    const challengeKey = loginKey(voter.id, attemptId, proof, voter.sessionVersion)
    const expectedChallenge = await redis.get(challengeKey)
    if (!expectedChallenge) return NextResponse.json({ error: "Challenge expired" }, { status: 400 })

    const credentialId = assertionResponse.id
    const [stored] = await db.select().from(schema.voterPasskeyCredentials).where(and(
      eq(schema.voterPasskeyCredentials.voterId, voter.id),
      inArray(schema.voterPasskeyCredentials.credentialId, [credentialId, Buffer.from(credentialId, "base64url").toString("base64")]),
    ))
    if (!stored) return NextResponse.json({ error: "Credential not registered" }, { status: 403 })

    const verification = await verifyAuthenticationResponse({
      response: assertionResponse,
      expectedChallenge,
      expectedOrigin: getExpectedOrigin(),
      expectedRPID: getRpID(),
      requireUserVerification: true,
      credential: {
        id: credentialId,
        publicKey: Buffer.from(stored.publicKey, "base64"),
        counter: stored.counter,
      },
    })
    if (!verification.verified) return NextResponse.json({ error: "Authentication failed" }, { status: 403 })

    if (await redis.take(challengeKey) !== expectedChallenge) {
      return NextResponse.json({ error: "Challenge expired" }, { status: 400 })
    }
    const updated = await db.transaction(async (tx) => {
      const [current] = await tx.select().from(schema.voters).where(eq(schema.voters.id, voter.id)).for("update")
      if (!current || current.status !== "approved" || current.sessionVersion !== voter.sessionVersion) return false
      const [credential] = await tx.update(schema.voterPasskeyCredentials).set({ counter: verification.authenticationInfo.newCounter })
        .where(and(eq(schema.voterPasskeyCredentials.id, stored.id), eq(schema.voterPasskeyCredentials.counter, stored.counter)))
        .returning({ id: schema.voterPasskeyCredentials.id })
      return Boolean(credential)
    })
    if (!updated) return NextResponse.json({ error: "Passkey changed. Sign in again." }, { status: 401 })

    const token = await new SignJWT({ id: voter.id, voterId: voter.voterId, version: voter.sessionVersion })
      .setJti(randomBytes(16).toString("hex"))
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("24h")
      .sign(jwtSecret())
    const response = NextResponse.json({ success: true, voterId: voter.voterId })
    response.cookies.set("voterToken", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 86400,
      path: "/",
    })
    response.cookies.set(attemptCookie(attemptId), "", { maxAge: 0, path: loginPath })
    return response
  } catch (error) {
    console.error("Voter passkey login failed", error)
    return NextResponse.json({ error: "Login failed" }, { status: 500 })
  }
}
