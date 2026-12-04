import { randomUUID } from "node:crypto"
import { allowPasskeyEnrollment } from "@/lib/enrollment"
import { NextRequest, NextResponse } from "next/server"
import { checkRateLimit } from "@/lib/rate-limit"
import { RATE_LIMIT } from "@/lib/constants"
import { logger } from "@/lib/logger"
import { db, schema } from "@/lib/db"
import { z } from "zod"
import { sanitizePhoneNumber } from "@/lib/sanitize"

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "unknown"
    const rate = await checkRateLimit(`voter-register:${ip}`, RATE_LIMIT.REGISTRATION)
    if (!rate.success) {
      return NextResponse.json(
        { success: false, message: "Too many registration attempts. Please try again later." },
        {
          status: 429,
          headers: {
            "X-RateLimit-Limit": RATE_LIMIT.REGISTRATION.maxRequests.toString(),
            "X-RateLimit-Remaining": "0",
            "X-RateLimit-Reset": rate.resetTime.toString(),
          },
        }
      )
    }

    const input = z.object({
      name: z.string().trim().min(1).max(255),
      designation: z.string().trim().min(1).max(255),
      unitName: z.string().trim().min(1).max(255),
      mobileNo: z.string().max(40).transform(sanitizePhoneNumber).pipe(z.string().regex(/^[0-9]{10,15}$/)),
    }).safeParse(await req.json().catch(() => null))
    if (!input.success) {
      return NextResponse.json({ success: false, message: "Enter a valid name, designation, unit and mobile number" }, { status: 400 })
    }

    const voterId = `VOTER-${randomUUID().toUpperCase()}`
    const [voter] = await db.insert(schema.voters).values({
      voterId,
      ...input.data,
      status: "pending",
      createdAt: new Date(),
    }).returning({ id: schema.voters.id, version: schema.voters.sessionVersion })

    logger.info("Voter registered", { voterId })

    const response = NextResponse.json(
      { success: true, voterId },
      {
        status: 200,
        headers: {
          "X-RateLimit-Limit": RATE_LIMIT.REGISTRATION.maxRequests.toString(),
          "X-RateLimit-Remaining": rate.remaining.toString(),
          "X-RateLimit-Reset": rate.resetTime.toString(),
        },
      }
    )
    return await allowPasskeyEnrollment(response, "voter", String(voter.id), voter.version)
  } catch (error) {
    logger.error("Voter registration failed", undefined, error as Error)
    return NextResponse.json(
      {
        success: false,
        message: "Failed to register voter",

      },
      { status: 500 }
    )
  }
}
