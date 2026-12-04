import { readSession } from "@/lib/session"
import { redis } from "@/lib/redis"
import { NextRequest, NextResponse } from 'next/server'
import { db, schema } from '@/lib/db'
import { eq } from 'drizzle-orm'
import { generateRegistrationOptions, verifyRegistrationResponse } from '@simplewebauthn/server'
import { normalizeVoterId, getRpID, getExpectedOrigin, validateOrigin } from '@/lib/webauthn-utils'

export async function POST(req: NextRequest) {
  try {
    const origin = req.headers.get('origin')
    validateOrigin(origin)

    const { voterId: input, step, attestationResponse } = await req.json()
    const voterId = normalizeVoterId(input)

    if (!voterId) {
      return NextResponse.json({ error: 'Voter ID is required' }, { status: 400 })
    }

    const voter = await db.query.voters.findFirst({ where: eq(schema.voters.voterId, voterId) })
    if (!voter || voter.status === "rejected") {
      return NextResponse.json({ error: "Voter is unavailable for enrollment" }, { status: 403 })
    }
    const enrollment = await readSession(req.cookies.get("voterEnrollment")?.value)
    const session = await readSession(req.cookies.get("voterToken")?.value)
    const signedIn = session?.id === voter.id && session.voterId === voterId &&
      (session.version ?? 0) === voter.sessionVersion
    const canEnroll = enrollment?.purpose === "voter-enrollment" && enrollment.account === String(voter.id) &&
      enrollment.version === voter.sessionVersion
    if (!signedIn && !canEnroll) {
      return NextResponse.json({ error: "Voter enrollment session required" }, { status: 403 })
    }
    const challengeKey = `voter_register_challenge:${voter.id}:${voter.sessionVersion}`

    if (step === 'options') {
      const options = await generateRegistrationOptions({
        rpName: 'APTSAICUF',
        rpID: getRpID(),
        userID: new Uint8Array(Buffer.from(voter.id.toString())),
        userName: voter.voterId,
        timeout: 60000,
        attestationType: 'none',
        authenticatorSelection: {
          residentKey: 'required',
          userVerification: 'required',
          authenticatorAttachment: 'platform',
        },
      })

      if (!await redis.set(challengeKey, options.challenge, 'EX', 60)) {
        return NextResponse.json({ error: 'Passkey setup is temporarily unavailable' }, { status: 503 })
      }

      return NextResponse.json(options)
    }

    if (step === 'verify' && attestationResponse) {
      const expectedChallenge = await redis.take(challengeKey)
      if (!expectedChallenge) {
        return NextResponse.json({ error: 'Challenge expired or not found' }, { status: 400 })
      }

      const verification = await verifyRegistrationResponse({
        response: attestationResponse,
        expectedChallenge,
        expectedOrigin: getExpectedOrigin(),
        expectedRPID: getRpID(),
        requireUserVerification: true,
      })

      if (!verification.verified) {
        return NextResponse.json({ error: 'Registration verification failed' }, { status: 400 })
      }

      const { credential } = verification.registrationInfo

      const credentialData = {
        voterId: voter.id,
        credentialId: credential.id, // store base64url as-is
        publicKey: Buffer.from(credential.publicKey).toString('base64'),
        counter: credential.counter,
        transports: Array.isArray(credential.transports) ? credential.transports.join(',') : null,
      }

      const created = await db.transaction(async (tx) => {
        const [current] = await tx.select().from(schema.voters).where(eq(schema.voters.id, voter.id)).for("update")
        if (!current || current.status === "rejected" || current.sessionVersion !== voter.sessionVersion) return false
        await tx.insert(schema.voterPasskeyCredentials).values(credentialData)
        return true
      })
      if (!created) return NextResponse.json({ error: "Voter enrollment has expired" }, { status: 403 })

      const res = NextResponse.json({ success: true })
      res.cookies.set('voterEnrollment', '', { maxAge: 0, path: '/api/auth/passkey' })
      return res
    }

    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  } catch (error) {
    console.error('Voter passkey registration error:', error)
    return NextResponse.json({ error: 'Registration failed' }, { status: 500 })
  }
}
