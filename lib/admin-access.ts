import { createHash, timingSafeEqual } from "node:crypto"
import { cookies, headers } from "next/headers"
import { NextResponse } from "next/server"
import { readSession } from "./session"

export const ELECTION_API_NAME = "APTSAICUF Leadership Election 2026"

export async function requireElectionAdmin() {
  const authorization = headers().get("authorization")
  if (authorization === null) return { denied: await requireAdmin(), apiKey: false }

  const digest = process.env.ELECTION_API_KEY_SHA256
  const key = authorization.match(/^Bearer ([a-f0-9]{64})$/i)?.[1]
  if (digest && /^[a-f0-9]{64}$/.test(digest) && key && timingSafeEqual(
    Buffer.from(digest, "hex"), createHash("sha256").update(key).digest(),
  )) return { denied: null, apiKey: true }

  return {
    denied: NextResponse.json({ message: "Invalid election API key" }, {
      status: 401, headers: { "Cache-Control": "private, no-store" },
    }),
    apiKey: false,
  }
}

export async function requireAdmin() {
  const session = await readSession(cookies().get("token")?.value)
  if (session?.role === "admin" && typeof session.id === "number" && typeof session.email === "string") {
    return null
  }
  return NextResponse.json(
    { success: false, message: session ? "Administrator access required" : "Authentication required" },
    { status: session ? 403 : 401, headers: { "Cache-Control": "private, no-store" } },
  )
}
