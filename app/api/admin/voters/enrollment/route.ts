import { requireAdmin } from "@/lib/admin-access"
import { randomBytes } from "node:crypto"
import { NextRequest, NextResponse } from "next/server"
import { eq } from "drizzle-orm"
import { db, schema } from "@/lib/db"
import { redis } from "@/lib/redis"

export async function POST(request: NextRequest) {
  const denied = await requireAdmin()
  if (denied) return denied

  const { id } = await request.json().catch(() => ({}))
  if (!Number.isSafeInteger(id) || id < 1) {
    return NextResponse.json({ message: "Invalid voter ID" }, { status: 400 })
  }
  const [voter] = await db.select().from(schema.voters).where(eq(schema.voters.id, id)).limit(1)
  if (!voter || voter.status === "rejected") {
    return NextResponse.json({ message: "Voter is unavailable for enrollment" }, { status: 404 })
  }
  const token = randomBytes(32).toString("hex")
  if (!await redis.set(`voter_enrollment:${token}`, voter.voterId, "EX", 86400)) {
    return NextResponse.json({ message: "Voter enrollment is temporarily unavailable" }, { status: 503 })
  }
  return NextResponse.json({ token })
}
