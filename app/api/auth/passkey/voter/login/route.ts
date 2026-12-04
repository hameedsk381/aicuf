import { NextResponse } from "next/server"
import { and, eq, inArray } from "drizzle-orm"
import { SignJWT } from "jose/jwt/sign"
import { generateAuthenticationOptions, verifyAuthenticationResponse } from "@simplewebauthn/server"
import { db, schema } from "@/lib/db"
import { redis } from "@/lib/redis"
import { jwtSecret } from "@/lib/session"
import { getExpectedOrigin, getRpID, normalizeVoterId } from "@/lib/webauthn-utils"

export async function POST(request: Request) {
  try {
    const { voterId: input, step, assertionResponse } = await request.json()
    const voterId = normalizeVoterId(input)
    if (!voterId || voterId.length > 255) {
      return NextResponse.json({ error: "Valid voter ID required" }, { status: 400 })
    }
    const voter = await db.query.voters.findFirst({ where: eq(schema.voters.voterId, voterId) })
    if (!voter || voter.status !== "approved") {
      return NextResponse.json({ error: "Voter is not approved to vote" }, { status: 403 })
    }

    const challengeKey = `voter_login_challenge:${voter.id}`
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
      if (!await redis.set(challengeKey, options.challenge, "EX", 60)) {
        return NextResponse.json({ error: "Passkey login is temporarily unavailable" }, { status: 503 })
      }
      return NextResponse.json(options)
    }

    if (step !== "verify" || typeof assertionResponse?.id !== "string") {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }
    const expectedChallenge = await redis.take(challengeKey)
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

    await db.update(schema.voterPasskeyCredentials).set({ counter: verification.authenticationInfo.newCounter })
      .where(eq(schema.voterPasskeyCredentials.id, stored.id))

    const token = await new SignJWT({ id: voter.id, voterId })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("24h")
      .sign(jwtSecret())
    const response = NextResponse.json({ success: true })
    response.cookies.set("voterToken", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 86400,
      path: "/",
    })
    return response
  } catch (error) {
    console.error("Voter passkey login failed", error)
    return NextResponse.json({ error: "Login failed" }, { status: 500 })
  }
}
