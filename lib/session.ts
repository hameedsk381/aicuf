import { jwtVerify } from "jose/jwt/verify"

export function jwtSecret() {
  const secret = process.env.JWT_SECRET
  if (!secret || secret.length < 32) throw new Error("JWT_SECRET must contain at least 32 characters")
  return new TextEncoder().encode(secret)
}

export async function readSession(token?: string) {
  if (!token) return null
  try {
    const { payload } = await jwtVerify(token, jwtSecret(), { algorithms: ["HS256"] })
    return payload
  } catch {
    return null
  }
}
