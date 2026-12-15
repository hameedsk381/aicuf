import { NextRequest, NextResponse } from "next/server"
import { and, desc, eq, sql } from "drizzle-orm"
import { z } from "zod"
import { ELECTION_API_NAME, requireElectionAdmin } from "@/lib/admin-access"
import { db, schema } from "@/lib/db"
import { getCurrentElection } from "@/lib/election"
import { ELECTION_POSITIONS } from "@/lib/election-positions"
import { recordAdminAction } from "@/lib/audit"

export async function GET() {
  const { denied, apiKey } = await requireElectionAdmin()
  if (denied) return denied

  const elections = await db.select().from(schema.elections)
    .where(apiKey ? eq(schema.elections.name, ELECTION_API_NAME) : undefined).orderBy(desc(schema.elections.id))
  return NextResponse.json({ elections, readiness: elections[0] ? await readiness(elections[0].id) : null })
}

// What an admin should check before opening voting. These are warnings and do not block it.
async function readiness(electionId: number) {
  const nominations = await db.select({ status: schema.nominations.status }).from(schema.nominations)
    .where(eq(schema.nominations.electionId, electionId))
  const voters = await db.select({ id: schema.voters.id, status: schema.voters.status, rollId: schema.voters.rollId })
    .from(schema.voters)
  const credentials = await db.select({ id: schema.voterPasskeyCredentials.voterId }).from(schema.voterPasskeyCredentials)
  const withPasskey = new Set(credentials.map(({ id }) => id))
  const eligible = voters.filter(({ status, rollId }) => status === "approved" && rollId)
  return {
    pendingNominations: nominations.filter(({ status }) => status === "pending").length,
    eligibleVoters: eligible.length,
    eligibleWithoutPasskey: eligible.filter(({ id }) => !withPasskey.has(id)).length,
    votersToVerify: voters.filter(({ status, rollId }) => status === "pending" || (status === "approved" && !rollId)).length,
  }
}

const moment = z.iso.datetime({ offset: true }).transform((value) => new Date(value))

const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), name: z.string().trim().min(1).max(200) }),
  z.object({ action: z.enum(["open", "close", "finalize-unopposed"]), electionId: z.number().int().positive() }),
  z.object({
    action: z.literal("schedule"), electionId: z.number().int().positive(),
    nominationsStartAt: moment, nominationsEndAt: moment, votingStartAt: moment, votingEndAt: moment,
  }),
])

function conflict(message: string) {
  return NextResponse.json({ message }, { status: 409 })
}

export async function POST(request: NextRequest) {
  const { denied, apiKey } = await requireElectionAdmin()
  if (denied) return denied

  const parsed = input.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ message: "Invalid election action" }, { status: 400 })
  const action = parsed.data
  if (apiKey && action.action === "create") return NextResponse.json({ message: "This key can only manage the existing 2026 election" }, { status: 403 })

  return db.transaction(async (tx) => {
    // Serialize lifecycle actions, including creation of the next election.
    await tx.execute(sql`select pg_advisory_xact_lock(77149201)`)
    const election = await getCurrentElection(tx, "update")
    if (apiKey && election?.name !== ELECTION_API_NAME) return NextResponse.json({ message: "The 2026 election is not current" }, { status: 404 })
    if (action.action === "create") {
      if (election && election.status !== "closed") return conflict("Close the current election first")
      const [created] = await tx.insert(schema.elections).values({ name: action.name }).returning()
      await recordAdminAction("Created election", created.name, tx)
      return NextResponse.json({ election: created }, { status: 201 })
    }
    if (election?.id !== action.electionId) return conflict("The current election has changed")

    if (action.action === "schedule") {
      const { nominationsStartAt, nominationsEndAt, votingStartAt, votingEndAt } = action
      if (election.status !== "draft") return conflict("Only a draft election can be rescheduled")
      if (nominationsStartAt >= nominationsEndAt || nominationsEndAt > votingStartAt || votingStartAt >= votingEndAt) {
        return conflict("Nominations must end after they start and before voting, and voting must end after it starts")
      }
      const [scheduled] = await tx.update(schema.elections)
        .set({ nominationsStartAt, nominationsEndAt, votingStartAt, votingEndAt })
        .where(eq(schema.elections.id, election.id)).returning()
      await recordAdminAction("Changed election schedule", `${election.name}; nominations ${nominationsStartAt.toISOString()} to ${nominationsEndAt.toISOString()}, voting ${votingStartAt.toISOString()} to ${votingEndAt.toISOString()}`, tx, apiKey)
      return NextResponse.json({ election: scheduled })
    }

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
    const labels = { open: "Opened voting", close: "Closed voting", "finalize-unopposed": "Finalized unopposed slate" }
    await recordAdminAction(labels[action.action], election.name, tx, apiKey)
    return NextResponse.json({ election: updated })
  })
}
