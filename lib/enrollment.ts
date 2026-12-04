import { SignJWT } from "jose/jwt/sign"
import type { NextResponse } from "next/server"
import { jwtSecret } from "./session"

export async function allowPasskeyEnrollment(response: NextResponse, kind: "member" | "voter", account: string, version = 0) {
  const token = await new SignJWT({ purpose: kind + "-enrollment", account, version })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("30m")
    .sign(jwtSecret())
  response.cookies.set(kind + "Enrollment", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 30 * 60,
    path: "/api/auth/passkey",
  })
  return response
}
