import { NextRequest, NextResponse } from "next/server"
import { and, desc, eq, sql } from "drizzle-orm"
import { z } from "zod"
import { requireAdmin } from "@/lib/admin-access"
import { db, schema } from "@/lib/db"
import { getCurrentElection } from "@/lib/election"
import { ELECTION_POSITIONS } from "@/lib/election-positions"

export async function GET() {
  const denied = await requireAdmin()
  if (denied) return denied

  const elections = await db.select().from(schema.elections).orderBy(desc(schema.elections.id))
  return NextResponse.json({ elections })
}

const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), name: z.string().trim().min(1).max(200) }),
  z.object({ action: z.enum(["open", "close", "finalize-unopposed"]), electionId: z.number().int().positive() }),
])

function conflict(message: string) {
  return NextResponse.json({ message }, { status: 409 })
}

export async function POST(request: NextRequest) {
  const denied = await requireAdmin()
  if (denied) return denied

  const parsed = input.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ message: "Invalid election action" }, { status: 400 })
  const action = parsed.data

  return db.transaction(async (tx) => {
    // Serialize lifecycle actions, including creation of the next election.
    await tx.execute(sql`select pg_advisory_xact_lock(77149201)`)
    const election = await getCurrentElection(tx, "update")
    if (action.action === "create") {
      if (election && election.status !== "closed") return conflict("Close the current election first")
      const [created] = await tx.insert(schema.elections).values({ name: action.name }).returning()
      return NextResponse.json({ election: created }, { status: 201 })
    }
    if (election?.id !== action.electionId) return conflict("The current election has changed")

    if (action.action !== "close") {
      if (election.status !== "draft") return conflict("Only a draft election can open or be finalized as unopposed")
      const now = new Date()
      if (election.nominationsEndAt && now < election.nominationsEndAt) {
        return conflict("Wait until the scheduled nomination window ends before locking the candidate slate")
      }
      if (action.action === "open" && election.votingEndAt && now >= election.votingEndAt) {
        return conflict("The scheduled voting window has ended")
      }
      const candidates = await tx.select({ position: schema.nominations.contestingFor }).from(schema.nominations)
        .where(and(eq(schema.nominations.electionId, election.id), eq(schema.nominations.status, "approved")))
      if (!candidates.length) return conflict("Approve at least one candidate first")
      const positions = new Set<string>(ELECTION_POSITIONS)
      if (candidates.some(({ position }) => !positions.has(position))) {
        return conflict("Resolve approved nominations with outdated position names first")
      }
      const contested = new Set(candidates.map(({ position }) => position)).size < candidates.length
      if (action.action === "open" && !contested) return conflict("Every approved candidate is unopposed. Use Finalize unopposed slate.")
      if (action.action === "finalize-unopposed" && contested) return conflict("This slate has contested positions. Open voting to collect ballots.")
    } else if (election.status !== "open") {
      return conflict("Only an open election can close")
    } else if (election.votingEndAt && new Date() < election.votingEndAt) {
      return conflict("Voting closes at the scheduled end time")
    }

    const [updated] = await tx.update(schema.elections)
      .set(action.action === "open" ? { status: "open", openedAt: new Date() } : { status: "closed", closedAt: new Date() })
      .where(eq(schema.elections.id, election.id)).returning()
    return NextResponse.json({ election: updated })
  })
}
