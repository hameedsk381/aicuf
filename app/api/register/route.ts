import { registrationSchema } from "@/lib/registration-schema"
import { sql } from "drizzle-orm"
import { randomUUID } from "node:crypto"
import { allowPasskeyEnrollment } from "@/lib/enrollment"
import { NextRequest, NextResponse } from "next/server"
import { checkRateLimit } from "@/lib/rate-limit"
import { validateAndSanitizeRegistrationData } from "@/lib/sanitize"
import { RATE_LIMIT } from "@/lib/constants"
import { logger } from "@/lib/logger"
import { sendEmail, getRegistrationConfirmationEmail } from "@/lib/email"
import { db, schema } from "@/lib/db"
import bcrypt from "bcryptjs"

export async function POST(request: NextRequest) {
  try {
    const ip = request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "unknown"

    const rateLimitResult = await checkRateLimit(`register:${ip}`, RATE_LIMIT.REGISTRATION)

    if (!rateLimitResult.success) {
      logger.warn("Registration rate limit exceeded", { ip })
      return NextResponse.json(
        {
          success: false,
          message: "Too many registration attempts. Please try again later.",
          resetTime: rateLimitResult.resetTime,
        },
        {
          status: 429,
          headers: {
            'X-RateLimit-Limit': '3',
            'X-RateLimit-Remaining': '0',
            'X-RateLimit-Reset': rateLimitResult.resetTime.toString(),
          }
        }
      )
    }

    const parsed = registrationSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ success: false, message: parsed.error.issues[0]?.message }, { status: 400 })
    }
    const data = validateAndSanitizeRegistrationData(parsed.data)

    const registrationId = `REG-${randomUUID()}`

    // Hash password before storing
    const hashedPassword = await bcrypt.hash(data.password, 10)

    // Set role based on application type
    const role = data.applicationType === 'leadership' ? 'leader' : 'member'

    const registration = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${data.emailId}, 0))`)
      const [existing] = await tx.select({ id: schema.registrations.id }).from(schema.registrations)
        .where(sql`lower(${schema.registrations.emailId}) = ${data.emailId}`).limit(1)
      if (existing) return null
      const [created] = await tx.insert(schema.registrations).values({
        ...data,
        password: hashedPassword,
        role,
        skills: JSON.stringify(data.skills),
        registrationId,
      }).returning({ id: schema.registrations.id })
      return created
    })
    if (!registration) {
      return NextResponse.json({ success: false, message: "An account already uses this email" }, { status: 409 })
    }

    logger.info("Registration saved to database", {
      id: registration.id,
      registrationId,
    })

    const emailHtml = getRegistrationConfirmationEmail({
      name: data.name,
      applicationType: data.applicationType,
      registrationId,
    })

    await sendEmail({
      to: data.emailId,
      subject: 'APTSAICUF Registration Confirmation',
      html: emailHtml,
    })

    const response = NextResponse.json({
      success: true,
      message: "Registration submitted successfully",
      data: {
        registrationId,
        applicationType: data.applicationType,
        name: data.name,
      },
    }, {
      headers: {
        'X-RateLimit-Limit': '3',
        'X-RateLimit-Remaining': rateLimitResult.remaining.toString(),
        'X-RateLimit-Reset': rateLimitResult.resetTime.toString(),
      }
    })
    return await allowPasskeyEnrollment(response, "member", String(registration.id))
  } catch (error) {
    logger.error("Registration failed", { error: error instanceof Error ? error.message : "Unknown error" }, error as Error)

    return NextResponse.json(
      {
        success: false,
        message: "Failed to submit registration",

      },
      { status: 500 }
    )
  }
}
