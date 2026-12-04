import { NextResponse } from "next/server"
import { sql } from "drizzle-orm"
import { db } from "@/lib/db"
import { getRedisClient } from "@/lib/redis"

export const dynamic = "force-dynamic"

export async function GET() {
  try {
    await Promise.all([db.execute(sql`select 1`), getRedisClient().ping()])
    return NextResponse.json({ status: "ready" })
  } catch {
    return NextResponse.json({ status: "unavailable" }, { status: 503 })
  }
}
