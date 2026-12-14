"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ArrowRight, Download, FileCheck2, RefreshCw, UsersRound, Vote } from "lucide-react"
import { AdminDialog, AdminEmpty, AdminLoading, AdminNotice, AdminPage, AdminStatus } from "@/components/admin/admin-ui"
import { adminRequest, downloadAdminCsv } from "@/components/admin/admin-data"

const scheduleFields = [
  ["nominationsStartAt", "Nominations open"], ["nominationsEndAt", "Nominations close"],
  ["votingStartAt", "Voting opens"], ["votingEndAt", "Voting closes"],
] as const
type ScheduleField = typeof scheduleFields[number][0]
type Election = { id: number; name: string; status: "draft" | "open" | "closed" } & Record<ScheduleField, string | null>

const dateTime = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })
const showTime = (value: string | null) => value ? dateTime.format(new Date(value)) : "Not set"
// Date inputs hold India time, whatever the administrator's own time zone is.
const toInput = (value: string | null) => value ? new Date(Date.parse(value) + 330 * 60000).toISOString().slice(0, 16) : ""
type Candidate = { candidateId: number; name: string; unitName: string; count: number; approved: boolean }
type Readiness = { pendingNominations: number; eligibleVoters: number; eligibleWithoutPasskey: number; votersToVerify: number }
type Results = { election: Election; sealed: true; ballotsCast: number } | {
  election: Election
  sealed: false
  ballotsCast: number
  results: Record<string, Candidate[]>
  unopposedPositions: string[]
  unresolvedSelections: number
  legacyChoices: { choice: string | null; count: number }[]
}

const electionActions = {
  open: {
    label: "Open voting",
    description: "The approved candidate slate will be frozen. Verified voters can submit ballots during the voting window.",
    feedback: "The candidate slate is frozen and the ballot is ready.",
  },
  close: {
    label: "Close voting",
    description: "This finalizes the election. The tally cannot change afterwards.",
    feedback: "Voting is closed and the tally is final.",
  },
  "finalize-unopposed": {
    label: "Finalize unopposed slate",
    description: "Use this when every approved candidate is unopposed. This closes nominations and finalizes the election without opening a ballot.",
    feedback: "The unopposed slate is final.",
  },
}

type ElectionAction = keyof typeof electionActions

const stages = [
  { status: "draft", title: "Review nominations" },
  { status: "open", title: "Open voting" },
  { status: "closed", title: "Close and tally" },
]

export default function AdminElectionResultsPage() {
  const [elections, setElections] = useState<Election[]>([])
  const [selected, setSelected] = useState<number>()
  const [report, setReport] = useState<Results>()
  const [readiness, setReadiness] = useState<Readiness | null>(null)
  const [name, setName] = useState("")
  const [loading, setLoading] = useState(true)
  const [reportLoading, setReportLoading] = useState(true)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const [reportError, setReportError] = useState("")
  const [feedback, setFeedback] = useState("")
  const [confirm, setConfirm] = useState<ElectionAction>()
  const [revision, setRevision] = useState(0)
  const [reportRevision, setReportRevision] = useState(0)
  const current = elections[0]
  const [schedule, setSchedule] = useState<Record<ScheduleField, string>>()
  const votingEndsLater = Boolean(current?.votingEndAt && Date.now() < Date.parse(current.votingEndAt))

  useEffect(() => {
    const controller = new AbortController()
    adminRequest<{ elections: Election[]; readiness: Readiness | null }>("/api/admin/election", { signal: controller.signal })
      .then(({ elections, readiness }) => {
        setElections(elections)
        setReadiness(readiness)
        setSelected((previous) => previous ?? elections[0]?.id)
      })
      .catch((error: Error) => { if (!controller.signal.aborted) setError(error.message) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [revision])

  useEffect(() => {
    if (!selected) return
    const controller = new AbortController()
    adminRequest<Results>(`/api/admin/election/results?electionId=${selected}`, { signal: controller.signal })
      .then(setReport)
      .catch((error: Error) => { if (!controller.signal.aborted) setReportError(error.message) })
      .finally(() => { if (!controller.signal.aborted) setReportLoading(false) })
    return () => controller.abort()
  }, [selected, elections, reportRevision])

  function refreshResults() {
    setReportError("")
    setReportLoading(true)
    setReportRevision((value) => value + 1)
  }

  // Unopposed candidates are elected. Otherwise the most votes wins, and equal top counts are a tie.
  function outcome(position: string, candidate: Candidate) {
    if (!report || report.sealed || !candidate.approved) return ""
    if (report.unopposedPositions.includes(position)) return "Elected unopposed"
    const counts = report.results[position].filter(({ approved }) => approved).map(({ count }) => count)
    const top = Math.max(...counts)
    if (!top || candidate.count !== top) return ""
    return counts.filter((count) => count === top).length > 1 ? "Tie" : "Winner"
  }

  function exportResults() {
    if (!report || report.sealed) return
    downloadAdminCsv("election-results", ["Election", "Position", "Candidate", "Unit", "Votes", "Outcome"],
      Object.entries(report.results).flatMap(([position, candidates]) => candidates.map((candidate) =>
        [report.election.name, position, candidate.name, candidate.unitName, candidate.count, outcome(position, candidate)])))
  }

  async function saveSchedule() {
    if (!schedule || !current) return
    setPending(true)
    setError("")
    setFeedback("")
    try {
      const times = Object.fromEntries(scheduleFields.map(([field]) => [field, `${schedule[field]}:00+05:30`]))
      const data = await adminRequest<{ election: Election }>("/api/admin/election", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "schedule", electionId: current.id, ...times }),
      })
      setElections((previous) => previous.map((election) => election.id === data.election.id ? data.election : election))
      setSchedule(undefined)
      setFeedback("Schedule saved.")
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not save the schedule.")
    } finally {
      setPending(false)
    }
  }

  async function changeElection(action: "create" | ElectionAction) {
    setPending(true)
    setError("")
    setFeedback("")
    try {
      const data = await adminRequest<{ election: Election }>("/api/admin/election", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action === "create" ? { action, name } : { action, electionId: current?.id }),
      })
      setReportLoading(true)
      setReportError("")
      setElections((previous) => [data.election, ...previous.filter(({ id }) => id !== data.election.id)])
      setSelected(data.election.id)
      setRevision((value) => value + 1)
      setName("")
      setConfirm(undefined)
      setFeedback(action === "create" ? "Draft election created." : electionActions[action].feedback)
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not update the election.")
    } finally {
      setPending(false)
    }
  }

  return <AdminPage title="Elections and results" description="Prepare the slate, manage voting, and review results by election.">
    {loading && <div className="admin-card"><AdminLoading label="Loading elections…" /></div>}
    {error && !confirm && <AdminNotice error>{error} {!current && <button className="font-semibold underline" onClick={() => {
      setError(""); setLoading(true); setRevision((value) => value + 1)
    }}>Try again</button>}</AdminNotice>}
    {feedback && <AdminNotice>{feedback}</AdminNotice>}
    {current && <section className="admin-card overflow-hidden" aria-label="Current election">
      <div className="flex flex-wrap justify-between gap-4 border-b border-stone-200 p-5 sm:p-6">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-2 text-sm font-medium text-stone-600">
            <Vote className="h-4 w-4" aria-hidden="true" /> Current election <AdminStatus value={current.status} />
          </div>
          <h2 className="break-words text-xl font-semibold">{current.name}</h2>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          {current.status === "draft" && <>
            <Link className="admin-button-secondary" href="/admin/nominations"><FileCheck2 className="h-4 w-4" aria-hidden="true" /> Nominations</Link>
            <Link className="admin-button-secondary" href="/admin/voters"><UsersRound className="h-4 w-4" aria-hidden="true" /> Voter roll</Link>
            <button className="admin-button" onClick={() => { setError(""); setRevision((value) => value + 1); setConfirm("open") }}>Open voting <ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
            <button className="admin-button-secondary" onClick={() => { setError(""); setConfirm("finalize-unopposed") }}>Finalize unopposed slate</button>
          </>}
          {current.status === "open" && <button className="admin-button" disabled={votingEndsLater} onClick={() => { setError(""); setConfirm("close") }}>Close voting</button>}
        </div>
      </div>
      <ol aria-label="Election stages" className="grid gap-2 p-5 sm:grid-cols-3 sm:gap-3 sm:p-6">
        {stages.map(({ status, title }) => <li key={status} aria-current={current.status === status ? "step" : undefined}
          className="flex items-center justify-between gap-2 rounded-[10px] border border-stone-200 px-3 py-2.5 text-sm text-stone-700 aria-[current=step]:border-[#cfa8b6] aria-[current=step]:bg-[#f8edf1] aria-[current=step]:font-semibold aria-[current=step]:text-[#782642]">
          {title}
          {current.status === status && <span className="h-2 w-2 shrink-0 rounded-full bg-[#782642]" aria-hidden="true" />}
        </li>)}
      </ol>
      <div className="space-y-3 border-t border-stone-200 px-5 py-4 text-sm sm:px-6">
        {schedule ? <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); saveSchedule() }}>
          <p className="text-xs text-stone-600">All times are India time (IST).</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {scheduleFields.map(([field, label]) => <label key={field} className="grid gap-1.5 font-medium">{label}
              <input type="datetime-local" required className="admin-field w-full" value={schedule[field]}
                onChange={(event) => setSchedule({ ...schedule, [field]: event.target.value })} />
            </label>)}
          </div>
          <div className="flex gap-2">
            <button type="submit" className="admin-button" disabled={pending}>{pending ? "Saving…" : "Save schedule"}</button>
            <button type="button" className="admin-button-secondary" disabled={pending} onClick={() => { setError(""); setSchedule(undefined) }}>Cancel</button>
          </div>
        </form> : <>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {scheduleFields.map(([field, label]) => <div key={field}><dt className="text-xs text-stone-600">{label}</dt>
              <dd className="mt-1 font-semibold">{showTime(current[field])}</dd></div>)}
          </dl>
          {current.status === "draft" && <button className="font-semibold text-[#782642] hover:underline" onClick={() => {
            setError("")
            setSchedule({
              nominationsStartAt: toInput(current.nominationsStartAt), nominationsEndAt: toInput(current.nominationsEndAt),
              votingStartAt: toInput(current.votingStartAt), votingEndAt: toInput(current.votingEndAt),
            })
          }}>Edit schedule</button>}
          {current.status === "open" && votingEndsLater && <p className="text-stone-600">You can close this election after voting ends.</p>}
        </>}
      </div>
      {current.status !== "closed" && readiness && <dl className="grid grid-cols-2 gap-3 border-t border-stone-200 px-5 py-4 text-sm sm:grid-cols-4 sm:px-6">
        {[
          ["Eligible voters", readiness.eligibleVoters],
          ["Eligible without passkey", readiness.eligibleWithoutPasskey],
          ["Voters to verify", readiness.votersToVerify],
          ["Nominations to review", readiness.pendingNominations],
        ].map(([label, value]) => <div key={label}><dt className="text-xs text-stone-600">{label}</dt>
          <dd className="mt-1 text-lg font-semibold tabular-nums">{value}</dd></div>)}
      </dl>}
      {current.status === "closed" && <form className="flex flex-wrap items-end gap-3 border-t border-stone-200 px-5 py-4 sm:px-6" onSubmit={(event) => {
        event.preventDefault()
        changeElection("create")
      }}>
        <label className="grid w-full gap-1.5 text-sm font-medium sm:max-w-xs">Next election name
          <input className="admin-field w-full" value={name} onChange={(event) => setName(event.target.value)} required maxLength={200} />
        </label>
        <button type="submit" className="admin-button" disabled={pending}>{pending ? "Creating…" : "Create draft election"}</button>
      </form>}
    </section>}

    {elections.length > 0 && <section aria-label="Election results" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="grid min-w-0 gap-1.5 text-sm font-semibold">View results for
          <select className="admin-field max-w-full" value={selected} onChange={(event) => {
            setReport(undefined)
            setReportError("")
            setReportLoading(true)
            setSelected(Number(event.target.value))
          }}>
            {elections.map(({ id, name, status }) => <option key={id} value={id}>{name} ({status})</option>)}
          </select>
        </label>
        {report && !report.sealed && report.election.id === selected && <button className="admin-button-secondary" onClick={exportResults}>
          <Download className="h-4 w-4" aria-hidden="true" /> Export CSV
        </button>}
        <button className="admin-button-secondary" onClick={refreshResults} disabled={reportLoading}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" /> Refresh results
        </button>
      </div>
      {reportError && <AdminNotice error>{reportError}</AdminNotice>}
      {!reportLoading && report && report.election.id === selected && <p className="text-sm text-stone-700">
        Ballots cast: <span className="font-semibold tabular-nums">{report.ballotsCast}</span>
      </p>}
      {reportLoading && <div className="admin-card"><AdminLoading label="Loading results…" /></div>}
      {!reportLoading && report?.sealed && report.election.id === selected && <div className="admin-card">
        <AdminEmpty title="Results are available after the election closes" />
      </div>}
      {!reportLoading && report && !report.sealed && report.election.id === selected && <div className="space-y-4">
        {report.unresolvedSelections > 0 && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          {report.unresolvedSelections} historical selections have no candidate mapping and are excluded from candidate totals.
        </p>}
        {report.legacyChoices.length > 0 && <section className="admin-card p-5">
          <h2 className="font-semibold">Historical free-text choices</h2>
          <ul className="mt-2 space-y-1 text-sm text-stone-700">
            {report.legacyChoices.map(({ choice, count }) => <li key={choice ?? "~unrecorded"} className="break-words">
              {choice ?? "No choice recorded"} · {count}
            </li>)}
          </ul>
        </section>}
        <div className="grid gap-4 xl:grid-cols-2">
          {Object.entries(report.results).map(([position, candidates]) => {
            const max = Math.max(1, ...candidates.map(({ count }) => count))
            return <section key={position} className="admin-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 px-5 py-4">
                <h2 className="font-semibold">{position}</h2>
                {report.unopposedPositions.includes(position) && <AdminStatus value="unopposed" />}
              </div>
              <ul className="divide-y divide-stone-100">
                {[...candidates].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).map((candidate) => (
                  <li key={candidate.candidateId} className="space-y-2 px-5 py-3">
                    <div className="flex justify-between gap-3">
                      <div className="min-w-0"><p className="break-words text-sm font-semibold">{candidate.name}{!candidate.approved && " (historical)"}</p>
                        <p className="text-xs text-stone-600">{candidate.unitName}</p>
                        {outcome(position, candidate) && <p className="mt-1 text-xs font-semibold text-[#782642]">{outcome(position, candidate)}</p>}</div>
                      <p className="shrink-0 text-sm font-semibold tabular-nums">{candidate.count} <span className="font-normal text-stone-600">{candidate.count === 1 ? "vote" : "votes"}</span></p>
                    </div>
                    {!report.unopposedPositions.includes(position) && <div className="h-1.5 overflow-hidden rounded-full bg-stone-100" aria-hidden="true">
                      <div className="h-full rounded-full bg-[#984561]" style={{ width: `${candidate.count / max * 100}%` }} />
                    </div>}
                  </li>
                ))}
              </ul>
            </section>
          })}
        </div>
        {!Object.keys(report.results).length && <div className="admin-card"><AdminEmpty title="No candidates to report" /></div>}
      </div>}
    </section>}

    {confirm && <AdminDialog title={`${electionActions[confirm].label}?`} description={current?.name}
      busy={pending} onClose={() => { setConfirm(undefined); setError("") }}>
      <div className="space-y-4">
        <p className="text-sm leading-6 text-stone-700">{electionActions[confirm].description}</p>
        {confirm === "open" && readiness && <ul className="space-y-1 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          {!readiness.eligibleVoters && <li>No voter is eligible yet.</li>}
          {readiness.eligibleWithoutPasskey > 0 && <li>Eligible voters without a passkey, who cannot vote: {readiness.eligibleWithoutPasskey}</li>}
          {readiness.votersToVerify > 0 && <li>Voters still to verify: {readiness.votersToVerify}</li>}
          {readiness.pendingNominations > 0 && <li>Unreviewed nominations, which will be left off the ballot: {readiness.pendingNominations}</li>}
          <li>Eligible voters: {readiness.eligibleVoters}</li>
        </ul>}
        {error && <AdminNotice error>{error}</AdminNotice>}
        <div className="flex justify-end gap-2">
          <button className="admin-button-secondary" disabled={pending} onClick={() => { setConfirm(undefined); setError("") }}>Cancel</button>
          <button className="admin-button" disabled={pending} onClick={() => changeElection(confirm)}>
            {pending ? "Working…" : electionActions[confirm].label}
          </button>
        </div>
      </div>
    </AdminDialog>}
  </AdminPage>
}
