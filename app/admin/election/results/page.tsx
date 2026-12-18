"use client"

import { useEffect, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { ArrowRight, Award, CheckCircle2, Download, FileCheck2, Printer, RefreshCw, UsersRound, Vote } from "lucide-react"
import { AdminDialog, AdminEmpty, AdminLoading, AdminNotice, AdminPage, AdminStatus } from "@/components/admin/admin-ui"
import { adminRequest, downloadAdminCsv } from "@/components/admin/admin-data"

const scheduleFields = [
  ["nominationsStartAt", "Nominations open"], ["nominationsEndAt", "Nominations close"],
  ["votingStartAt", "Voting opens"], ["votingEndAt", "Voting closes"],
] as const
type ScheduleField = typeof scheduleFields[number][0]
type Election = {
  id: number
  name: string
  status: "draft" | "open" | "closed"
  openedAt?: string | null
  closedAt?: string | null
} & Record<ScheduleField, string | null>

const dateTime = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })
const showTime = (value: string | null | undefined) => value ? dateTime.format(new Date(value)) : "Not set"
// Date inputs hold India time, whatever the administrator's own time zone is.
const toInput = (value: string | null) => value ? new Date(Date.parse(value) + 330 * 60000).toISOString().slice(0, 16) : ""
type Candidate = { candidateId: number; name: string; unitName: string; count: number; approved: boolean }
type Readiness = { pendingNominations: number; eligibleVoters: number; eligibleWithoutPasskey: number; votersToVerify: number }
type Results = { election: Election; sealed: true; ballotsCast: number } | {
  election: Election
  sealed: false
  ballotsCast: number
  eligibleVoters?: number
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

  function sortCandidates(candidates: Candidate[]) {
    return [...candidates].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
  }

  function sharePercent(count: number, total: number) {
    return total > 0 ? `${((count / total) * 100).toFixed(1)}%` : "—"
  }

  function exportResults() {
    if (!report || report.sealed) return
    downloadAdminCsv("election-results", ["Election", "Position", "Rank", "Candidate", "Unit", "Votes", "Vote Share (%)", "Outcome"],
      Object.entries(report.results).flatMap(([position, candidates]) => {
        const ranked = sortCandidates(candidates)
        const total = ranked.reduce((sum, { count }) => sum + count, 0)
        return ranked.map((candidate, index) => [
          report.election.name,
          position,
          index + 1,
          candidate.name,
          candidate.unitName,
          candidate.count,
          total > 0 ? ((candidate.count / total) * 100).toFixed(1) : "0.0",
          outcome(position, candidate),
        ])
      }))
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
    {current && <section className="admin-card overflow-hidden print:hidden" aria-label="Current election">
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

    {elections.length > 0 && <section aria-label="Election results" className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3 print:hidden">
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
        <div className="flex flex-wrap items-center gap-2">
          {report && !report.sealed && report.election.id === selected && <>
            <button className="admin-button" onClick={() => window.print()}>
              <Printer className="h-4 w-4" aria-hidden="true" /> Print / Save PDF
            </button>
            <button className="admin-button-secondary" onClick={exportResults}>
              <Download className="h-4 w-4" aria-hidden="true" /> Export CSV
            </button>
          </>}
          <button className="admin-button-secondary" onClick={refreshResults} disabled={reportLoading}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" /> Refresh results
          </button>
        </div>
      </div>
      {reportError && <AdminNotice error>{reportError}</AdminNotice>}
      {reportLoading && <div className="admin-card"><AdminLoading label="Loading results…" /></div>}
      {!reportLoading && report?.sealed && report.election.id === selected && <div className="admin-card p-6">
        <p className="mb-3 text-sm text-stone-700">Ballots cast so far: <span className="font-semibold tabular-nums">{report.ballotsCast}</span></p>
        <AdminEmpty title="Results are available after the election closes" />
      </div>}
      {!reportLoading && report && !report.sealed && report.election.id === selected && (() => {
        const entries = Object.entries(report.results)
        const unopposedCount = entries.filter(([position]) => report.unopposedPositions.includes(position)).length
        const contestedCount = entries.length - unopposedCount
        const eligibleCount = report.eligibleVoters ?? 0
        const turnoutPct = eligibleCount > 0 ? Math.min(100, (report.ballotsCast / eligibleCount) * 100) : null
        return <div className="space-y-6">
          {/* Official Report Header */}
          <header className="admin-card print-avoid-break overflow-hidden">
            <div className="border-b border-stone-200 bg-[#351b2a] px-6 py-5 text-white print:bg-white print:text-stone-900">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-white p-1.5 print:border print:border-stone-300">
                    <Image src="/aicuf-centennial-logo.png" width={36} height={36} alt="APTSAICUF emblem" className="object-contain" />
                  </span>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#e8ccd7] print:text-stone-600">
                      Andhra–Telangana All India Catholic University Federation
                    </p>
                    <h2 className="mt-0.5 text-xl font-semibold tracking-tight sm:text-2xl">
                      Official Election Result Report
                    </h2>
                  </div>
                </div>
                <div className="text-left sm:text-right">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-white print:border print:border-stone-300 print:bg-stone-100 print:text-stone-800">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {report.election.status === "closed" ? "Final Certified Tally" : "Voting Window Ended"}
                  </span>
                  <p className="mt-1.5 text-xs text-[#e8ccd7] print:text-stone-600">
                    Election #{report.election.id} · Generated {dateTime.format(new Date())} IST
                  </p>
                </div>
              </div>
            </div>
            <div className="grid gap-4 px-6 py-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <p className="text-xs font-medium text-stone-500">Election Title</p>
                <p className="mt-0.5 font-semibold text-stone-900">{report.election.name}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-stone-500">Voting Opens</p>
                <p className="mt-0.5 font-medium text-stone-800">{showTime(report.election.votingStartAt ?? report.election.openedAt)}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-stone-500">Voting Closes</p>
                <p className="mt-0.5 font-medium text-stone-800">{showTime(report.election.votingEndAt ?? report.election.closedAt)}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-stone-500">Tally Finalized</p>
                <p className="mt-0.5 font-medium text-stone-800">{showTime(report.election.closedAt ?? report.election.votingEndAt)}</p>
              </div>
            </div>
          </header>

          {/* Executive Summary KPIs */}
          <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 print:grid-cols-4">
            <div className="admin-card print-avoid-break p-5">
              <dt className="text-xs font-semibold uppercase tracking-wider text-stone-500">Eligible Voters</dt>
              <dd className="mt-2 text-2xl font-semibold tabular-nums text-stone-900">{eligibleCount}</dd>
              <p className="mt-1 text-xs text-stone-500">Approved on electoral roll</p>
            </div>
            <div className="admin-card print-avoid-break p-5">
              <dt className="text-xs font-semibold uppercase tracking-wider text-stone-500">Ballots Cast</dt>
              <dd className="mt-2 text-2xl font-semibold tabular-nums text-[#782642]">{report.ballotsCast}</dd>
              <p className="mt-1 text-xs text-stone-500">Verified ballots recorded</p>
            </div>
            <div className="admin-card print-avoid-break p-5">
              <dt className="text-xs font-semibold uppercase tracking-wider text-stone-500">Voter Turnout</dt>
              <dd className="mt-2 text-2xl font-semibold tabular-nums text-stone-900">
                {turnoutPct !== null ? `${turnoutPct.toFixed(1)}%` : "—"}
              </dd>
              {turnoutPct !== null && <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-stone-100" aria-hidden="true">
                <div className="h-full rounded-full bg-[#782642]" style={{ width: `${turnoutPct}%` }} />
              </div>}
            </div>
            <div className="admin-card print-avoid-break p-5">
              <dt className="text-xs font-semibold uppercase tracking-wider text-stone-500">Positions</dt>
              <dd className="mt-2 text-2xl font-semibold tabular-nums text-stone-900">{entries.length}</dd>
              <p className="mt-1 text-xs text-stone-500">{contestedCount} contested · {unopposedCount} unopposed</p>
            </div>
          </dl>

          {report.unresolvedSelections > 0 && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            {report.unresolvedSelections} historical selections have no candidate mapping and are excluded from candidate totals.
          </p>}
          {report.legacyChoices.length > 0 && <section className="admin-card print-avoid-break p-5">
            <h3 className="font-semibold">Historical free-text choices</h3>
            <ul className="mt-2 space-y-1 text-sm text-stone-700">
              {report.legacyChoices.map(({ choice, count }) => <li key={choice ?? "~unrecorded"} className="break-words">
                {choice ?? "No choice recorded"} · {count}
              </li>)}
            </ul>
          </section>}

          {/* Elected Office Bearers Summary Table */}
          {entries.length > 0 && <section className="admin-card print-avoid-break overflow-hidden" aria-label="Summary of elected office bearers">
            <div className="flex items-center gap-2 border-b border-stone-200 px-5 py-4">
              <Award className="h-4 w-4 text-[#782642]" aria-hidden="true" />
              <h3 className="font-semibold text-stone-900">Summary of Elected Office Bearers</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th scope="col">Position</th>
                    <th scope="col">Elected / Leading Candidate</th>
                    <th scope="col">Unit</th>
                    <th scope="col" className="text-right">Votes</th>
                    <th scope="col" className="text-right">Share</th>
                    <th scope="col">Outcome</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map(([position, candidates]) => {
                    const ranked = sortCandidates(candidates)
                    const total = ranked.reduce((sum, { count }) => sum + count, 0)
                    const isUnopposed = report.unopposedPositions.includes(position)
                    const topWinners = ranked.filter((candidate) => {
                      const label = outcome(position, candidate)
                      return label === "Winner" || label === "Elected unopposed" || label === "Tie"
                    })
                    if (!topWinners.length) {
                      return <tr key={position}>
                        <td className="font-semibold text-stone-900">{position}</td>
                        <td className="text-stone-500" colSpan={2}>No votes cast</td>
                        <td className="text-right tabular-nums text-stone-500">0</td>
                        <td className="text-right tabular-nums text-stone-500">—</td>
                        <td><AdminStatus value="no votes" /></td>
                      </tr>
                    }
                    return topWinners.map((winner, index) => {
                      const label = outcome(position, winner)
                      return <tr key={`${position}-${winner.candidateId}`}>
                        <td className="font-semibold text-stone-900">{index === 0 ? position : ""}</td>
                        <td className="font-semibold text-stone-900">{winner.name}</td>
                        <td className="text-stone-600">{winner.unitName}</td>
                        <td className="text-right font-semibold tabular-nums">{isUnopposed ? "—" : winner.count}</td>
                        <td className="text-right tabular-nums text-stone-600">{isUnopposed ? "—" : sharePercent(winner.count, total)}</td>
                        <td>
                          <span className={label === "Tie"
                            ? "inline-flex rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900"
                            : "inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800"}>
                            {label}
                          </span>
                        </td>
                      </tr>
                    })
                  })}
                </tbody>
              </table>
            </div>
          </section>}

          {/* Detailed Position-by-Position Breakdown */}
          {entries.length > 0 ? <section aria-label="Detailed tally by position" className="space-y-4">
            <h3 className="text-base font-semibold text-stone-900">Detailed Tally by Position</h3>
            <div className="grid gap-4 xl:grid-cols-2">
              {entries.map(([position, candidates]) => {
                const ranked = sortCandidates(candidates)
                const total = ranked.reduce((sum, { count }) => sum + count, 0)
                const max = Math.max(1, ...ranked.map(({ count }) => count))
                const isUnopposed = report.unopposedPositions.includes(position)
                const margin = !isUnopposed && ranked.length > 1 && ranked[0].count > ranked[1].count
                  ? ranked[0].count - ranked[1].count : 0
                return <section key={position} className="admin-card print-avoid-break overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-stone-50/70 px-5 py-3.5">
                    <div>
                      <h4 className="font-semibold text-stone-900">{position}</h4>
                      <p className="text-xs text-stone-500">
                        {isUnopposed ? "Unopposed slate" : `${total} ${total === 1 ? "vote" : "votes"} cast`}
                        {margin > 0 ? ` · Winning margin: ${margin} ${margin === 1 ? "vote" : "votes"}` : ""}
                      </p>
                    </div>
                    {isUnopposed
                      ? <AdminStatus value="unopposed" />
                      : <span className="rounded-full bg-[#f8edf1] px-2.5 py-1 text-xs font-semibold text-[#782642]">Contested</span>}
                  </div>
                  <ul className="divide-y divide-stone-100">
                    {ranked.map((candidate, index) => {
                      const label = outcome(position, candidate)
                      return <li key={candidate.candidateId} className="space-y-2 px-5 py-3.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-start gap-2.5">
                            <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-stone-100 text-xs font-semibold text-stone-700 tabular-nums">
                              {index + 1}
                            </span>
                            <div className="min-w-0">
                              <p className="break-words text-sm font-semibold text-stone-900">
                                {candidate.name}{!candidate.approved && " (historical)"}
                              </p>
                              <p className="text-xs text-stone-600">{candidate.unitName}</p>
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-sm font-semibold tabular-nums text-stone-900">
                              {isUnopposed ? "—" : candidate.count}
                              {!isUnopposed && <span className="ml-1 font-normal text-stone-500">{candidate.count === 1 ? "vote" : "votes"}</span>}
                            </p>
                            {!isUnopposed && <p className="text-xs tabular-nums text-stone-500">{sharePercent(candidate.count, total)}</p>}
                          </div>
                        </div>
                        {label && <div>
                          <span className={label === "Tie"
                            ? "inline-flex rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900"
                            : "inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800"}>
                            {label}
                          </span>
                        </div>}
                        {!isUnopposed && <div className="h-2 overflow-hidden rounded-full bg-stone-100" aria-hidden="true">
                          <div className={label === "Winner" ? "h-full rounded-full bg-[#782642]" : "h-full rounded-full bg-[#b87b90]"}
                            style={{ width: `${(candidate.count / max) * 100}%` }} />
                        </div>}
                      </li>
                    })}
                  </ul>
                </section>
              })}
            </div>
          </section> : <div className="admin-card"><AdminEmpty title="No candidates to report" /></div>}

          {/* Official Certification & Sign-off */}
          <footer className="admin-card print-avoid-break p-6">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-stone-700">Official Certification</h3>
            <p className="mt-1 text-xs leading-5 text-stone-600">
              This report reflects the verified electronic tally recorded by the APTSAICUF election system for {report.election.name}.
            </p>
            <div className="mt-8 grid gap-6 sm:grid-cols-3">
              {["Returning Officer", "State President", "State Secretary"].map((role) => (
                <div key={role} className="border-t border-stone-300 pt-2">
                  <p className="text-xs font-semibold text-stone-800">{role}</p>
                  <p className="mt-0.5 text-[11px] text-stone-500">Name, Signature &amp; Date</p>
                </div>
              ))}
            </div>
          </footer>
        </div>
      })()}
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
