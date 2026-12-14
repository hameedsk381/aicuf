import { cookies } from "next/headers"
import { db, schema } from "@/lib/db"
import { readSession } from "./session"

type AuditWriter = Pick<typeof db, "insert">

// Records who did what in the admin panel. Pass the transaction so the entry is saved with the change.
export async function recordAdminAction(action: string, target: string, writer: AuditWriter = db) {
  const session = await readSession(cookies().get("token")?.value)
  await writer.insert(schema.adminAuditLog).values({
    adminId: Number(session?.id),
    adminEmail: String(session?.email),
    action,
    target: target.slice(0, 500),
  })
}
