import { requireAdmin } from "@/lib/admin-access"
import { NextRequest, NextResponse } from "next/server"
import { db, schema } from "@/lib/db"
import { recordAdminAction } from "@/lib/audit"
import { desc, eq } from "drizzle-orm"

export async function GET() {
  const denied = await requireAdmin()
  if (denied) return denied

  try {
    const newsletters = await db.select().from(schema.newsletters)
      .orderBy(desc(schema.newsletters.subscribedAt))

    return NextResponse.json({
      success: true,
      data: newsletters,
      count: newsletters.length,
    })
  } catch (error) {
    console.error("Admin request failed", error)
    return NextResponse.json(
      {
        success: false,
        message: "Failed to fetch newsletters",
      },
      { status: 500 }
    )
  }
}

export async function DELETE(request: NextRequest) {
  const denied = await requireAdmin()
  if (denied) return denied

  try {
    const { searchParams } = new URL(request.url)
    const id = searchParams.get("id")

    if (!id) {
      return NextResponse.json(
        { success: false, message: "Newsletter ID is required" },
        { status: 400 }
      )
    }

    await db.delete(schema.newsletters)
      .where(eq(schema.newsletters.id, parseInt(id)))
    await recordAdminAction("Removed newsletter subscriber", `Subscriber ${parseInt(id)}`)

    return NextResponse.json({
      success: true,
      message: "Newsletter subscriber deleted successfully",
    })
  } catch (error) {
    console.error("Admin request failed", error)
    return NextResponse.json(
      {
        success: false,
        message: "Failed to delete newsletter subscriber",
      },
      { status: 500 }
    )
  }
}
