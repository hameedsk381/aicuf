import { ELECTION_POSITIONS } from "@/lib/election-positions"
import { getCurrentElection, nominationsAreOpen } from "@/lib/election"
import { randomUUID } from "node:crypto"
import { z } from "zod"
import { NextRequest, NextResponse } from "next/server"
import { checkRateLimit } from "@/lib/rate-limit"
import { RATE_LIMIT } from "@/lib/constants"
import { logger } from "@/lib/logger"
import { db, schema } from "@/lib/db"
import { getStorageClient, BUCKET_NAME } from "@/lib/storage"

const nominationSchema = z.object({
  name: z.string().trim().min(1).max(255),
  unitName: z.string().trim().min(1).max(255),
  contestingFor: z.enum(ELECTION_POSITIONS),
  educationQualification: z.string().trim().min(1).max(4000),
})

const supportedFiles = [
  { extension: "pdf", type: "application/pdf", signature: Buffer.from("%PDF-") },
  { extension: "jpg", type: "image/jpeg", signature: Buffer.from([0xff, 0xd8, 0xff]) },
  { extension: "png", type: "image/png", signature: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) },
]

const MAX_FILE_SIZE = 10 * 1024 * 1024

export async function POST(request: NextRequest) {
  try {
    const ip = request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "unknown"
    
    const rateLimitResult = await checkRateLimit(`nomination:${ip}`, RATE_LIMIT.NOMINATION)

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

    const election = await getCurrentElection()
    if (!election || !nominationsAreOpen(election)) {
      return NextResponse.json({ success: false, message: "Nominations are closed" }, { status: 409 })
    }
    const formData = await request.formData().catch(() => null)
    const parsed = nominationSchema.safeParse(formData && Object.fromEntries(formData))
    const nocFile = formData?.get("nocFile")
    if (!parsed.success || !(nocFile instanceof File) || nocFile.size === 0) {
      return NextResponse.json({ success: false, message: "Complete all fields and attach an NOC document" }, { status: 400 })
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

    const buffer = Buffer.from(await nocFile.arrayBuffer())
    const format = supportedFiles.find(({ signature }) => buffer.subarray(0, signature.length).equals(signature))
    if (!format) {
      return NextResponse.json({ success: false, message: "Upload a PDF, JPG or PNG document" }, { status: 415 })
    }

    const fileName = `noc/${randomUUID()}.${format.extension}`
    const storage = getStorageClient()
    await storage.putObject(BUCKET_NAME, fileName, buffer, buffer.length, { "Content-Type": format.type })
    const cleanUpload = () => storage.removeObject(BUCKET_NAME, fileName).catch((error) => {
      logger.error("Could not clean up unsuccessful nomination upload", { fileName }, error)
    })
    const nomination = await db.transaction(async (tx) => {
      const current = await getCurrentElection(tx, "share")
      if (!current || !nominationsAreOpen(current) || current.id !== election.id) return null
      const [created] = await tx.insert(schema.nominations).values({
        ...parsed.data,
        electionId: election.id,
        nocFilePath: fileName,
        nocFileName: nocFile.name.slice(0, 255),
        status: "pending",
      }).returning()
      return created
    }).catch(async (error) => {
      await cleanUpload()
      throw error
    })
    if (!nomination) {
      await cleanUpload()
      return NextResponse.json({ success: false, message: "Nominations are closed" }, { status: 409 })
    }

    logger.info("Nomination saved to database", {
      id: nomination.id,
      contestingFor: nomination.contestingFor,
    })

    return NextResponse.json({
      success: true,
      message: "Nomination submitted successfully",
      data: {
        nominationId: nomination.id,
        name: nomination.name,
        contestingFor: nomination.contestingFor,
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

      },
      { status: 500 }
    )
  }
}
