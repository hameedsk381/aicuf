"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowUpRight, Download, FileText } from "lucide-react"
import { AdminDialog, AdminEmpty, AdminFilter, AdminLoading, AdminNotice, AdminPage, AdminSearch, AdminStatus } from "@/components/admin/admin-ui"
import { adminDate, adminRequest, downloadAdminCsv, useAdminData } from "@/components/admin/admin-data"

interface Nomination {
  id: number
  name: string
  unitName: string
  contestingFor: string
  educationQualification: string
  nocFilePath: string
  nocFileName: string
  status: string
  createdAt: string
}
const filters: [string, string][] = [["all", "All statuses"], ["pending", "Pending review"], ["approved", "Approved"], ["rejected", "Rejected"]]

function nominationFileUrl(path: string) {
  const key = path.replace(/^https?:\/\/[^/]+\/[^/]+\//, "")
  return `/api/files/${key.split("/").map(encodeURIComponent).join("/")}`
}

export default function NominationsPage() {
  const { data, setData, error, loading, reload } = useAdminData<{ data: Nomination[]; election?: { name: string; status: string } }>("/api/admin/nominations")
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState("all")
  const [selectedId, setSelectedId] = useState<number>()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState("")
  const [feedback, setFeedback] = useState("")
  const records = data?.data ?? []
  const election = data?.election
  const editable = election?.status === "draft"
  const selected = records.find(({ id }) => id === selectedId)
  const needle = query.trim().toLowerCase()
  const visible = records.filter((record) => (filter === "all" || record.status === filter) &&
    [record.name, record.unitName, record.contestingFor].some((value) => value.toLowerCase().includes(needle)))

  function dismiss() {
    setSelectedId(undefined)
    setConfirmDelete(false)
    setFailure("")
  }

  async function update(record: Nomination, action: "approved" | "rejected" | "pending" | "delete") {
    setBusy(true)
    setFailure("")
    setFeedback("")
    try {
      if (action === "delete") {
        await adminRequest(`/api/admin/nominations?id=${record.id}`, { method: "DELETE" })
        setData((current) => current && ({ ...current, data: current.data.filter(({ id }) => id !== record.id) }))
        dismiss()
        setFeedback("Nomination deleted.")
      } else {
        await adminRequest("/api/admin/nominations", {
          method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: record.id, status: action }),
        })
        setData((current) => current && ({ ...current, data: current.data.map((item) =>
          item.id === record.id ? { ...item, status: action } : item) }))
        setFeedback(action === "pending" ? "Nomination returned to review." : `Nomination ${action}.`)
      }
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Could not update nomination.")
    } finally {
      setBusy(false)
    }
  }

  return <AdminPage title="Nominations" description="Review candidates and their NOC documents before opening voting."
    action={<button className="admin-button-secondary" disabled={!records.length}
      onClick={() => downloadAdminCsv("nominations", ["Name", "Unit", "Position", "Education", "NOC file", "Status", "Date"],
        records.map((r) => [r.name, r.unitName, r.contestingFor, r.educationQualification, r.nocFileName, r.status, adminDate(r.createdAt)]))}>
      <Download className="h-4 w-4" aria-hidden="true" /> Export CSV
    </button>}>
    {election && <div className="admin-card flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
      <div className="flex flex-wrap items-center gap-2 text-sm"><span className="font-semibold">{election.name}</span>
        <AdminStatus value={election.status} />
        {!editable && <span className="text-stone-600">Candidate slate frozen</span>}
      </div>
      <Link href="/admin/election/results" className="text-sm font-semibold text-[#782642] hover:underline">Manage election</Link>
    </div>}
    {feedback && !selected && <AdminNotice>{feedback}</AdminNotice>}
    <section className="admin-card overflow-hidden" aria-label="Nomination list">
      <div className="flex flex-wrap items-center gap-3 border-b border-stone-200 p-4 sm:p-5">
        <AdminSearch label="Search nominations" value={query} onChange={setQuery} />
        <AdminFilter label="Nomination status" value={filter} onChange={setFilter} options={filters} />
        {!loading && !error && <p className="ml-auto text-sm text-stone-600">{visible.length} of {records.length} nominations</p>}
      </div>
      {loading ? <AdminLoading label="Loading nominations…" /> : error ? <div className="p-5">
        <AdminNotice error>{error} <button className="font-semibold underline" onClick={reload}>Try again</button></AdminNotice>
      </div> : visible.length ? <div className="overflow-x-auto">
        <table className="admin-table">
          <thead><tr><th scope="col">Candidate</th><th scope="col" className="hidden sm:table-cell">Position</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{visible.map((record) => <tr key={record.id}>
            <td className="max-w-[16rem] break-words"><p className="font-semibold">{record.name}</p><p className="mt-1 text-xs text-stone-600">{record.unitName}</p><p className="mt-1 text-xs text-stone-600 sm:hidden">{record.contestingFor}</p></td>
            <td className="hidden sm:table-cell">{record.contestingFor}</td><td><AdminStatus value={record.status} /></td>
            <td className="text-right"><button className="font-semibold text-[#782642] hover:underline" aria-label={`Review ${record.name}`}
              onClick={() => { dismiss(); setFeedback(""); setSelectedId(record.id) }}>{editable ? "Review" : "View"}</button></td>
          </tr>)}</tbody>
        </table>
      </div> : <AdminEmpty title={records.length ? "No nominations match these filters" : "No nominations yet"} />}
    </section>
    {selected && <AdminDialog title={confirmDelete ? "Delete this nomination?" : selected.name}
      description={`${selected.contestingFor} · ${selected.unitName}`} onClose={dismiss} busy={busy}>
      <div className="space-y-4">
        {failure && <AdminNotice error>{failure}</AdminNotice>}
        {feedback && <AdminNotice>{feedback}</AdminNotice>}
        {confirmDelete ? <div className="flex flex-wrap justify-end gap-2">
          <button className="admin-button-secondary" disabled={busy} onClick={() => setConfirmDelete(false)}>Cancel</button>
          <button className="admin-button" disabled={busy} onClick={() => update(selected, "delete")}>{busy ? "Deleting…" : "Delete nomination"}</button>
        </div> : <>
          <div className="flex items-center gap-3"><AdminStatus value={selected.status} /><time className="text-sm text-stone-600">{adminDate(selected.createdAt)}</time></div>
          <div><h3 className="text-sm font-semibold">Education</h3>
            <p className="mt-1 whitespace-pre-wrap break-words text-sm text-stone-700">{selected.educationQualification}</p></div>
          <div className="rounded-xl border border-stone-200 bg-stone-50 px-4 py-3">
            <div className="flex items-start gap-2 text-sm font-semibold"><FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-all">{selected.nocFileName}</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <a className="admin-button-secondary" href={nominationFileUrl(selected.nocFilePath)} target="_blank" rel="noreferrer">
                View NOC <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </a>
              <a className="admin-button-secondary" download={selected.nocFileName} href={nominationFileUrl(selected.nocFilePath) + "?download=true"}>Download</a>
            </div>
          </div>
          {editable && <div className="flex flex-wrap items-center gap-2 border-t border-stone-200 pt-4">
            {selected.status !== "approved" && <button className="admin-button" disabled={busy} onClick={() => update(selected, "approved")}>Approve</button>}
            {selected.status === "pending" && <button className="admin-button-secondary" disabled={busy} onClick={() => update(selected, "rejected")}>Reject</button>}
            {selected.status === "approved" && <button className="admin-button-secondary" disabled={busy} onClick={() => update(selected, "pending")}>Return to review</button>}
            <button className="ml-auto min-h-10 px-2 text-sm font-semibold text-rose-800 hover:underline" disabled={busy}
              onClick={() => { setFailure(""); setFeedback(""); setConfirmDelete(true) }}>Delete</button>
          </div>}
        </>}
      </div>
    </AdminDialog>}
  </AdminPage>
}
