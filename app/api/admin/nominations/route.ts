import { requireAdmin } from "@/lib/admin-access"
import { NextRequest, NextResponse } from "next/server"
import { db, schema } from "@/lib/db"
import { desc, eq } from "drizzle-orm"

export async function GET() {
  const denied = await requireAdmin()
  if (denied) return denied

  try {
    const nominations = await db.select().from(schema.nominations)
      .orderBy(desc(schema.nominations.createdAt))

    return NextResponse.json({
      success: true,
      data: nominations,
      count: nominations.length,
    })
  } catch (error) {
    console.error("Admin request failed", error)
    return NextResponse.json(
      {
        success: false,
        message: "Failed to fetch nominations",
      },
      { status: 500 }
    )
  }
}

export async function PATCH(request: NextRequest) {
  const denied = await requireAdmin()
  if (denied) return denied

  try {
    const { id, status } = await request.json()

    if (!id) {
      return NextResponse.json(
        { success: false, message: "Nomination ID is required" },
        { status: 400 }
      )
    }

    if (!status || !["pending", "approved", "rejected"].includes(status)) {
      return NextResponse.json(
        { success: false, message: "Valid status is required (pending, approved, rejected)" },
        { status: 400 }
      )
    }

    await db.update(schema.nominations)
      .set({ status })
      .where(eq(schema.nominations.id, id))

    return NextResponse.json({
      success: true,
      message: "Nomination status updated successfully",
    })
  } catch (error) {
    console.error("Admin request failed", error)
    return NextResponse.json(
      {
        success: false,
        message: "Failed to update nomination",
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
        { success: false, message: "Nomination ID is required" },
        { status: 400 }
      )
    }

    await db.delete(schema.nominations)
      .where(eq(schema.nominations.id, parseInt(id)))

    return NextResponse.json({
      success: true,
      message: "Nomination deleted successfully",
    })
  } catch (error) {
    console.error("Admin request failed", error)
    return NextResponse.json(
      {
        success: false,
        message: "Failed to delete nomination",
      },
      { status: 500 }
    )
  }
}
