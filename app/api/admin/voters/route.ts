import { requireAdmin } from "@/lib/admin-access"
import { NextRequest, NextResponse } from "next/server"
import { db, schema } from "@/lib/db"
import { desc, eq } from "drizzle-orm"

function generateVoterId() {
  const rand = Math.floor(1000 + Math.random() * 9000)
  return `VOTER-${Date.now()}-${rand}`
}

export async function GET() {
  const denied = await requireAdmin()
  if (denied) return denied

  try {
    const voters = await db.select().from(schema.voters).orderBy(desc(schema.voters.createdAt))
    return NextResponse.json({ success: true, data: voters, count: voters.length })
  } catch (error) {
    console.error("Admin request failed", error)
    return NextResponse.json(
      {
        success: false,
        message: "Failed to fetch voters",
      },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  const denied = await requireAdmin()
  if (denied) return denied

  try {
    const body = await request.json()
    const name = (body.name || "").trim()
    const designation = (body.designation || "").trim()
    const unitName = (body.unitName || "").trim()
    const mobileNo = (body.mobileNo || "").trim()
    let voterId = (body.voterId || "").trim()

    if (!name || !designation || !unitName || !mobileNo) {
      return NextResponse.json({ success: false, message: "All fields are required" }, { status: 400 })
    }

    if (!/^[0-9]{10,15}$/.test(mobileNo)) {
      return NextResponse.json({ success: false, message: "Invalid mobile number" }, { status: 400 })
    }

    if (!voterId) voterId = generateVoterId()

    await db.insert(schema.voters).values({
      voterId,
      name,
      designation,
      unitName,
      mobileNo,
      status: 'pending',
      createdAt: new Date(),
    })

    return NextResponse.json({ success: true, voterId })
  } catch (error) {
    console.error("Admin request failed", error)
    return NextResponse.json(
      { success: false, message: "Failed to create voter" },
      { status: 500 }
    )
  }
}

export async function PATCH(request: NextRequest) {
  const denied = await requireAdmin()
  if (denied) return denied

  try {
    const body = await request.json()
    const id = body.id
    if (!id) {
      return NextResponse.json({ success: false, message: "Voter id is required" }, { status: 400 })
    }

    const updateFields: Partial<typeof schema.voters.$inferInsert> = {}
    if (body.name) updateFields.name = body.name.trim()
    if (body.designation) updateFields.designation = body.designation.trim()
    if (body.unitName) updateFields.unitName = body.unitName.trim()
    if (body.mobileNo) {
      const mobileNo = body.mobileNo.trim()
      if (!/^[0-9]{10,15}$/.test(mobileNo)) {
        return NextResponse.json({ success: false, message: "Invalid mobile number" }, { status: 400 })
      }
      updateFields.mobileNo = mobileNo
    }

    if (body.status) {
      const status = String(body.status).toLowerCase()
      if (!['pending','approved','rejected'].includes(status)) {
        return NextResponse.json({ success: false, message: "Invalid status" }, { status: 400 })
      }
      updateFields.status = status
    }

    if (Object.keys(updateFields).length === 0) {
      return NextResponse.json({ success: false, message: "No fields to update" }, { status: 400 })
    }

    await db.update(schema.voters).set(updateFields).where(eq(schema.voters.id, parseInt(id)))

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Admin request failed", error)
    return NextResponse.json(
      { success: false, message: "Failed to update voter" },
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
      return NextResponse.json({ success: false, message: "Voter id is required" }, { status: 400 })
    }

    const voterIdInt = parseInt(id)

    const deleted = await db.transaction(async (tx) => {
      await tx.select({ id: schema.voters.id }).from(schema.voters)
        .where(eq(schema.voters.id, voterIdInt)).for("update")
      const [ballot] = await tx.select().from(schema.ballots).where(eq(schema.ballots.voterId, voterIdInt)).limit(1)
      if (ballot) return false
      await tx.delete(schema.voterPasskeyCredentials).where(eq(schema.voterPasskeyCredentials.voterId, voterIdInt))
      await tx.delete(schema.voters).where(eq(schema.voters.id, voterIdInt))
      return true
    })
    if (!deleted) {
      return NextResponse.json({ success: false, message: "A voter who cast a ballot cannot be deleted" }, { status: 409 })
    }
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Admin request failed", error)
    return NextResponse.json(
      { success: false, message: "Failed to delete voter" },
      { status: 500 }
    )
  }
}
