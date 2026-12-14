import { requireAdmin } from "@/lib/admin-access"
import { NextRequest, NextResponse } from "next/server"
import { desc, eq } from "drizzle-orm"
import { db } from "@/lib/db"
import { siteContent } from "@/lib/db/schema"
import { contentSchema } from "@/lib/content-schema"
import { recordAdminAction } from "@/lib/audit"

export const dynamic = "force-dynamic"

export async function GET() {
  const denied = await requireAdmin()
  if (denied) return denied

  return NextResponse.json({ items: await db.select().from(siteContent).orderBy(desc(siteContent.updatedAt)) })
}

export async function POST(request: NextRequest) {
  const denied = await requireAdmin()
  if (denied) return denied

  return save(request)
}

export async function PATCH(request: NextRequest) {
  const denied = await requireAdmin()
  if (denied) return denied

  const id = Number(request.nextUrl.searchParams.get("id"))
  if (!Number.isSafeInteger(id) || id < 1) {
    return NextResponse.json({ message: "Invalid content ID" }, { status: 400 })
  }
  return save(request, id)
}

export async function DELETE(request: NextRequest) {
  const denied = await requireAdmin()
  if (denied) return denied

  const id = Number(request.nextUrl.searchParams.get("id"))
  if (!Number.isSafeInteger(id) || id < 1) {
    return NextResponse.json({ message: "Invalid content ID" }, { status: 400 })
  }
  return db.transaction(async (tx) => {
    const [item] = await tx.delete(siteContent).where(eq(siteContent.id, id)).returning()
    if (!item) return NextResponse.json({ message: "Content was not found" }, { status: 404 })
    await recordAdminAction("Deleted content", `${item.kind}: ${item.title}`, tx)
    return NextResponse.json({ success: true })
  })
}

async function save(request: NextRequest, id?: number) {
  const result = contentSchema.safeParse(await request.json().catch(() => null))
  if (!result.success) {
    const issue = result.error.issues[0]
    return NextResponse.json({ message: `${issue.path.join(".")}: ${issue.message}` }, { status: 400 })
  }
  const values = { ...result.data, updatedAt: new Date() }
  try {
    const [item] = id
      ? await db.update(siteContent).set(values).where(eq(siteContent.id, id)).returning()
      : await db.insert(siteContent).values(values).returning()
    if (!item) return NextResponse.json({ message: "Content was not found" }, { status: 404 })
    await recordAdminAction(id ? "Updated content" : "Created content", `${item.kind}: ${item.title} (${item.status})`)
    return NextResponse.json({ item }, { status: id ? 200 : 201 })
  } catch (error) {
    if ((error as { cause?: { code?: string } }).cause?.code === "23505") {
      return NextResponse.json({ message: "This URL slug is already in use" }, { status: 409 })
    }
    console.error("Content save failed", error)
    return NextResponse.json({ message: "Could not save content" }, { status: 500 })
  }
}
