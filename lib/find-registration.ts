import { desc, sql } from "drizzle-orm"
import { db } from "@/lib/db"
import { registrations } from "@/lib/db/schema"

// Email addresses match regardless of case. An exact match wins if older rows differ only by case.
export async function findRegistrationByEmail(email: string) {
  const address = email.trim()
  const [registration] = await db.select().from(registrations)
    .where(sql`lower(${registrations.emailId}) = lower(${address})`)
    .orderBy(desc(sql`${registrations.emailId} = ${address}`))
    .limit(1)
  return registration
}
