import { requireAdmin } from "@/lib/admin-access"
import { NextResponse } from "next/server"
import { db, schema } from "@/lib/db"
import { CURRENT_ELECTION_ID } from "@/lib/election"
import { eq } from "drizzle-orm"

export const dynamic = "force-dynamic"

export async function GET() {
  const denied = await requireAdmin()
  if (denied) return denied

  try {
    const votes = await db.select().from(schema.votes).where(eq(schema.votes.electionId, CURRENT_ELECTION_ID))
    const nominations = await db.select().from(schema.nominations)
    const nomById = new Map(nominations.map(n => [n.id, n]))

    const results: Record<string, { candidateId: number; name: string; unitName: string; count: number }[]> = Object.create(null)

    for (const v of votes as Array<{ position: string; nominationId: number | null }>) {
      const position = v.position
      const nom = v.nominationId === null ? undefined : nomById.get(v.nominationId)
      if (!position || !nom) continue
      results[position] ||= []
      const arr = results[position]
      const existing = arr.find(x => x.candidateId === v.nominationId)
      if (existing) existing.count += 1
      else arr.push({ candidateId: nom.id, name: nom.name, unitName: nom.unitName, count: 1 })
    }

    return NextResponse.json({ success: true, results })
  } catch (error) {
    console.error("Admin request failed", error)
    return NextResponse.json({ success: false, message: 'Failed to load results' }, { status: 500 })
  }
}
