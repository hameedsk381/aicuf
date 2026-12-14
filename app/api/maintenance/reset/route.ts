import { createHash, timingSafeEqual } from "node:crypto"
import { sql } from "drizzle-orm"
import { NextRequest, NextResponse } from "next/server"
import { db, schema } from "@/lib/db"
import { getRedisClient } from "@/lib/redis"
import { BUCKET_NAME, getStorageClient } from "@/lib/storage"

export const runtime = "nodejs"

const keyPattern = /^[a-f0-9]{64}$/

function respond(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } })
}

export async function POST(request: NextRequest) {
  const expectedDigest = process.env.SITE_RESET_API_KEY_SHA256
  if (!expectedDigest || !keyPattern.test(expectedDigest)) return respond({ message: "Not found" }, 404)

  const authorization = request.headers.get("authorization")?.match(/^Bearer ([a-f0-9]{64})$/i)
  if (!authorization || !timingSafeEqual(
    createHash("sha256").update(authorization[1]).digest(),
    Buffer.from(expectedDigest, "hex"),
  )) return respond({ message: "Invalid reset API key" }, 401)

  if (request.headers.get("x-confirm-reset") !== "erase-all-site-data") {
    return respond({ message: "Missing explicit reset confirmation" }, 400)
  }

  try {
    return await db.transaction(async (tx) => {
      await tx.execute(sql`set local lock_timeout = '5s'`)
      const [receipt] = await tx.insert(schema.siteResetReceipts)
        .values({ keyDigest: expectedDigest }).onConflictDoNothing().returning()
      if (!receipt) return respond({ message: "This reset key has already been used" }, 409)

      const storage = getStorageClient()
      const redis = getRedisClient()
      const versioning = await storage.getBucketVersioning(BUCKET_NAME)
      if (versioning.Status) throw new Error("Reset requires a bucket without object versioning")
      await redis.ping()

      // Hold the app table locks while the dedicated storage and cache are cleared.
      await tx.execute(sql`truncate table
        ${schema.ballots}, ${schema.votes}, ${schema.nominations}, ${schema.elections},
        ${schema.voterPasskeyCredentials}, ${schema.voters}, ${schema.passkeyCredentials},
        ${schema.registrations}, ${schema.contacts}, ${schema.newsletters}, ${schema.siteContent}, ${schema.adminAuditLog}`)

      for await (const upload of storage.listIncompleteUploads(BUCKET_NAME, "", true)) {
        await storage.removeIncompleteUpload(BUCKET_NAME, upload.key)
      }
      for await (const object of storage.listObjectsV2(BUCKET_NAME, "", true)) {
        if (object.name) await storage.removeObject(BUCKET_NAME, object.name)
      }
      await redis.flushdb()

      return respond({ success: true, message: "Site data cleared. Maintenance mode is still enabled." })
    })
  } catch (error) {
    console.error("Site reset failed", error)
    return respond({ message: "Reset did not complete. Upload or cache deletion may have occurred. Keep maintenance mode enabled and retry with the same key." }, 503)
  }
}
