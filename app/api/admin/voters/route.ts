import { requireAdmin } from "@/lib/admin-access"
import { NextRequest, NextResponse } from "next/server"
import { db, schema } from "@/lib/db"
import { desc, eq } from "drizzle-orm"
import { z } from "zod"
import { normalizeVoterId } from "@/lib/webauthn-utils"
import { getCurrentElection } from "@/lib/election"
import { recordAdminAction } from "@/lib/audit"
import { randomUUID } from "node:crypto"

export async function GET() {
  const denied = await requireAdmin()
  if (denied) return denied

  try {
    const voters = await db.select().from(schema.voters).orderBy(desc(schema.voters.createdAt))
    const credentials = await db.select({ id: schema.voterPasskeyCredentials.voterId }).from(schema.voterPasskeyCredentials)
    const election = await getCurrentElection()
    const ballots = election ? await db.select({ id: schema.ballots.voterId }).from(schema.ballots)
      .where(eq(schema.ballots.electionId, election.id)) : []
    const withPasskey = new Set(credentials.map(({ id }) => id))
    const voted = new Set(ballots.map(({ id }) => id))
    const data = voters.map((voter) => ({ ...voter, hasPasskey: withPasskey.has(voter.id), hasVoted: voted.has(voter.id) }))
    return NextResponse.json({ success: true, data, count: data.length })
  } catch (error) {
    console.error("Admin request failed", error)
    return NextResponse.json(
      {
        success: false,
        message: "Failed to fetch voters",
      },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  const denied = await requireAdmin()
  if (denied) return denied

  try {
    const body = await request.json()
    const name = (body.name || "").trim()
    const designation = (body.designation || "").trim()
    const unitName = (body.unitName || "").trim()
    const mobileNo = (body.mobileNo || "").trim()
    let voterId = normalizeVoterId(body.voterId)

    if (!name || !designation || !unitName || !mobileNo) {
      return NextResponse.json({ success: false, message: "All fields are required" }, { status: 400 })
    }

    if (!/^[0-9]{10,15}$/.test(mobileNo)) {
      return NextResponse.json({ success: false, message: "Invalid mobile number" }, { status: 400 })
    }

    if (!voterId) voterId = `VOTER-${randomUUID().toUpperCase()}`

    await db.insert(schema.voters).values({
      voterId,
      name,
      designation,
      unitName,
      mobileNo,
      status: 'pending',
      createdAt: new Date(),
    })
    await recordAdminAction("Added voter", `${name} (${voterId})`)

    return NextResponse.json({ success: true, voterId })
  } catch (error) {
    console.error("Admin request failed", error)
    return NextResponse.json(
      { success: false, message: "Failed to create voter" },
      { status: 500 }
    )
  }
}

const voterRollId = z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9._/-]{0,99}$/)

const votersPatch = z.object({
  id: z.number().int().positive(),
  name: z.string().trim().min(1).max(255).optional(),
  designation: z.string().trim().min(1).max(255).optional(),
  unitName: z.string().trim().min(1).max(255).optional(),
  mobileNo: z.string().trim().regex(/^[0-9]{10,15}$/).optional(),
  status: z.enum(["pending", "approved", "rejected"]).optional(),
  rollId: voterRollId.optional(),
  confirmEligibility: z.literal(true).optional(),
})

export async function PATCH(request: NextRequest) {
  const denied = await requireAdmin()
  if (denied) return denied
  const result = votersPatch.safeParse(await request.json().catch(() => null))
  if (!result.success) return NextResponse.json({ success: false, message: "Invalid voter details" }, { status: 400 })
  const { id, confirmEligibility, ...updates } = result.data
  if (confirmEligibility ? Object.keys(updates).length > 0 : !Object.keys(updates).length) {
    return NextResponse.json({ success: false, message: "Submit either a direct approval or voter details" }, { status: 400 })
  }

  try {
    return await db.transaction(async (tx) => {
      const [voter] = await tx.select().from(schema.voters).where(eq(schema.voters.id, id)).for("update")
      if (!voter) return NextResponse.json({ success: false, message: "Voter not found" }, { status: 404 })
      if (confirmEligibility) {
        if (voter.status !== "pending" && !(voter.status === "approved" && !voter.rollId)) {
          return NextResponse.json({ success: false, message: "This voter no longer needs verification. Refresh the voter list." }, { status: 409 })
        }
        const rollId = voterRollId.safeParse(voter.rollId ?? voter.voterId)
        if (!rollId.success) return NextResponse.json({ success: false, message: "Enter a verified roll ID for this voter manually" }, { status: 409 })
        updates.rollId = voter.rollId ?? rollId.data
        updates.status = "approved"
      }
      if ((updates.status ?? voter.status) === "approved" && !(updates.rollId ?? voter.rollId)) {
        return NextResponse.json({ success: false, message: "Add a verified electoral roll ID before approving this voter" }, { status: 409 })
      }
      if (updates.rollId && voter.rollId && updates.rollId !== voter.rollId) {
        const [ballot] = await tx.select().from(schema.ballots).where(eq(schema.ballots.voterId, id)).limit(1)
        if (ballot) return NextResponse.json({ success: false, message: "A voter who cast a ballot cannot change roll IDs" }, { status: 409 })
      }
      const revoke = voter.status === "approved" && updates.status && updates.status !== "approved"
      await tx.update(schema.voters).set({
        ...updates, sessionVersion: revoke ? voter.sessionVersion + 1 : voter.sessionVersion,
      }).where(eq(schema.voters.id, id))
      const changes = Object.entries(updates)
        .filter(([field, value]) => voter[field as keyof typeof voter] !== value)
        .map(([field, value]) => `${field}: ${value}`)
      if (changes.length) {
        await recordAdminAction(confirmEligibility ? "Verified and approved voter" : "Updated voter", `${voter.name} (${voter.voterId}); ${changes.join(", ")}`, tx)
      }
      return NextResponse.json({ success: true, rollId: updates.rollId ?? voter.rollId })
    })
  } catch (error) {
    const databaseError = error as { code?: string; cause?: { code?: string } }
    if ((databaseError.cause?.code ?? databaseError.code) === "23505") {
      return NextResponse.json({ success: false, message: "This electoral roll ID belongs to another voter" }, { status: 409 })
    }
    console.error("Admin request failed", error)
    return NextResponse.json({ success: false, message: "Failed to update voter" }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  const denied = await requireAdmin()
  if (denied) return denied

  try {
    const { searchParams } = new URL(request.url)
    const id = searchParams.get("id")
    if (!id) {
      return NextResponse.json({ success: false, message: "Voter id is required" }, { status: 400 })
    }

    const voterIdInt = parseInt(id)

    const deleted = await db.transaction(async (tx) => {
      await tx.select({ id: schema.voters.id }).from(schema.voters)
        .where(eq(schema.voters.id, voterIdInt)).for("update")
      const [ballot] = await tx.select().from(schema.ballots).where(eq(schema.ballots.voterId, voterIdInt)).limit(1)
      if (ballot) return false
      await tx.delete(schema.voterPasskeyCredentials).where(eq(schema.voterPasskeyCredentials.voterId, voterIdInt))
      const [removed] = await tx.delete(schema.voters).where(eq(schema.voters.id, voterIdInt)).returning()
      if (removed) await recordAdminAction("Deleted voter", `${removed.name} (${removed.voterId})`, tx)
      return true
    })
    if (!deleted) {
      return NextResponse.json({ success: false, message: "A voter who cast a ballot cannot be deleted" }, { status: 409 })
    }
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Admin request failed", error)
    return NextResponse.json(
      { success: false, message: "Failed to delete voter" },
      { status: 500 }
    )
  }
}
