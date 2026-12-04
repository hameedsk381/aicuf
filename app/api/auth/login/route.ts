import { checkRateLimit } from "@/lib/rate-limit"
import { jwtSecret } from "@/lib/session"
import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { registrations } from "@/lib/db/schema"
import { eq } from "drizzle-orm"
import bcrypt from "bcryptjs"
import { SignJWT } from "jose/jwt/sign"


export async function POST(req: Request) {
  try {
    const { email, password, requireAdmin } = await req.json().catch(() => ({}))
    const ip = req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "unknown"
    const limit = await checkRateLimit(`login:${ip}`, { interval: 60000, maxRequests: 15 })
    if (!limit.success) {
      return NextResponse.json({ error: "Too many login attempts. Try again shortly." }, { status: 429 })
    }

    if (typeof email !== "string" || email.length > 255 || typeof password !== "string" || password.length > 1024) {
      return NextResponse.json({ error: "Email and password are required" }, { status: 400 })
    }

    // Find user by email
    const user = await db.query.registrations.findFirst({
      where: eq(registrations.emailId, email),
    })

    if (!user) {
      return NextResponse.json({ error: "Invalid credentials" }, { status: 401 })
    }

    // Check if admin role is required (for admin login)
    if (requireAdmin && user.role !== 'admin') {
      return NextResponse.json({ error: "Access denied. Admin privileges required." }, { status: 403 })
    }

    // Check if user has a password set
    if (!user.password) {
      return NextResponse.json(
        { error: "Account exists but no password set. Please contact admin." },
        { status: 401 }
      )
    }

    // Verify password
    const isValid = await bcrypt.compare(password, user.password)

    if (!isValid) {
      return NextResponse.json({ error: "Invalid credentials" }, { status: 401 })
    }

    // Generate JWT
    const token = await new SignJWT({
      id: user.id,
      email: user.emailId,
      role: user.role
    })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("24h")
      .sign(jwtSecret())

    // Create response with cookie
    const response = NextResponse.json({ success: true, role: user.role })

    response.cookies.set("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24, // 24 hours
      path: "/",
    })

    return response

  } catch (error) {
    console.error("Login error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
