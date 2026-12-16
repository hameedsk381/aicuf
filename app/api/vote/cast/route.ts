import { NextRequest, NextResponse } from "next/server"
import { and, eq } from "drizzle-orm"
import { z } from "zod"
import { db, schema } from "@/lib/db"
import { getCurrentElection, votingIsOpen } from "@/lib/election"
import { readSession } from "@/lib/session"
import { redis } from "@/lib/redis"
import { voterEmailScope } from "@/lib/voter-email-verification"

const ballotSchema = z.object({
  electionId: z.number().int().positive(),
  voterId: z.string().min(1).max(255),
  selections: z.array(z.object({
    position: z.string().min(1).max(100),
    nominationId: z.union([z.number().int().positive(), z.string().regex(/^[1-9]\d*$/)]).transform(Number),
  })).min(1).max(100),
})

function failure(message: string, status: number) {
  return NextResponse.json({ success: false, message }, { status })
}

export async function POST(request: NextRequest) {
  const token = request.cookies.get("voterToken")?.value
  const session = await readSession(token)
  if (!token || !session || typeof session.id !== "number" || typeof session.voterId !== "string") {
    return failure("Authentication required", 401)
  }

  const parsed = ballotSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return failure("Invalid ballot", 400)
  const { electionId, voterId, selections } = parsed.data
  if (voterId !== session.voterId) return failure("Voter ID mismatch", 403)
  if (new Set(selections.map(({ position }) => position)).size !== selections.length) {
    return failure("Choose at most one candidate per position", 400)
  }

  const voterDbId = session.id
  try {
    return await db.transaction(async (tx) => {
      const election = await getCurrentElection(tx, "share")
      if (!election || election.id !== electionId || !votingIsOpen(election)) {
        return failure("This election is no longer open. Reload the ballot.", 409)
      }
      const [voter] = await tx.select().from(schema.voters)
        .where(eq(schema.voters.id, voterDbId)).for("share")
      if (!voter || voter.status !== "approved" || !voter.rollId) return failure("Voter is not on the verified roll", 403)
      if (voter.voterId !== voterId || voter.sessionVersion !== (session.version ?? 0)) {
        return failure("Your voting session has expired. Sign in again.", 401)
      }
      if (!await redis.get(`${voterEmailScope(token, electionId)}:verified`)) {
        return NextResponse.json({ success: false, code: "EMAIL_VERIFICATION_REQUIRED", message: "Verify your email before casting your ballot." }, { status: 403 })
      }

      const approved = await tx.select().from(schema.nominations)
        .where(and(eq(schema.nominations.status, "approved"), eq(schema.nominations.electionId, electionId)))
      const byId = new Map(approved.map((candidate) => [candidate.id, candidate.contestingFor]))
      const counts = new Map<string, number>()
      for (const candidate of approved) {
        counts.set(candidate.contestingFor, (counts.get(candidate.contestingFor) ?? 0) + 1)
      }
      const contestedPositions = [...counts.values()].filter((count) => count > 1).length
      if (selections.length !== contestedPositions) return failure("Choose a candidate for each contested position", 400)
      if (selections.some(({ position, nominationId }) =>
        byId.get(nominationId) !== position || (counts.get(position) ?? 0) < 2)) {
        return failure("Invalid candidate for position", 400)
      }
      if (!votingIsOpen(election)) return failure("The voting window has ended", 409)

      const [ballot] = await tx.insert(schema.ballots)
        .values({ electionId, voterId: voterDbId })
        .onConflictDoNothing().returning()
      if (!ballot) return failure("You have already submitted your ballot", 409)

      await tx.insert(schema.votes).values(selections.map((selection) => ({
        ...selection,
        electionId,
      })))
      return NextResponse.json({ success: true })
    })
  } catch (error) {
    console.error("Ballot submission failed", error)
    return failure("Failed to cast vote", 500)
  }
}
