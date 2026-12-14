import { requireAdmin } from "@/lib/admin-access"
import { NextRequest, NextResponse } from "next/server"
import { db, schema } from "@/lib/db"
import { recordAdminAction } from "@/lib/audit"
import { desc, eq, getTableColumns, ne } from "drizzle-orm"

export async function GET() {
  const denied = await requireAdmin()
  if (denied) return denied

  try {
    const { password, ...columns } = getTableColumns(schema.registrations)
    void password
    const registrations = await db.select(columns).from(schema.registrations)
      .where(ne(schema.registrations.role, "admin"))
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

    const registrationKey = Number(id)
    if (!Number.isSafeInteger(registrationKey) || registrationKey < 1) {
      return NextResponse.json({ success: false, message: "Invalid registration ID" }, { status: 400 })
    }

    return await db.transaction(async (tx) => {
      const [registration] = await tx.select().from(schema.registrations)
        .where(eq(schema.registrations.id, registrationKey)).for("update")
      if (!registration) {
        return NextResponse.json({ success: false, message: "Registration not found" }, { status: 404 })
      }
      if (registration.role === "admin") {
        return NextResponse.json({ success: false, message: "Administrator accounts cannot be deleted" }, { status: 409 })
      }
      await tx.delete(schema.passkeyCredentials).where(eq(schema.passkeyCredentials.userId, registrationKey))
      await tx.delete(schema.registrations).where(eq(schema.registrations.id, registrationKey))
      await recordAdminAction("Deleted registration", `${registration.name} (${registration.emailId})`, tx)
      return NextResponse.json({ success: true, message: "Registration deleted successfully" })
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
