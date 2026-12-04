import { desc } from "drizzle-orm"
import { db, schema } from "@/lib/db"

type ElectionReader = Pick<typeof db, "select">

export async function getCurrentElection(reader: ElectionReader = db, lock?: "share" | "update") {
  const query = reader.select().from(schema.elections).orderBy(desc(schema.elections.id)).limit(1)
  const [election] = lock ? await query.for(lock) : await query
  return election
}
