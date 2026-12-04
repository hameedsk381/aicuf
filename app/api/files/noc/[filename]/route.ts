import { requireAdmin } from "@/lib/admin-access"
import { NextRequest, NextResponse } from "next/server"
import { readFile } from "fs/promises"
import { join } from "path"
import { existsSync } from "fs"
import { GET as getStoredFile } from "../../[...path]/route"

export async function GET(
  request: NextRequest,
  { params }: { params: { filename: string } }
) {
  const denied = await requireAdmin()
  if (denied) return denied

  try {
    const filename = params.filename
    if (!/^[a-zA-Z0-9._-]+$/.test(filename) || filename === "." || filename === "..") {
      return NextResponse.json({ success: false, message: "Invalid filename" }, { status: 400 })
    }
    const filePath = join(process.cwd(), "public", "uploads", "noc", filename)

    if (!existsSync(filePath)) {
      return getStoredFile(request, { params: { path: ["noc", filename] } })
    }

    const fileBuffer = await readFile(filePath)
    const extension = filename.split(".").pop()?.toLowerCase()

    // Set appropriate content type
    let contentType = "application/octet-stream"
    if (extension === "pdf") {
      contentType = "application/pdf"
    } else if (["jpg", "jpeg"].includes(extension || "")) {
      contentType = "image/jpeg"
    } else if (extension === "png") {
      contentType = "image/png"
    } else if (extension === "gif") {
      contentType = "image/gif"
    } else if (extension === "webp") {
      contentType = "image/webp"
    }

    return new NextResponse(fileBuffer, {
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `inline; filename="${filename}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    })
  } catch (error) {
    console.error("Error serving file:", error)
    return NextResponse.json(
      { success: false, message: "Error reading file" },
      { status: 500 }
    )
  }
}
