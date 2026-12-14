"use client"

import { useState } from "react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import type { PublicKeyCredentialRequestOptionsJSON } from "@simplewebauthn/browser"

export default function CastVoteForm() {
  const [voterId, setVoterId] = useState("")
  const [signedInVoterId, setSignedInVoterId] = useState("")
  const [step, setStep] = useState<"id" | "vote" | "done">("id")
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [electionId, setElectionId] = useState<number>()
  const [electionName, setElectionName] = useState("")
  const [positions, setPositions] = useState<{ position: string; candidates: { id: number; name: string; unitName: string }[] }[]>([])
  const [selections, setSelections] = useState<Record<string, number | null>>({})

  const startAuth = async () => {
    setIsLoading(true)
    setError(null)
    try {
      const optionsRes = await fetch('/api/election/options')
      const optionsData = await optionsRes.json()
      if (!optionsRes.ok || !optionsData.success) throw new Error(optionsData.message || 'Failed to load election options')
      const positionsLoaded = optionsData.positions as Array<{ position: string; candidates: { id: number; name: string; unitName: string }[] }>
      if (!positionsLoaded.length) throw new Error("There are no contested positions open for voting.")

      const optsRes = await fetch("/api/auth/passkey/voter/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ voterId, step: "options" }),
        credentials: "include",
      })
      const raw = await optsRes.json()

      if (!optsRes.ok) {

        throw new Error(raw.error || "Failed to get options")
      }

      const opts = raw?.challenge ? raw : (raw?.optionsJSON ?? raw?.options ?? raw?.publicKey ?? raw?.requestOptions)
      if (!opts?.challenge || !raw.attemptId) {

        throw new Error("Invalid authentication options")
      }

      const { startAuthentication } = await import("@simplewebauthn/browser")

      const authResp = await startAuthentication({ optionsJSON: opts as PublicKeyCredentialRequestOptionsJSON })

      const verifyRes = await fetch("/api/auth/passkey/voter/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ voterId, step: "verify", attemptId: raw.attemptId, assertionResponse: authResp }),
        credentials: "include",
      })
      const verifyData = await verifyRes.json()
      if (!verifyRes.ok) throw new Error(verifyData.error || "Passkey authentication failed")

      setSignedInVoterId(verifyData.voterId)
      setElectionId(optionsData.electionId)
      setElectionName(optionsData.electionName)
      setPositions(positionsLoaded)
      const init: Record<string, number | null> = {}
      for (const p of positionsLoaded) {
        init[p.position] = null
      }
      setSelections(init)
      setStep("vote")
    } catch (e) {
      console.error("Passkey authentication error:", e)
      setError(e instanceof Error ? e.message : "Authentication failed")
    } finally {
      setIsLoading(false)
    }
  }

  const castVote = async () => {
    setIsLoading(true)
    setError(null)
    try {
      const res = await fetch("/api/vote/cast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ electionId, voterId: signedInVoterId, selections: Object.entries(selections).filter(([, nominationId]) => nominationId !== null).map(([position, nominationId]) => ({ position, nominationId })) }),
        credentials: "include",
      })
      const data = await res.json()
      if (!res.ok) {
        if (res.status === 401 || res.status === 409) setStep("id")
        throw new Error(data.message || "Failed to cast vote")
      }
      setStep("done")
    } catch (e) {
      setError(e instanceof Error ? e.message : "Vote submission failed")
    } finally {
      setIsLoading(false)
    }
  }

  if (step === "done") {
    const chosen = positions.map(p => {
      const id = selections[p.position]
      const candidate = p.candidates.find(c => c.id === id)
      return { position: p.position, candidate }
    }).filter(x => x.candidate)

    return (
      <div className="space-y-6">
        <div role="status" className="p-4 bg-green-50 border border-green-200 text-green-900">
          <div className="text-sm">Thank you for voting. Your ballot has been recorded.</div>
          <div className="text-xs text-green-800 mt-1">You cannot change your vote after submission.</div>
        </div>

        <div className="border border-gray-200">
          <div className="px-4 py-3 border-b bg-gray-50">
            <h2 className="text-sm font-light">Your Selections</h2>
          </div>
          <table className="min-w-full text-sm">
            <thead>
              <tr className="bg-gray-50">
                <th className="px-4 py-2 text-left">Position</th>
                <th className="px-4 py-2 text-left">Candidate</th>
                <th className="px-4 py-2 text-left">Unit</th>
              </tr>
            </thead>
            <tbody>
              {chosen.map(x => (
                <tr key={x.position} className="border-t">
                  <td className="px-4 py-2">{x.position}</td>
                  <td className="px-4 py-2">{x.candidate!.name}</td>
                  <td className="px-4 py-2">{x.candidate!.unitName}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="text-xs text-muted-foreground">Ballot submitted at {new Date().toLocaleString()}</div>
      </div>
    )
  }

  return (
    <div className="grid gap-6">
      {error && <div role="alert" className="p-3 bg-red-50 border border-red-200 text-red-800 text-sm"><strong>Error:</strong> {error}</div>}
      {step === "id" && (
        <>
          <div className="grid gap-2">
            <label htmlFor="voterId" className="text-sm font-light">Voter ID or roll ID</label>
            <Input id="voterId" value={voterId} onChange={(e) => setVoterId(e.target.value)} placeholder="Enter your voter ID or roll ID" />
            <p className="text-xs text-muted-foreground">
              Enter your electoral-roll ID, or the voter ID you received when you registered.
            </p>
          </div>
          <Button onClick={startAuth} disabled={!voterId || isLoading} className="rounded-none bg-maroon hover:bg-maroon/90 text-white">
            {isLoading ? "Authenticating..." : "Authenticate and Continue"}
          </Button>
        </>
      )}
      {step === "vote" && (
        <>
          <h2 className="text-lg font-semibold text-maroon">{electionName}</h2>
          <div className="grid gap-6">
            {positions.map(p => (
              <fieldset key={p.position} className="grid gap-2">
                <legend className="mb-2 text-sm font-medium">{p.position}</legend>
                <div className="grid gap-2">
                  {p.candidates.map(c => (
                    <label key={c.id} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name={`candidate-${p.position}`}
                        value={c.id}
                        checked={selections[p.position] === c.id}
                        onChange={() => setSelections(prev => ({ ...prev, [p.position]: c.id }))}
                      />
                      <span className="text-sm">{c.name} — {c.unitName}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>

          <Button onClick={castVote} disabled={Object.values(selections).some(v => v == null) || isLoading} className="rounded-none bg-maroon hover:bg-maroon/90 text-white mt-4">
            {isLoading ? "Submitting..." : "Cast Vote"}
          </Button>
        </>
      )}
    </div>
  )
}
