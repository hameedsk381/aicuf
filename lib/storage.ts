import { Client } from "minio"

export const BUCKET_NAME = process.env.S3_BUCKET_NAME || process.env.MINIO_BUCKET_NAME || "aicuf-uploads"

let storageClient: Client | undefined

export function getStorageClient() {
  if (!storageClient) {
    const endPoint = process.env.S3_ENDPOINT || process.env.MINIO_ENDPOINT
    const accessKey = process.env.S3_ACCESS_KEY || process.env.MINIO_ACCESS_KEY
    const secretKey = process.env.S3_SECRET_KEY || process.env.MINIO_SECRET_KEY

    if (!endPoint || !accessKey || !secretKey) {
      throw new Error("S3_ENDPOINT, S3_ACCESS_KEY, and S3_SECRET_KEY are required")
    }

    storageClient = new Client({
      endPoint,
      accessKey,
      secretKey,
      port: Number(process.env.S3_PORT || process.env.MINIO_PORT || "9000"),
      useSSL: (process.env.S3_USE_SSL || process.env.MINIO_USE_SSL) === "true",
      region: "us-east-1",
    })
  }

  return storageClient
}
