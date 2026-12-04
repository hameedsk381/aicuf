import { NextRequest, NextResponse } from "next/server"
import { checkRateLimit } from "@/lib/rate-limit"
import { z } from "zod"
import { db, schema } from "@/lib/db"
import { RATE_LIMIT } from "@/lib/constants"
import { sendEmail, getNewsletterWelcomeEmail } from "@/lib/email"

export async function POST(request: NextRequest) {
  try {
    const ip = request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "unknown"
    
    const rateLimitResult = await checkRateLimit(`newsletter:${ip}`, RATE_LIMIT.NEWSLETTER)

    if (!rateLimitResult.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Too many subscription attempts. Please try again later.",
        },
        { 
          status: 429,
          headers: {
            'X-RateLimit-Limit': '5',
            'X-RateLimit-Remaining': '0',
            'X-RateLimit-Reset': rateLimitResult.resetTime.toString(),
          }
        }
      )
    }

    const parsed = z.object({ email: z.string().trim().max(255).email().toLowerCase() })
      .safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ success: false, message: "Please provide a valid email address" }, { status: 400 })
    }
    const { email } = parsed.data
    const [subscription] = await db.insert(schema.newsletters).values({ email })
      .onConflictDoNothing().returning({ id: schema.newsletters.id })
    if (subscription) {
      await sendEmail({
        to: email,
        subject: "Welcome to APTSAICUF Newsletter",
        html: getNewsletterWelcomeEmail(),
      })
    }

    return NextResponse.json({
      success: true,
      message: "Successfully subscribed to newsletter",
      email,
    }, {
      headers: {
        'X-RateLimit-Limit': '5',
        'X-RateLimit-Remaining': rateLimitResult.remaining.toString(),
        'X-RateLimit-Reset': rateLimitResult.resetTime.toString(),
      }
    })
  } catch (error) {
    console.error("Newsletter subscription error:", error)

    return NextResponse.json(
      {
        success: false,
        message: "Failed to subscribe to newsletter",

      },
      { status: 500 }
    )
  }
}
