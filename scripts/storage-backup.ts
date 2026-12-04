import { once } from "node:events"
import { createInterface } from "node:readline"
import { BUCKET_NAME, getStorageClient } from "../lib/storage"

const client = getStorageClient()

async function readObject(key: string) {
  const stream = await client.getObject(BUCKET_NAME, key)
  const chunks = []
  for await (const chunk of stream) chunks.push(Buffer.from(chunk))
  return Buffer.concat(chunks)
}

async function backup() {
  for await (const { name } of client.listObjectsV2(BUCKET_NAME, "", true)) {
    if (!name) continue
    const stat = await client.statObject(BUCKET_NAME, name)
    const data = await readObject(name)
    const line = JSON.stringify({
      key: name,
      type: stat.metaData["content-type"] || "application/octet-stream",
      data: data.toString("base64"),
    })
    if (!process.stdout.write(line + "\n")) await once(process.stdout, "drain")
  }
}

async function restore() {
  if (!(await client.bucketExists(BUCKET_NAME))) await client.makeBucket(BUCKET_NAME, "us-east-1")
  const lines = createInterface({ input: process.stdin, crlfDelay: Infinity })
  for await (const line of lines) {
    const { key, type, data } = JSON.parse(line)
    if (typeof key !== "string" || !key || typeof type !== "string" || typeof data !== "string") {
      throw new Error("Invalid archive record")
    }
    const bytes = Buffer.from(data, "base64")
    const existing = await readObject(key).catch((error: { code?: string }) => {
      if (error.code === "NoSuchKey" || error.code === "NotFound") return null
      throw error
    })
    if (existing) {
      if (!existing.equals(bytes)) throw new Error("An existing object differs from the backup: " + key)
      continue
    }
    await client.putObject(BUCKET_NAME, key, bytes, bytes.length, { "Content-Type": type })
  }
}

const mode = process.argv[2]
if (mode !== "backup" && mode !== "restore") {
  console.error("Usage: bun storage-backup.js backup|restore")
  process.exit(1)
}
await (mode === "backup" ? backup() : restore())
