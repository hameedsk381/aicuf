"use client"

import { useState, type FormEvent } from "react"
import { Copy, Download, KeyRound } from "lucide-react"
import type { voters as voterTable } from "@/lib/db/schema"
import { AdminDialog, AdminEmpty, AdminFilter, AdminLoading, AdminNotice, AdminPage, AdminSearch, AdminStatus } from "@/components/admin/admin-ui"
import { adminDate, adminRequest, downloadAdminCsv, useAdminData } from "@/components/admin/admin-data"

type Voter = typeof voterTable.$inferSelect & { hasPasskey: boolean; hasVoted: boolean }
type Draft = Pick<Voter, "name" | "designation" | "unitName" | "mobileNo" | "status"> & { rollId: string }
type Mode = "edit" | "approve" | "remove" | "reset"
const filters: [string, string][] = [
  ["all", "All voters"], ["verification", "Needs verification"], ["approved", "Approved"], ["rejected", "Rejected"],
  ["no-passkey", "Approved, no passkey"], ["not-voted", "Approved, not voted"],
]
const fields: { name: keyof Omit<Draft, "status">; label: string; required?: boolean }[] = [
  { name: "name", label: "Full name", required: true },
  { name: "designation", label: "Designation", required: true },
  { name: "unitName", label: "Unit", required: true },
  { name: "mobileNo", label: "Mobile number", required: true },
  { name: "rollId", label: "Verified electoral-roll ID" },
]
const needsVerification = (voter: Voter) => voter.status === "pending" || (voter.status === "approved" && !voter.rollId)

export default function AdminVotersPage() {
  const { data, setData, error, loading, reload } = useAdminData<{ data: Voter[] }>("/api/admin/voters")
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState("all")
  const [selectedId, setSelectedId] = useState<number>()
  const [draft, setDraft] = useState<Draft>()
  const [mode, setMode] = useState<Mode>("edit")
  const [busy, setBusy] = useState(false)
  const [invite, setInvite] = useState("")
  const [failure, setFailure] = useState("")
  const [feedback, setFeedback] = useState("")
  const voters = data?.data ?? []
  const selected = voters.find(({ id }) => id === selectedId)
  const needle = query.trim().toLowerCase()
  const visible = voters.filter((v) => (
    filter === "all" || (filter === "verification" && needsVerification(v)) ||
    (v.status === filter && !needsVerification(v)) ||
    (v.status === "approved" && !needsVerification(v) &&
      ((filter === "no-passkey" && !v.hasPasskey) || (filter === "not-voted" && !v.hasVoted)))
  ) && [v.name, v.unitName, v.mobileNo, v.voterId, v.rollId].some((value) => value?.toLowerCase().includes(needle)))

  function select(voter: Voter, mode: Mode = "edit") {
    setSelectedId(voter.id)
    setDraft({
      name: voter.name, designation: voter.designation, unitName: voter.unitName,
      mobileNo: voter.mobileNo, status: voter.status, rollId: voter.rollId ?? "",
    })
    setMode(mode)
    setInvite("")
    setFailure("")
    setFeedback("")
  }

  function dismiss() {
    setSelectedId(undefined)
    setInvite("")
    setFailure("")
  }

  async function approve() {
    if (!selected) return
    setBusy(true)
    setFailure("")
    try {
      const { rollId } = await adminRequest<{ rollId: string }>("/api/admin/voters", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: selected.id, confirmEligibility: true }),
      })
      setData((previous) => previous && ({ ...previous, data: previous.data.map((record) =>
        record.id === selected.id ? { ...record, status: "approved", rollId } : record) }))
      dismiss()
      setFeedback("Voter verified and approved.")
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Could not approve this voter.")
    } finally {
      setBusy(false)
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selected || !draft) return
    setBusy(true)
    setFailure("")
    setFeedback("")
    const rollId = draft.rollId.trim().toUpperCase()
    try {
      const updates = {
        name: draft.name.trim(), designation: draft.designation.trim(), unitName: draft.unitName.trim(),
        mobileNo: draft.mobileNo.trim(), status: draft.status, ...(rollId ? { rollId } : {}),
      }
      await adminRequest("/api/admin/voters", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: selected.id, ...updates }),
      })
      setData((previous) => previous && ({ ...previous, data: previous.data.map((record) =>
        record.id === selected.id ? { ...record, ...updates } : record) }))
      setDraft({ ...draft, ...updates, rollId })
      if (draft.status === "rejected") setInvite("")
      setFeedback("Voter details saved.")
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Could not save voter details.")
    } finally {
      setBusy(false)
    }
  }

  async function issueLink(recover: boolean) {
    if (!selected) return
    setBusy(true)
    setFailure("")
    setFeedback("")
    setInvite("")
    try {
      const result = await adminRequest<{ token: string }>("/api/admin/voters/enrollment", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: selected.id, recover }),
      })
      if (recover) setData((previous) => previous && ({ ...previous, data: previous.data.map((record) =>
        record.id === selected.id ? { ...record, hasPasskey: false } : record) }))
      setInvite(new URL(`/voter/setup#${result.token}`, window.location.origin).href)
      setMode("edit")
      setFeedback(recover ? "Passkeys revoked. Share the new setup link directly with the voter." : "Setup link created.")
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Could not create a setup link.")
    } finally {
      setBusy(false)
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(invite)
      setFailure("")
      setFeedback("Setup link copied.")
    } catch {
      setFailure("Select the setup link and copy it manually.")
    }
  }

  async function remove() {
    if (!selected) return
    setBusy(true)
    setFailure("")
    setFeedback("")
    try {
      await adminRequest(`/api/admin/voters?id=${selected.id}`, { method: "DELETE" })
      setData((previous) => previous && ({ ...previous, data: previous.data.filter(({ id }) => id !== selected.id) }))
      dismiss()
      setFeedback("Voter deleted.")
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Could not delete voter.")
    } finally {
      setBusy(false)
    }
  }

  function exportRoll() {
    downloadAdminCsv(
      "electoral-roll",
      ["Voter ID", "Verified roll ID", "Name", "Designation", "Unit", "Mobile", "Status", "Passkey", "Voted", "Registered"],
      visible.map((v) => [
        v.voterId,
        v.rollId ?? "",
        v.name,
        v.designation,
        v.unitName,
        v.mobileNo,
        needsVerification(v) ? "pending" : v.status,
        v.hasPasskey ? "Set up" : "Missing",
        v.hasVoted ? "Yes" : "No",
        adminDate(String(v.createdAt)),
      ]),
    )
  }

  return <AdminPage title="Voter roll" description="Check electoral-roll IDs, approve voters, and manage passkey access."
    action={<button className="admin-button-secondary" disabled={!visible.length} onClick={exportRoll}>
      <Download className="h-4 w-4" aria-hidden="true" /> Download electoral roll
    </button>}>
    {feedback && !selected && <AdminNotice>{feedback}</AdminNotice>}
    <section className="admin-card overflow-hidden" aria-label="Voters">
      <div className="flex flex-wrap items-center gap-3 border-b border-stone-200 p-4 sm:p-5">
        <AdminSearch value={query} onChange={setQuery} label="Search voters" />
        <AdminFilter value={filter} onChange={setFilter} label="Voter status" options={filters} />
        {!loading && !error && <p className="ml-auto text-sm text-stone-600">{visible.length} of {voters.length} voters</p>}
      </div>
      {loading ? <AdminLoading label="Loading voters…" /> : error ? <div className="p-5">
        <AdminNotice error>{error} <button className="font-semibold underline" onClick={reload}>Try again</button></AdminNotice>
      </div> : visible.length ? <div className="overflow-x-auto">
        <table className="admin-table">
          <thead><tr><th scope="col">Voter</th><th scope="col" className="hidden sm:table-cell">Verified roll ID</th><th scope="col">Status</th><th scope="col">Passkey</th><th scope="col" className="hidden sm:table-cell">Voted</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{visible.map((voter) => <tr key={voter.id}>
            <td className="max-w-64 break-words"><p className="font-semibold">{voter.name}</p><p className="mt-1 text-xs text-stone-600">{voter.unitName} · {voter.designation}</p></td>
            <td className="hidden max-w-48 break-words font-mono text-xs text-stone-700 sm:table-cell">{voter.rollId || "—"}</td>
            <td><AdminStatus value={needsVerification(voter) ? "pending" : voter.status} /></td>
            <td className="text-sm text-stone-700">{voter.hasPasskey ? "Set up" : "Missing"}</td>
            <td className="hidden text-sm text-stone-700 sm:table-cell">{voter.hasVoted ? "Yes" : "No"}</td>
            <td className="text-right"><div className="flex flex-wrap justify-end gap-2">
              {needsVerification(voter) && <button className="font-semibold text-[#782642] hover:underline" aria-label={`Approve ${voter.name}`} onClick={() => select(voter, "approve")}>Approve</button>}
              <button className="font-semibold text-[#782642] hover:underline" aria-label={`Manage ${voter.name}`} onClick={() => select(voter)}>Manage</button>
            </div></td>
          </tr>)}</tbody>
        </table>
      </div> : <AdminEmpty title={voters.length ? "No voters match these filters" : "No voters yet"} />}
    </section>
    {selected && draft && <AdminDialog title={mode === "approve" ? `Approve ${selected.name}?` : mode === "remove" ? "Delete this voter?" : mode === "reset" ? "Reset voter passkeys?" : selected.name}
      description={selected.voterId} onClose={dismiss} busy={busy}>
      <div className="space-y-5">
        {failure && <AdminNotice error>{failure}</AdminNotice>}
        {feedback && <AdminNotice>{feedback}</AdminNotice>}
        {mode === "approve" ? <div className="space-y-4">
          <p className="text-sm text-stone-700">Confirm that this voter is eligible. Their electoral roll ID will be <strong className="break-all">{selected.rollId || selected.voterId}</strong>.</p>
          <div className="flex flex-wrap justify-end gap-2">
            <button className="admin-button-secondary" disabled={busy} onClick={dismiss}>Cancel</button>
            <button className="admin-button" disabled={busy} onClick={approve}>{busy ? "Working…" : "Confirm eligibility and approve"}</button>
          </div>
        </div> : mode !== "edit" ? <div className="space-y-4">
          {mode === "reset" && <p className="text-sm text-stone-700">This revokes the voter’s passkeys, active voting sessions, and previous setup links.</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button className="admin-button-secondary" disabled={busy} onClick={() => { setFailure(""); setMode("edit") }}>Cancel</button>
            <button className="admin-button" disabled={busy} onClick={mode === "reset" ? () => issueLink(true) : remove}>
              {busy ? "Working…" : mode === "reset" ? "Reset and create link" : "Delete voter"}
            </button>
          </div>
        </div> : <>
          <form onSubmit={save}>
            <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
              {fields.map((field) => <label className="grid gap-1.5 text-sm font-medium" key={field.name}>
                {field.label}
                <input className="admin-field w-full" required={field.required || (field.name === "rollId" && Boolean(selected.rollId))} type={field.name === "mobileNo" ? "tel" : "text"}
                  value={draft[field.name]}
                  onChange={(event) => setDraft({ ...draft, [field.name]: event.target.value })} />
              </label>)}
              <label className="grid gap-1.5 text-sm font-medium">Approval status
                <select className="admin-field" value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value })}>
                  <option value="pending">Pending review</option>
                  <option value="approved" disabled={!draft.rollId.trim()}>Approved</option>
                  <option value="rejected">Rejected</option>
                </select>
              </label>
              <p className="text-xs text-stone-600 sm:col-span-2">Enter the verified roll ID before approving a voter.</p>
              <div className="sm:col-span-2"><button type="submit" className="admin-button">{busy ? "Working…" : "Save voter"}</button></div>
            </fieldset>
          </form>
          <section className="space-y-3 border-t border-stone-200 pt-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold"><KeyRound className="h-4 w-4" aria-hidden="true" /> Passkey access</h3>
            {selected.status === "rejected" ? <p className="text-sm text-stone-600">Passkey setup is unavailable for rejected voters.</p> : <>
              <div className="flex flex-wrap gap-2">
                <button className="admin-button-secondary" disabled={busy} onClick={() => issueLink(false)}>Create setup link</button>
                <button className="admin-button-secondary" disabled={busy} onClick={() => { setFailure(""); setFeedback(""); setMode("reset") }}>Reset passkeys</button>
              </div>
              {invite && <div className="space-y-2 rounded-xl border border-stone-200 bg-stone-50 p-3">
                <label className="block text-sm font-medium">One-time setup link
                  <input className="admin-field mt-1 w-full" readOnly value={invite} onFocus={(event) => event.target.select()} />
                </label>
                <p className="text-xs text-stone-600">Share directly with the voter. The link expires in 24 hours.</p>
                <button className="admin-button-secondary" disabled={busy} onClick={copyLink}><Copy className="h-4 w-4" aria-hidden="true" /> Copy link</button>
              </div>}
            </>}
          </section>
          <div className="border-t border-stone-200 pt-4">
            <button className="text-sm font-semibold text-rose-800 hover:underline" disabled={busy}
              onClick={() => { setFailure(""); setFeedback(""); setMode("remove") }}>Delete voter</button>
          </div>
        </>}
      </div>
    </AdminDialog>}
  </AdminPage>
}
