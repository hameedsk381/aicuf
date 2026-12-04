import { NextRequest, NextResponse } from "next/server"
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
    const voterId = await redis.take(`voter_enrollment:${token}`)
    const voter = voterId && await db.query.voters.findFirst({ where: eq(schema.voters.voterId, voterId) })
    if (!voter || voter.status === "rejected") {
      return NextResponse.json({ message: "This setup link has expired or was already used" }, { status: 403 })
    }
    return await allowPasskeyEnrollment(NextResponse.json({ voterId }), "voter", voter.voterId)
  } catch (error) {
    console.error("Voter enrollment exchange failed", error)
    return NextResponse.json({ message: "Voter enrollment is temporarily unavailable" }, { status: 503 })
  }
}
