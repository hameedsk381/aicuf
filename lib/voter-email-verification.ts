import { createHash } from "node:crypto"

export function voterEmailScope(token: string, electionId: number) {
  return `voter-email:${electionId}:${createHash("sha256").update(token).digest("hex")}`
}
