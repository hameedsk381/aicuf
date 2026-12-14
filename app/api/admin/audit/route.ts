import { desc } from "drizzle-orm"
import { NextResponse } from "next/server"
import { requireAdmin } from "@/lib/admin-access"
import { db, schema } from "@/lib/db"

export const dynamic = "force-dynamic"

export async function GET() {
  const denied = await requireAdmin()
  if (denied) return denied

  const data = await db.select().from(schema.adminAuditLog).orderBy(desc(schema.adminAuditLog.id)).limit(500)
  return NextResponse.json({ success: true, data })
}
