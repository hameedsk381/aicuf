import { readSession } from "@/lib/session"
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { registrations, passkeyCredentials } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';
import { generateRegistrationOptions, verifyRegistrationResponse } from '@simplewebauthn/server';
import { redis } from '@/lib/redis';

// Get rpID from environment - use hostname from NEXT_PUBLIC_SITE_URL
function getRpID(): string {
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://aptsaicuf.com';
    try {
        return new URL(siteUrl).hostname;
    } catch {
        return 'aptsaicuf.com';
    }
}

// Get expected origin
function getExpectedOrigin(): string {
    return process.env.NEXT_PUBLIC_SITE_URL || 'https://aptsaicuf.com';
}

export async function POST(req: NextRequest) {
    try {
        const { email, step, attestationResponse } = await req.json();

        const session = await readSession(req.cookies.get("token")?.value)
        const enrollment = await readSession(req.cookies.get("memberEnrollment")?.value)
        const accountId = session?.id ?? (enrollment?.purpose === "member-enrollment" ? Number(enrollment.account) : null)
        if (typeof email !== "string" || typeof accountId !== "number" || !Number.isSafeInteger(accountId)) {
            return NextResponse.json({ error: "Sign in to set up a passkey" }, { status: 403 })
        }
        const user = await db.query.registrations.findFirst({ where: eq(registrations.id, accountId) })
        if (!user || user.emailId.toLowerCase() !== email.trim().toLowerCase()) {
            return NextResponse.json({ error: "Sign in to set up a passkey for this account" }, { status: 403 })
        }
        const challengeKey = `member_register_challenge:${user.id}`

        if (step === 'options') {
            const options = await generateRegistrationOptions({
                rpName: 'AICUF',
                rpID: getRpID(),
                userID: new TextEncoder().encode(user.id.toString()),
                userName: user.emailId,
                timeout: 60000,
                attestationType: 'none',
                authenticatorSelection: {
                    residentKey: 'preferred',
                    userVerification: 'preferred',
                },
            });

            if (!await redis.set(challengeKey, options.challenge, 'EX', 60)) {
                return NextResponse.json({ error: 'Passkey setup is temporarily unavailable' }, { status: 503 });
            }

            return NextResponse.json(options);
        }

        // Step 2: verify registration response and store credential
        if (step === 'verify' && attestationResponse) {
            const expectedChallenge = await redis.take(challengeKey);
            if (!expectedChallenge) {
                return NextResponse.json({ error: 'Challenge expired or not found' }, { status: 400 });
            }

            const verification = await verifyRegistrationResponse({
                response: attestationResponse,
                expectedChallenge,
                expectedOrigin: getExpectedOrigin(),
                expectedRPID: getRpID(),
            });

            if (!verification.verified) {
                return NextResponse.json({ error: 'Registration verification failed' }, { status: 400 });
            }

            const { credential } = verification.registrationInfo;

            const credentialData = {
                userId: user.id,
                credentialId: credential.id,
                publicKey: Buffer.from(credential.publicKey).toString('base64'),
                counter: credential.counter,
            };

            await db.insert(passkeyCredentials).values(credentialData);


            const response = NextResponse.json({ success: true })
            response.cookies.set('memberEnrollment', '', { maxAge: 0, path: '/api/auth/passkey' })
            return response
        }

        return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
    } catch (error) {
        console.error('Passkey registration error:', error);
        return NextResponse.json({
            error: 'Registration failed'
        }, { status: 500 });
    }
}
