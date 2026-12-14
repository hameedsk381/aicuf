"use client"

import { useState } from "react"
import { Download } from "lucide-react"
import { AdminDialog, AdminEmpty, AdminFilter, AdminLoading, AdminNotice, AdminPage, AdminSearch, AdminStatus } from "@/components/admin/admin-ui"
import { adminDate, adminRequest, downloadAdminCsv, useAdminData } from "@/components/admin/admin-data"

interface Registration {
  id: number
  name: string
  emailId: string
  mobileNo: string
  whatsappNo: string
  applicationType: string
  gender: string
  age: string
  course: string
  registrationNo: string
  religion: string
  address: string
  registrationId: string
  createdAt: string
  instagramId: string | null
  skills: string | null
  otherSkills: string | null
  eventExperience: string | null
  leadershipPosition: string | null
  justSocietyDefinition: string | null
  communicationExample: string | null
  aicufVision: string | null
  additionalMessage: string | null
}

// Optional answers, shown when the applicant filled them in and always included in the export.
const answers: [string, (record: Registration) => string][] = [
  ["Instagram", (r) => r.instagramId ?? ""],
  ["Skills", (r) => skillList(r.skills)],
  ["Other skills", (r) => r.otherSkills ?? ""],
  ["Event experience", (r) => r.eventExperience ?? ""],
  ["Leadership position", (r) => r.leadershipPosition ?? ""],
  ["What is a just society?", (r) => r.justSocietyDefinition ?? ""],
  ["Communication example", (r) => r.communicationExample ?? ""],
  ["Vision for AICUF", (r) => r.aicufVision ?? ""],
  ["Message", (r) => r.additionalMessage ?? ""],
]

function skillList(stored: string | null) {
  try {
    const skills: unknown = JSON.parse(stored || "[]")
    return Array.isArray(skills) ? skills.join(", ") : String(skills)
  } catch {
    return stored ?? ""
  }
}

export default function RegistrationsPage() {
  const { data, setData, error, loading, reload } = useAdminData<{ data: Registration[] }>("/api/admin/registrations")
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState("all")
  const [selectedId, setSelectedId] = useState<number>()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState("")
  const [feedback, setFeedback] = useState("")
  const records = data?.data ?? []
  const selected = records.find(({ id }) => id === selectedId)
  const needle = query.trim().toLowerCase()
  const visible = records.filter((record) => (filter === "all" || record.applicationType === filter) &&
    [record.name, record.emailId, record.registrationId, record.mobileNo, record.course].some((value) => value?.toLowerCase().includes(needle)))
  const types = [...new Set(records.map(({ applicationType }) => applicationType))].sort()
  const filters: [string, string][] = [["all", "All application types"], ...types.map((type): [string, string] => [type, type[0]?.toUpperCase() + type.slice(1)])]

  function dismiss() {
    setSelectedId(undefined)
    setConfirmDelete(false)
    setFailure("")
  }

  async function remove(id: number) {
    setBusy(true)
    setFailure("")
    try {
      await adminRequest(`/api/admin/registrations?id=${id}`, { method: "DELETE" })
      setData((current) => current && ({ ...current, data: current.data.filter((record) => record.id !== id) }))
      dismiss()
      setFeedback("Registration deleted.")
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Could not delete registration.")
    } finally {
      setBusy(false)
    }
  }

  function exportRecords() {
    downloadAdminCsv("registrations", ["Registration ID", "Name", "Email", "Mobile", "WhatsApp", "Type", "Gender", "Age", "Course", "Reg No", "Religion", "Address", "Date", ...answers.map(([label]) => label)],
      records.map((r) => [r.registrationId, r.name, r.emailId, r.mobileNo, r.whatsappNo, r.applicationType,
        r.gender, r.age, r.course, r.registrationNo, r.religion, r.address, adminDate(r.createdAt), ...answers.map(([, read]) => read(r))]))
  }

  return <AdminPage title="Registrations" description="Find and review membership and leadership applications."
    action={<button className="admin-button-secondary" disabled={!records.length} onClick={exportRecords}>
      <Download className="h-4 w-4" aria-hidden="true" /> Export CSV
    </button>}>
    {feedback && <AdminNotice>{feedback}</AdminNotice>}
    <section className="admin-card overflow-hidden" aria-label="Registration list">
      <div className="flex flex-wrap items-center gap-3 border-b border-stone-200 p-4 sm:p-5">
        <AdminSearch label="Search registrations" value={query} onChange={setQuery} />
        <AdminFilter label="Application type" value={filter} onChange={setFilter} options={filters} />
        {!loading && !error && <p className="ml-auto text-sm text-stone-600">{visible.length} of {records.length} registrations</p>}
      </div>
      {loading ? <AdminLoading label="Loading registrations…" /> : error ? <div className="p-5">
        <AdminNotice error>{error} <button className="font-semibold underline" onClick={reload}>Try again</button></AdminNotice>
      </div> : visible.length ? <div className="overflow-x-auto">
        <table className="admin-table">
          <thead><tr><th scope="col">Applicant</th><th scope="col">Type</th><th scope="col" className="hidden sm:table-cell">Submitted</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{visible.map((record) => <tr key={record.id}>
            <td className="max-w-[19rem] break-words"><p className="font-semibold">{record.name}</p><p className="mt-1 text-xs text-stone-600">{record.emailId}</p></td>
            <td><AdminStatus value={record.applicationType} /></td>
            <td className="hidden whitespace-nowrap text-stone-600 sm:table-cell">{adminDate(record.createdAt)}</td>
            <td className="text-right"><button className="font-semibold text-[#782642] hover:underline" aria-label={`View ${record.name}`}
              onClick={() => { dismiss(); setFeedback(""); setSelectedId(record.id) }}>View</button></td>
          </tr>)}</tbody>
        </table>
      </div> : <AdminEmpty title={records.length ? "No registrations match these filters" : "No registrations yet"} />}
    </section>
    {selected && <AdminDialog title={confirmDelete ? "Delete this registration?" : selected.name}
      description={selected.registrationId} busy={busy} onClose={dismiss}>
      <div className="space-y-5">
        {failure && <AdminNotice error>{failure}</AdminNotice>}
        {confirmDelete ? <div className="flex flex-wrap justify-end gap-2">
          <button className="admin-button-secondary" disabled={busy} onClick={() => setConfirmDelete(false)}>Cancel</button>
          <button className="admin-button" disabled={busy} onClick={() => remove(selected.id)}>{busy ? "Deleting…" : "Delete registration"}</button>
        </div> : <>
          <dl className="grid gap-4 break-words text-sm sm:grid-cols-2">
            {[
              ["Application type", selected.applicationType], ["Submitted", adminDate(selected.createdAt)],
              ["Email", selected.emailId], ["Mobile", selected.mobileNo], ["WhatsApp", selected.whatsappNo],
              ["Course", selected.course], ["Registration number", selected.registrationNo], ["Age", selected.age],
              ["Gender", selected.gender], ["Religion", selected.religion], ["Address", selected.address],
              ...answers.map(([label, read]) => [label, read(selected)]).filter(([, value]) => value),
            ].map(([label, value]) => <div key={label}><dt className="text-xs font-semibold text-stone-600">{label}</dt>
              <dd className="mt-1 whitespace-pre-wrap">{value || "—"}</dd></div>)}
          </dl>
          <div className="border-t border-stone-200 pt-4">
            <button className="text-sm font-semibold text-rose-800 hover:underline" onClick={() => setConfirmDelete(true)}>Delete registration</button>
          </div>
        </>}
      </div>
    </AdminDialog>}
  </AdminPage>
}
