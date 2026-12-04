import { NextRequest, NextResponse } from "next/server"
import { checkRateLimit } from "@/lib/rate-limit"
import { RATE_LIMIT } from "@/lib/constants"
import { logger } from "@/lib/logger"
import { db, schema } from "@/lib/db"
import { getStorageClient, BUCKET_NAME } from "@/lib/storage"

const MAX_FILE_SIZE = 10 * 1024 * 1024

export async function POST(request: NextRequest) {
  try {
    const ip = request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "unknown"
    
    const rateLimitResult = checkRateLimit(`nomination:${ip}`, RATE_LIMIT.NOMINATION)

    if (!rateLimitResult.success) {
      logger.warn("Nomination rate limit exceeded", { ip })
      return NextResponse.json(
        {
          success: false,
          message: "Too many nomination attempts. Please try again later.",
        },
        { status: 429 }
      )
    }

    const formData = await request.formData()
    
    const name = formData.get("name") as string
    const unitName = formData.get("unitName") as string
    const contestingFor = formData.get("contestingFor") as string
    const educationQualification = formData.get("educationQualification") as string
    const nocFile = formData.get("nocFile") as File

    if (!name || !unitName || !contestingFor || !educationQualification || !nocFile) {
      return NextResponse.json(
        {
          success: false,
          message: "All fields are required",
        },
        { status: 400 }
      )
    }

    if (nocFile.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        {
          success: false,
          message: "File size exceeds 10MB limit",
        },
        { status: 400 }
      )
    }

    const bytes = await nocFile.arrayBuffer()
    const buffer = Buffer.from(bytes)

    const timestamp = Date.now()
    const fileExtension = nocFile.name.split(".").pop()
    const fileName = `noc/${timestamp}.${fileExtension}`

    console.log("[File Upload] Uploading to object storage:", {
      fileName,
      bucket: BUCKET_NAME,
      size: nocFile.size,
      type: nocFile.type,
    })

    // Upload to object storage
    await getStorageClient().putObject(BUCKET_NAME, fileName, buffer, buffer.length, {
      "Content-Type": nocFile.type,
    })

    console.log("[File Upload] Successfully uploaded:", fileName)

    logger.info("NOC file uploaded to object storage", {
      fileName,
      size: nocFile.size,
    })

    const [nomination] = await db.insert(schema.nominations).values({
      name,
      unitName,
      contestingFor,
      educationQualification,
      nocFilePath: fileName, // Store just the file path, not the full URL
      nocFileName: nocFile.name,
      status: "pending",
    }).returning()

    logger.info("Nomination saved to database", {
      id: nomination.id,
      name,
      contestingFor,
    })

    return NextResponse.json({
      success: true,
      message: "Nomination submitted successfully",
      data: {
        nominationId: nomination.id,
        name,
        contestingFor,
      },
    })
  } catch (error) {
    logger.error(
      "Nomination submission failed",
      { error: error instanceof Error ? error.message : "Unknown error" },
      error as Error
    )

    return NextResponse.json(
      {
        success: false,
        message: "Failed to submit nomination",
        error: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    )
  }
}
