import { jwtSecret } from "@/lib/session"
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { registrations, passkeyCredentials } from '@/lib/db/schema';
import { and, eq, inArray } from 'drizzle-orm';
import { generateAuthenticationOptions, verifyAuthenticationResponse } from '@simplewebauthn/server';
import { redis } from '@/lib/redis';

function credentialIds(stored: string) {
    const decoded = Buffer.from(stored, "base64")
    const legacy = decoded.toString("utf8")
    const canonical = decoded.toString("base64url")
    return /^[a-zA-Z0-9_-]+$/.test(legacy) ? [canonical, legacy] : [canonical]
}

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

export async function POST(req: Request) {
    try {
        const { email, step, assertionResponse } = await req.json();
        if (typeof email !== 'string' || email.length > 255) {
            return NextResponse.json({ error: 'Valid email required' }, { status: 400 });
        }

        // Step 1: generate authentication options
        if (step === 'options') {
            const user = await db.query.registrations.findFirst({ where: eq(registrations.emailId, email) });
            if (!user) {
                return NextResponse.json({ error: 'User not found' }, { status: 404 });
            }
            const credentials = await db.select().from(passkeyCredentials).where(eq(passkeyCredentials.userId, user.id));

            if (credentials.length === 0) {
                return NextResponse.json({ error: 'No passkeys registered for this user' }, { status: 404 });
            }

            const allowCredentials = [...new Set(credentials.flatMap(({ credentialId }) => credentialIds(credentialId)))]
                .map((id) => ({ id }))

            const options = await generateAuthenticationOptions({
                rpID: getRpID(),
                userVerification: 'preferred',
                timeout: 60000,
                allowCredentials,
            });

            if (!await redis.set(`member_login_challenge:${email}`, options.challenge, 'EX', 60)) {
                return NextResponse.json({ error: 'Passkey login is temporarily unavailable' }, { status: 503 });
            }

            return NextResponse.json(options);
        }

        // Step 2: verify assertion response
        if (step === 'verify' && assertionResponse) {
            const expectedChallenge = await redis.take(`member_login_challenge:${email}`);
            if (!expectedChallenge) {
                return NextResponse.json({ error: 'Challenge expired or not found' }, { status: 400 });
            }

            const user = await db.query.registrations.findFirst({ where: eq(registrations.emailId, email) });
            if (!user) {
                return NextResponse.json({ error: 'User not found' }, { status: 404 });
            }

            if (typeof assertionResponse.id !== "string") {
                return NextResponse.json({ error: "Invalid credential" }, { status: 400 })
            }
            const id = assertionResponse.id
            const ids = [id, Buffer.from(id, "base64url").toString("base64"), Buffer.from(id).toString("base64")]
            const storedCred = await db.select().from(passkeyCredentials).where(and(
                inArray(passkeyCredentials.credentialId, ids), eq(passkeyCredentials.userId, user.id),
            ));

            if (storedCred.length === 0) {
                return NextResponse.json({ error: 'Credential not registered' }, { status: 404 });
            }

            const verification = await verifyAuthenticationResponse({
                response: assertionResponse,
                expectedChallenge,
                expectedOrigin: getExpectedOrigin(),
                expectedRPID: getRpID(),
                credential: {
                    id,
                    publicKey: new Uint8Array(Buffer.from(storedCred[0].publicKey, 'base64')),
                    counter: storedCred[0].counter,
                },
            });

            if (!verification.verified) {
                return NextResponse.json({ error: 'Authentication failed' }, { status: 400 });
            }

            const { newCounter } = verification.authenticationInfo;
            await db.update(passkeyCredentials).set({ counter: newCounter }).where(eq(passkeyCredentials.id, storedCred[0].id));

            // Issue JWT (reuse same secret as password login)

            const { SignJWT } = await import('jose/jwt/sign');
            const token = await new SignJWT({
                id: storedCred[0].userId,
                email,
            })
                .setProtectedHeader({ alg: 'HS256' })
                .setExpirationTime('24h')
                .sign(jwtSecret());
            const response = NextResponse.json({ success: true });
            response.cookies.set('token', token, {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'lax',
                maxAge: 60 * 60 * 24,
                path: '/',
            });


            return response;
        }

        return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
    } catch (error) {
        console.error('Passkey login error:', error);
        return NextResponse.json({
            error: 'Login failed'
        }, { status: 500 });
    }
}
