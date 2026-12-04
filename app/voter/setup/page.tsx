"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import VoterPasskeySetup from "@/components/voter/voter-passkey-setup"

export default function VoterSetup() {
  const [voterId, setVoterId] = useState("")
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)

  async function openLink() {
    setPending(true)
    setError("")
    try {
      const token = window.location.hash.slice(1)
      const response = await fetch("/api/auth/passkey/voter/enrollment", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.message)
      window.history.replaceState(null, "", window.location.pathname)
      setVoterId(result.voterId)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open setup link")
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="site-container max-w-xl space-y-4 py-12" id="main-content">
      <h1 className="text-3xl font-semibold text-maroon">Voter passkey setup</h1>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {voterId ? <VoterPasskeySetup voterId={voterId} /> :
        <Button onClick={openLink} disabled={pending}>{pending ? "Opening..." : "Open setup link"}</Button>}
    </main>
  )
}
