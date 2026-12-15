import { cookies } from "next/headers"
import { db, schema } from "@/lib/db"
import { readSession } from "./session"

type AuditWriter = Pick<typeof db, "insert">

// Records who did what in the admin panel. Pass the transaction so the entry is saved with the change.
export async function recordAdminAction(action: string, target: string, writer: AuditWriter = db, electionApi = false) {
  const session = electionApi ? null : await readSession(cookies().get("token")?.value)
  await writer.insert(schema.adminAuditLog).values({
    adminId: electionApi ? 0 : Number(session?.id),
    adminEmail: electionApi ? "2026 election API key" : String(session?.email),
    action,
    target: target.slice(0, 500),
  })
}
