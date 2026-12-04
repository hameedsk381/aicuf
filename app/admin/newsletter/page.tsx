"use client"

import { useState } from "react"
import { Download } from "lucide-react"
import { AdminDialog, AdminEmpty, AdminLoading, AdminNotice, AdminPage, AdminSearch } from "@/components/admin/admin-ui"
import { adminDate, adminRequest, downloadAdminCsv, useAdminData } from "@/components/admin/admin-data"

type Subscriber = { id: number; email: string; subscribedAt: string }

export default function NewsletterPage() {
  const { data, setData, error, loading, reload } = useAdminData<{ data: Subscriber[] }>("/api/admin/newsletters")
  const [query, setQuery] = useState("")
  const [removing, setRemoving] = useState<Subscriber>()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState("")
  const [feedback, setFeedback] = useState("")
  const subscribers = data?.data ?? []
  const visible = subscribers.filter(({ email }) => email.toLowerCase().includes(query.trim().toLowerCase()))

  async function remove() {
    if (!removing) return
    setBusy(true)
    setFailure("")
    setFeedback("")
    try {
      await adminRequest(`/api/admin/newsletters?id=${removing.id}`, { method: "DELETE" })
      setData((current) => current && ({ ...current, data: current.data.filter(({ id }) => id !== removing.id) }))
      setRemoving(undefined)
      setFeedback("Subscriber removed.")
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Could not remove subscriber.")
    } finally {
      setBusy(false)
    }
  }

  return <AdminPage title="Newsletter" description="Find subscribers and export the mailing list."
    action={<button className="admin-button-secondary" disabled={!subscribers.length}
      onClick={() => downloadAdminCsv("newsletter-subscribers", ["Email", "Subscribed date"],
        subscribers.map(({ email, subscribedAt }) => [email, adminDate(subscribedAt)]))}>
      <Download className="h-4 w-4" aria-hidden="true" /> Export CSV
    </button>}>
    {feedback && <AdminNotice>{feedback}</AdminNotice>}
    <section className="admin-card overflow-hidden" aria-label="Newsletter subscribers">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 p-4 sm:p-5">
        <AdminSearch value={query} onChange={setQuery} label="Search subscribers" />
        {!loading && !error && <p className="text-sm text-stone-600">{visible.length} of {subscribers.length} subscribers</p>}
      </div>
      {loading ? <AdminLoading label="Loading subscribers…" /> : error ? <div className="p-5">
        <AdminNotice error>{error} <button className="font-semibold underline" onClick={reload}>Try again</button></AdminNotice>
      </div> : visible.length ? <div className="overflow-x-auto">
        <table className="admin-table">
          <thead><tr><th scope="col">Email</th><th scope="col" className="hidden sm:table-cell">Subscribed</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{visible.map((subscriber) => <tr key={subscriber.id}>
            <td className="max-w-xs break-words font-medium">{subscriber.email}<p className="mt-1 text-xs font-normal text-stone-600 sm:hidden">{adminDate(subscriber.subscribedAt)}</p></td>
            <td className="hidden whitespace-nowrap text-stone-600 sm:table-cell">{adminDate(subscriber.subscribedAt)}</td>
            <td className="text-right"><button className="text-sm font-semibold text-rose-800 hover:underline"
              aria-label={`Remove ${subscriber.email}`} onClick={() => { setFailure(""); setRemoving(subscriber) }}>Remove</button></td>
          </tr>)}</tbody>
        </table>
      </div> : <AdminEmpty title={query ? "No subscribers match your search" : "No subscribers yet"} />}
    </section>
    {removing && <AdminDialog title="Remove subscriber?" description={removing.email} onClose={() => setRemoving(undefined)} busy={busy}>
      <div className="space-y-4">
        {failure && <AdminNotice error>{failure}</AdminNotice>}
        <div className="flex flex-wrap justify-end gap-2">
          <button className="admin-button-secondary" disabled={busy} onClick={() => setRemoving(undefined)}>Cancel</button>
          <button className="admin-button" disabled={busy} onClick={remove}>{busy ? "Removing…" : "Remove subscriber"}</button>
        </div>
      </div>
    </AdminDialog>}
  </AdminPage>
}
