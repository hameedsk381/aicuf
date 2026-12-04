import { requireAdmin } from "@/lib/admin-access"
import { NextRequest, NextResponse } from "next/server"
import { db, schema } from "@/lib/db"
import { desc, eq, getTableColumns } from "drizzle-orm"

export async function GET() {
  const denied = await requireAdmin()
  if (denied) return denied

  try {
    const { password, ...columns } = getTableColumns(schema.registrations)
    void password
    const registrations = await db.select(columns).from(schema.registrations)
      .orderBy(desc(schema.registrations.createdAt))

    return NextResponse.json({
      success: true,
      data: registrations,
      count: registrations.length,
    })
  } catch (error) {
    console.error("Admin request failed", error)
    return NextResponse.json(
      {
        success: false,
        message: "Failed to fetch registrations",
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
        { success: false, message: "Registration ID is required" },
        { status: 400 }
      )
    }

    await db.delete(schema.registrations)
      .where(eq(schema.registrations.id, parseInt(id)))

    return NextResponse.json({
      success: true,
      message: "Registration deleted successfully",
    })
  } catch (error) {
    console.error("Admin request failed", error)
    return NextResponse.json(
      {
        success: false,
        message: "Failed to delete registration",
      },
      { status: 500 }
    )
  }
}
