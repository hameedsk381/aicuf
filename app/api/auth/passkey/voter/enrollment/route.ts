import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { eq } from "drizzle-orm"
import { db, schema } from "@/lib/db"
import { allowPasskeyEnrollment } from "@/lib/enrollment"
import { redis } from "@/lib/redis"

export async function POST(request: NextRequest) {
  const { token } = await request.json().catch(() => ({}))
  if (typeof token !== "string" || !/^[0-9a-f]{64}$/.test(token)) {
    return NextResponse.json({ message: "Invalid setup link" }, { status: 400 })
  }

  try {
    const grant = await redis.take(`voter_enrollment:${token}`)
    const parsed = z.object({ id: z.number().int().positive(), version: z.number().int().nonnegative() })
      .safeParse(grant?.startsWith("{") ? JSON.parse(grant) : null)
    const voter = parsed.success && await db.query.voters.findFirst({
      where: eq(schema.voters.id, parsed.data.id),
    })
    if (!parsed.success || !voter || voter.status === "rejected" || voter.sessionVersion !== parsed.data.version) {
      return NextResponse.json({ message: "This setup link has expired or was already used" }, { status: 403 })
    }
    const response = NextResponse.json({ voterId: voter.voterId })
    return await allowPasskeyEnrollment(response, "voter", String(voter.id), voter.sessionVersion)
  } catch (error) {
    console.error("Voter enrollment exchange failed", error)
    return NextResponse.json({ message: "Voter enrollment is temporarily unavailable" }, { status: 503 })
  }
}
