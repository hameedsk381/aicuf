import { ELECTION_API_NAME, requireElectionAdmin } from "@/lib/admin-access"
import { NextRequest, NextResponse } from "next/server"
import { db, schema } from "@/lib/db"
import { getCurrentElection } from "@/lib/election"
import { and, desc, eq } from "drizzle-orm"
import { z } from "zod"
import { recordAdminAction } from "@/lib/audit"
import { BUCKET_NAME, getStorageClient } from "@/lib/storage"

export async function GET() {
  const { denied, apiKey } = await requireElectionAdmin()
  if (denied) return denied

  const election = await getCurrentElection()
  if (apiKey && election?.name !== ELECTION_API_NAME) return problem("The 2026 election is not current", 404)
  const data = election ? await db.select().from(schema.nominations)
    .where(eq(schema.nominations.electionId, election.id)).orderBy(desc(schema.nominations.createdAt)) : []
  return NextResponse.json({ success: true, data, count: data.length, election })
}

const statusChange = z.object({
  id: z.number().int().positive(),
  status: z.enum(["pending", "approved", "rejected"]),
})

export async function PATCH(request: NextRequest) {
  const { denied, apiKey } = await requireElectionAdmin()
  if (denied) return denied
  const parsed = statusChange.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return problem("Invalid nomination or status", 400)
  return mutate(parsed.data.id, apiKey, parsed.data.status)
}

export async function DELETE(request: NextRequest) {
  const { denied, apiKey } = await requireElectionAdmin()
  if (denied) return denied
  const id = Number(request.nextUrl.searchParams.get("id"))
  if (!Number.isSafeInteger(id) || id < 1) return problem("Invalid nomination ID", 400)
  return mutate(id, apiKey)
}

function problem(message: string, status: number) {
  return NextResponse.json({ success: false, message }, { status })
}

async function mutate(id: number, apiKey: boolean, status?: "pending" | "approved" | "rejected") {
  try {
    let removedFile: string | undefined
    const response = await db.transaction(async (tx) => {
      const election = await getCurrentElection(tx, "share")
      if (apiKey && election?.name !== ELECTION_API_NAME) return problem("The 2026 election is not current", 404)
      if (election?.status !== "draft") return problem("The candidate slate is frozen", 409)
      const match = and(eq(schema.nominations.id, id), eq(schema.nominations.electionId, election.id))
      const [nomination] = status
        ? await tx.update(schema.nominations).set({ status }).where(match).returning()
        : await tx.delete(schema.nominations).where(match).returning()
      if (!nomination) return problem("Nomination not found in the current election", 404)
      if (!status) removedFile = nomination.nocFilePath
      await recordAdminAction(status ? `Set nomination to ${status}` : "Deleted nomination",
        `${nomination.name}, ${nomination.contestingFor}`, tx, apiKey)
      return NextResponse.json({ success: true })
    })
    // Remove the document only after the row is gone. A failure here leaves an unused file behind.
    if (removedFile?.startsWith("noc/")) {
      await getStorageClient().removeObject(BUCKET_NAME, removedFile)
        .catch((error) => console.error("Could not remove nomination document", removedFile, error))
    }
    return response
  } catch (error) {
    console.error("Nomination update failed", error)
    return problem("Failed to update nomination", 500)
  }
}
