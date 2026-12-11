import { desc } from "drizzle-orm"
import { db, schema } from "@/lib/db"

type ElectionReader = Pick<typeof db, "select">
type Election = typeof schema.elections.$inferSelect

export function electionWindow(start: Date | null | undefined, end: Date | null | undefined, now = new Date()) {
  if (end && now >= end) return "ended"
  if (start && now < start) return "upcoming"
  return "active"
}

export function nominationsAreOpen(election: Election | undefined, now = new Date()) {
  return election?.status === "draft" && electionWindow(election.nominationsStartAt, election.nominationsEndAt, now) === "active"
}

export function votingIsOpen(election: Election | undefined, now = new Date()) {
  return election?.status === "open" && electionWindow(election.votingStartAt, election.votingEndAt, now) === "active"
}

const dateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Kolkata" })

export function describeElectionWindow(start: Date | null | undefined, end: Date | null | undefined) {
  if (!start || !end) return undefined
  return `${dateFormat.formatRange(start, end)} IST`
}

export async function getCurrentElection(reader: ElectionReader = db, lock?: "share" | "update") {
  const query = reader.select().from(schema.elections).orderBy(desc(schema.elections.id)).limit(1)
  const [election] = lock ? await query.for(lock) : await query
  return election
}
