import { NextResponse } from "next/server"
import { db, schema } from "@/lib/db"
import { eq } from "drizzle-orm"

export const dynamic = "force-dynamic"

export async function GET() {
  try {
    const approved = await db.select().from(schema.nominations).where(eq(schema.nominations.status, 'approved'))
    const grouped = new Map<string, { id: number; name: string; unitName: string }[]>()
    for (const nom of approved) {
      const key = nom.contestingFor
      const candidates = grouped.get(key) ?? []
      candidates.push({ id: nom.id, name: nom.name, unitName: nom.unitName })
      grouped.set(key, candidates)
    }
    const positions = Array.from(grouped)
      .filter(([, list]) => list.length > 1)
      .map(([position, candidates]) => ({ position, candidates }))

    return NextResponse.json({ success: true, positions })
  } catch (error) {
    console.error("Election options failed", error)
    return NextResponse.json({ success: false, message: 'Failed to load election options' }, { status: 500 })
  }
}
