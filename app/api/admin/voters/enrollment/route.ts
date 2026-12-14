import { requireAdmin } from "@/lib/admin-access"
import { randomBytes } from "node:crypto"
import { NextRequest, NextResponse } from "next/server"
import { eq } from "drizzle-orm"
import { z } from "zod"
import { db, schema } from "@/lib/db"
import { redis } from "@/lib/redis"
import { recordAdminAction } from "@/lib/audit"

const enrollmentInput = z.object({ id: z.number().int().positive(), recover: z.boolean().default(false) })

export async function POST(request: NextRequest) {
  const denied = await requireAdmin()
  if (denied) return denied
  const parsed = enrollmentInput.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ message: "Invalid enrollment request" }, { status: 400 })
  const { id, recover } = parsed.data

  try {
    return await db.transaction(async (tx) => {
      const [voter] = await tx.select().from(schema.voters).where(eq(schema.voters.id, id)).for("update")
      if (!voter || voter.status === "rejected") {
        return NextResponse.json({ message: "Voter is unavailable for enrollment" }, { status: 404 })
      }

      const version = voter.sessionVersion + (recover ? 1 : 0)
      if (recover) {
        await tx.delete(schema.voterPasskeyCredentials).where(eq(schema.voterPasskeyCredentials.voterId, voter.id))
        await tx.update(schema.voters).set({ sessionVersion: version }).where(eq(schema.voters.id, voter.id))
      }
      const token = randomBytes(32).toString("hex")
      if (!await redis.set(`voter_enrollment:${token}`, JSON.stringify({ id: voter.id, version }), "EX", 86400)) {
        throw new Error("Could not issue voter enrollment link")
      }
      await recordAdminAction(recover ? "Reset passkeys and created setup link" : "Created passkey setup link",
        `${voter.name} (${voter.voterId})`, tx)
      return NextResponse.json({ token })
    })
  } catch (error) {
    console.error("Voter enrollment issuance failed", error)
    return NextResponse.json({ message: "Voter enrollment is temporarily unavailable" }, { status: 503 })
  }
}
