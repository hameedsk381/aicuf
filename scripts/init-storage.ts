import { BUCKET_NAME, getStorageClient } from "../lib/storage"

async function initializeStorage() {
  const client = getStorageClient()
  if (!(await client.bucketExists(BUCKET_NAME))) {
    await client.makeBucket(BUCKET_NAME, "us-east-1")
  }
  console.log(`Storage bucket ready: ${BUCKET_NAME}`)
}

initializeStorage().catch((error) => {
  console.error("Storage initialization failed:", error)
  process.exitCode = 1
})
