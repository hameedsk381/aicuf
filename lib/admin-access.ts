import { cookies } from "next/headers"
import { NextResponse } from "next/server"
import { readSession } from "./session"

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
