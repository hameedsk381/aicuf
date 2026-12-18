import { ELECTION_API_NAME, requireElectionAdmin } from "@/lib/admin-access"
import { NextRequest, NextResponse } from "next/server"
import { db, schema } from "@/lib/db"
import { electionWindow, getCurrentElection } from "@/lib/election"
import { and, count, eq, isNull } from "drizzle-orm"

export async function GET(request: NextRequest) {
  const { denied, apiKey } = await requireElectionAdmin()
  if (denied) return denied

  try {
    const id = request.nextUrl.searchParams.get("electionId")
    const requested = Number(id)
    if (id !== null && (!Number.isSafeInteger(requested) || requested < 1)) {
      return NextResponse.json({ success: false, message: "Invalid election ID" }, { status: 400 })
    }
    return await db.transaction(async (tx) => {
      const election = id === null ? await getCurrentElection(tx) :
        (await tx.select().from(schema.elections).where(eq(schema.elections.id, requested)).limit(1))[0]
      if (!election || (apiKey && election.name !== ELECTION_API_NAME)) return NextResponse.json({ success: false, message: "Election not found" }, { status: 404 })
      const [{ ballotsCast }] = await tx.select({ ballotsCast: count() }).from(schema.ballots)
        .where(eq(schema.ballots.electionId, election.id))
      const scheduledVotingEnded = election.status === "open" && electionWindow(election.votingStartAt, election.votingEndAt) === "ended"
      if (election.status !== "closed" && !scheduledVotingEnded) return NextResponse.json({ success: true, election, sealed: true, ballotsCast })

      const nominations = await tx.select().from(schema.nominations).where(eq(schema.nominations.electionId, election.id))
      const totals = await tx.select({ nominationId: schema.votes.nominationId, total: count() })
        .from(schema.votes).where(eq(schema.votes.electionId, election.id)).groupBy(schema.votes.nominationId)
      const legacyChoices = await tx.select({ choice: schema.votes.choice, count: count() }).from(schema.votes)
        .where(and(eq(schema.votes.electionId, election.id), isNull(schema.votes.nominationId)))
        .groupBy(schema.votes.choice)
      const byId = new Map(totals.map(({ nominationId, total }) => [nominationId, total]))
      const results: Record<string, { candidateId: number; name: string; unitName: string; count: number; approved: boolean }[]> = Object.create(null)
      let unresolvedSelections = byId.get(null) ?? 0

      for (const candidate of nominations) {
        const count = byId.get(candidate.id) ?? 0
        if (candidate.status !== "approved" && count === 0) continue
        const position = candidate.contestingFor
        results[position] ||= []
        results[position].push({
          candidateId: candidate.id, name: candidate.name, unitName: candidate.unitName,
          count, approved: candidate.status === "approved",
        })
      }

      const candidateIds = new Set(nominations.map(({ id }) => id))
      for (const { nominationId, total } of totals) {
        if (nominationId !== null && !candidateIds.has(nominationId)) unresolvedSelections += total
      }
      const [{ eligibleVoters }] = await tx.select({ eligibleVoters: count() }).from(schema.voters)
        .where(eq(schema.voters.status, "approved"))
      const unopposedPositions = Object.entries(results)
        .filter(([, candidates]) => candidates.length === 1 && candidates[0].approved)
        .map(([position]) => position)
      return NextResponse.json({ success: true, election, sealed: false, ballotsCast, eligibleVoters, results, unopposedPositions, unresolvedSelections, legacyChoices })
    }, { isolationLevel: "repeatable read" })
  } catch (error) {
    console.error("Election results failed", error)
    return NextResponse.json({ success: false, message: "Failed to load results" }, { status: 500 })
  }
}
