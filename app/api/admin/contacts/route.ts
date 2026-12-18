import { requireAdmin } from "@/lib/admin-access"
import { NextRequest, NextResponse } from "next/server"
import { db, schema } from "@/lib/db"
import { recordAdminAction } from "@/lib/audit"
import { desc, eq } from "drizzle-orm"
import { z } from "zod"
import { sendEmail, validateEmailDeliverability } from "@/lib/email"

const emailDraft = z.object({
  to: z.email().max(254),
  subject: z.string().trim().min(1).max(255).regex(/^[^\r\n]+$/),
  text: z.string().trim().min(1).max(10000),
})

export async function POST(request: NextRequest) {
  const denied = await requireAdmin()
  if (denied) return denied

  const parsed = emailDraft.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ message: "Enter a valid recipient, subject, and message." }, { status: 400 })
  const invalidEmail = await validateEmailDeliverability(parsed.data.to)
  if (invalidEmail) return NextResponse.json({ message: invalidEmail }, { status: 400 })
  if (!await sendEmail(parsed.data)) {
    return NextResponse.json({ message: "The SMTP relay did not confirm acceptance. Check the mail configuration and relay logs." }, { status: 502 })
  }

  await recordAdminAction("Sent email", `${parsed.data.to} · ${parsed.data.subject}`)
    .catch((error) => console.error("Could not record email in the activity log", error))
  return NextResponse.json({ success: true })
}

export async function GET() {
  const denied = await requireAdmin()
  if (denied) return denied

  try {
    const contacts = await db.select().from(schema.contacts)
      .orderBy(desc(schema.contacts.createdAt))

    return NextResponse.json({
      success: true,
      data: contacts,
      count: contacts.length,
    })
  } catch (error) {
    console.error("Admin request failed", error)
    return NextResponse.json(
      {
        success: false,
        message: "Failed to fetch contacts",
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
        { success: false, message: "Contact ID is required" },
        { status: 400 }
      )
    }

    if (!status || !["unread", "read"].includes(status)) {
      return NextResponse.json(
        { success: false, message: "Valid status is required (unread, read)" },
        { status: 400 }
      )
    }

    await db.update(schema.contacts)
      .set({ status })
      .where(eq(schema.contacts.id, id))

    return NextResponse.json({
      success: true,
      message: "Contact status updated successfully",
    })
  } catch (error) {
    console.error("Admin request failed", error)
    return NextResponse.json(
      {
        success: false,
        message: "Failed to update contact",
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
        { success: false, message: "Contact ID is required" },
        { status: 400 }
      )
    }

    await db.delete(schema.contacts)
      .where(eq(schema.contacts.id, parseInt(id)))
    await recordAdminAction("Deleted message", `Message ${parseInt(id)}`)

    return NextResponse.json({
      success: true,
      message: "Contact deleted successfully",
    })
  } catch (error) {
    console.error("Admin request failed", error)
    return NextResponse.json(
      {
        success: false,
        message: "Failed to delete contact",
      },
      { status: 500 }
    )
  }
}
