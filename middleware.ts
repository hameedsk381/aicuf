import { NextRequest, NextResponse } from "next/server"
import { readSession } from "@/lib/session"

export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname
  const session = await readSession(request.cookies.get("token")?.value)
  const isMemberSession = typeof session?.id === "number" && typeof session.email === "string"
  const isAdmin = isMemberSession && session?.role === "admin"

  if (path.startsWith("/api/")) {
    if (!isAdmin) {
      const response = NextResponse.json(
        { success: false, message: session ? "Administrator access required" : "Authentication required" },
        { status: session ? 403 : 401 },
      )
      response.headers.set("Cache-Control", "private, no-store")
      return response
    }
    const origin = request.headers.get("origin")
    const expectedOrigin = process.env.NEXT_PUBLIC_SITE_URL || request.nextUrl.origin
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method) && origin && origin !== expectedOrigin) {
      return NextResponse.json({ success: false, message: "Invalid request origin" }, { status: 403 })
    }
    const response = NextResponse.next()
    response.headers.set("Cache-Control", "private, no-store")
    return response
  }

  if (path.startsWith("/admin")) {
    if (path === "/admin/login") {
      return isAdmin ? NextResponse.redirect(new URL("/admin/dashboard", request.url)) : NextResponse.next()
    }
    return isAdmin ? NextResponse.next() : NextResponse.redirect(new URL("/admin/login", request.url))
  }

  if (path === "/member/login" || isMemberSession) {
    return NextResponse.next()
  }
  return NextResponse.redirect(new URL("/member/login", request.url))
}

export const config = {
  matcher: ["/admin/:path*", "/member/:path*", "/api/admin/:path*", "/api/files/:path*"],
}
