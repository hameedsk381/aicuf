"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

type Election = { id: number; name: string; status: "draft" | "open" | "closed" }
type Candidate = { candidateId: number; name: string; unitName: string; count: number; approved: boolean }
type Results = {
  election: Election
  results: Record<string, Candidate[]>
  unopposedPositions: string[]
  unresolvedSelections: number
  legacyChoices: { choice: string | null; count: number }[]
}

export default function AdminElectionResultsPage() {
  const [elections, setElections] = useState<Election[]>([])
  const [selected, setSelected] = useState<number>()
  const [report, setReport] = useState<Results>()
  const [name, setName] = useState("")
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const current = elections[0]

  useEffect(() => {
    fetch("/api/admin/election")
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load elections")
        const { elections } = await response.json() as { elections: Election[] }
        setElections(elections)
        setSelected(elections[0]?.id)
      })
      .catch((error: Error) => setError(error.message))
  }, [])

  useEffect(() => {
    if (!selected) return
    const controller = new AbortController()
    fetch(`/api/admin/election/results?electionId=${selected}`, { signal: controller.signal })
      .then(async (response) => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.message || "Could not load results")
        setReport(data)
      })
      .catch((error: Error) => { if (error.name !== "AbortError") setError(error.message) })
    return () => controller.abort()
  }, [selected, elections])

  async function changeElection(action: "create" | "open" | "close") {
    setPending(true)
    setError("")
    try {
      const response = await fetch("/api/admin/election", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action === "create" ? { action, name } : { action, electionId: current?.id }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.message || "Could not update election")
      setElections((previous) => [data.election, ...previous.filter(({ id }) => id !== data.election.id)])
      setSelected(data.election.id)
      setName("")
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not update election")
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="container max-w-5xl space-y-6 py-8" id="main-content">
      <Link href="/admin/dashboard" className="underline">Admin dashboard</Link>
      <h1 className="text-2xl font-semibold text-maroon">Elections and results</h1>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {current && <section className="space-y-3 rounded border p-4">
        <h2 className="font-semibold">{current.name} · {current.status}</h2>
        {current.status === "draft" && <>
          <p>Opening voting freezes approved nominations for this election.</p>
          <Button disabled={pending} onClick={() => changeElection("open")}>Open voting</Button>
        </>}
        {current.status === "open" && <>
          <p>Closing voting finalizes this election.</p>
          <Button disabled={pending} onClick={() => changeElection("close")}>Close voting</Button>
        </>}
        {current.status === "closed" && <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => {
          event.preventDefault()
          changeElection("create")
        }}>
          <label className="grid gap-1">Next election name
            <Input value={name} onChange={(event) => setName(event.target.value)} required maxLength={200} />
          </label>
          <Button type="submit" disabled={pending}>Create draft election</Button>
        </form>}
      </section>}
      {elections.length > 0 && <label className="grid w-fit gap-1">View election
        <select className="rounded border p-2" value={selected} onChange={(event) => {
          setReport(undefined)
          setSelected(Number(event.target.value))
        }}>
          {elections.map(({ id, name, status }) => <option key={id} value={id}>{name} ({status})</option>)}
        </select>
      </label>}
      {report && report.election.id === selected && <div className="space-y-6">
        {report.unresolvedSelections > 0 && <p role="status" className="rounded border p-3">
          {report.unresolvedSelections} historical selections have no candidate mapping and are excluded from candidate totals.
        </p>}
        {report.legacyChoices.length > 0 && <section className="rounded border p-4">
          <h2 className="font-semibold">Historical free-text choices</h2>
          <ul className="mt-2 space-y-1">
            {report.legacyChoices.map(({ choice, count }) => <li key={choice ?? "~unrecorded"} className="break-words">
              {choice ?? "No choice recorded"} · {count}
            </li>)}
          </ul>
        </section>}
        {Object.entries(report.results).map(([position, candidates]) => (
          <section key={position} className="overflow-x-auto rounded border p-4">
            <h2 className="mb-2 font-semibold">{position}</h2>
            {report.unopposedPositions.includes(position) && <p>Unopposed</p>}
            <table className="min-w-full text-sm">
              <thead><tr><th className="text-left">Candidate</th><th className="text-left">Unit</th><th className="text-right">Votes</th></tr></thead>
              <tbody>{[...candidates].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).map((candidate) => (
                <tr className="border-t" key={candidate.candidateId}>
                  <td className="py-2">{candidate.name}{!candidate.approved && " (historical)"}</td>
                  <td>{candidate.unitName}</td><td className="text-right">{candidate.count}</td>
                </tr>
              ))}</tbody>
            </table>
          </section>
        ))}
        {!Object.keys(report.results).length && <p>No candidates to report.</p>}
      </div>}
    </main>
  )
}
