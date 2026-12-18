import { createHash, createHmac, randomInt } from "node:crypto"
import { eq } from "drizzle-orm"
import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { db, schema } from "@/lib/db"
import { getCurrentElection, votingIsOpen } from "@/lib/election"
import { sendEmail, validateEmailDeliverability } from "@/lib/email"
import { checkRateLimit } from "@/lib/rate-limit"
import { getRedisClient } from "@/lib/redis"
import { jwtSecret, readSession } from "@/lib/session"
import { voterEmailScope } from "@/lib/voter-email-verification"

const electionId = z.number().int().positive()
const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("send"), electionId, email: z.string().trim().max(254).pipe(z.email()) }),
  z.object({ action: z.literal("verify"), electionId, code: z.string().regex(/^\d{6}$/) }),
])

const verifyCode = `
  local expected = redis.call('HGET', KEYS[1], 'digest')
  if not expected then return 0 end
  if expected == ARGV[1] then
    redis.call('DEL', KEYS[1])
    redis.call('SET', KEYS[2], '1', 'EX', 1800)
    return 1
  end
  if redis.call('HINCRBY', KEYS[1], 'attempts', 1) >= 5 then redis.call('DEL', KEYS[1]) end
  return 0
`

function failure(message: string, status: number) {
  return NextResponse.json({ message }, { status })
}

export async function POST(request: NextRequest) {
  const token = request.cookies.get("voterToken")?.value
  const session = await readSession(token)
  if (!token || typeof session?.id !== "number" || typeof session.voterId !== "string") {
    return failure("Sign in with your passkey first.", 401)
  }
  const parsed = input.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return failure("Enter a valid email address or six-digit code.", 400)
  const action = parsed.data

  try {
    const election = await getCurrentElection()
    if (!election || election.id !== action.electionId || !votingIsOpen(election)) {
      return failure("Voting is closed.", 409)
    }
    const [voter] = await db.select().from(schema.voters).where(eq(schema.voters.id, session.id))
    if (!voter || voter.voterId !== session.voterId || voter.sessionVersion !== (session.version ?? 0) || voter.status !== "approved") {
      return failure("Your voting session has expired. Sign in again.", 401)
    }

    const scope = voterEmailScope(token, election.id)
    const challengeKey = `${scope}:challenge`
    const verifiedKey = `${scope}:verified`
    const digest = (code: string) => createHmac("sha256", jwtSecret()).update(`${scope}:${code}`).digest("hex")
    const redis = getRedisClient()
    if (action.action === "verify") {
      const verified = await redis.eval(verifyCode, 2, challengeKey, verifiedKey, digest(action.code))
      return verified === 1 ? NextResponse.json({ success: true }) : failure("That code is incorrect or expired. Request a new code if needed.", 400)
    }

    const invalidEmail = await validateEmailDeliverability(action.email)
    if (invalidEmail) return failure(invalidEmail, 400)

    const cooldownKey = `voter-email-cooldown:${voter.id}`
    if (!await redis.set(cooldownKey, "1", "EX", 60, "NX")) {
      return failure("Wait one minute before requesting another code.", 429)
    }
    const recipientDigest = createHash("sha256").update(action.email.toLowerCase()).digest("hex")
    const limit = { interval: 3600000, maxRequests: 5 }
    const voterLimit = await checkRateLimit(`voter-email:voter:${voter.id}`, limit)
    const recipientLimit = await checkRateLimit(`voter-email:recipient:${recipientDigest}`, limit)
    if (!voterLimit.success || !recipientLimit.success) {
      await redis.del(cooldownKey)
      return failure("Too many code requests. Try again later.", 429)
    }

    const code = String(randomInt(0, 1000000)).padStart(6, "0")
    const sent = await sendEmail({
      to: action.email,
      subject: "Your APTSAICUF voting verification code",
      text: `Your voting verification code is ${code}. It expires in 10 minutes. If you did not request it, you can ignore this email.`,
    })
    if (!sent) {
      await redis.del(cooldownKey)
      return failure("Could not send a verification code. Please try again shortly.", 503)
    }

    await redis.eval(`
      redis.call('HSET', KEYS[1], 'digest', ARGV[1], 'attempts', 0)
      redis.call('EXPIRE', KEYS[1], 600)
      redis.call('DEL', KEYS[2])
      return 1
    `, 2, challengeKey, verifiedKey, digest(code))
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Voter email verification failed", error instanceof Error ? error.name : "Unknown error")
    return failure("Email verification is temporarily unavailable.", 503)
  }
}
