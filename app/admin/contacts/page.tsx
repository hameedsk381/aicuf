"use client"

import { useState, type FormEvent } from "react"
import { Download, Mail } from "lucide-react"
import { AdminDialog, AdminEmpty, AdminFilter, AdminLoading, AdminNotice, AdminPage, AdminSearch, AdminStatus } from "@/components/admin/admin-ui"
import { adminDate, adminRequest, downloadAdminCsv, useAdminData } from "@/components/admin/admin-data"

type Contact = { id: number; name: string; email: string; subject: string; message: string; status: string; createdAt: string }
const messageStatus = (status: string) => status === "read" ? "read" : "unread"
const filters: [string, string][] = [["all", "All messages"], ["unread", "Unread"], ["read", "Read"]]

export default function ContactsPage() {
  const { data, setData, error, loading, reload } = useAdminData<{ data: Contact[] }>("/api/admin/contacts")
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState("all")
  const [selectedId, setSelectedId] = useState<number>()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState("")
  const [failure, setFailure] = useState("")
  const [draft, setDraft] = useState<{ to: string; subject: string; text: string }>()
  const contacts = data?.data ?? []
  const selected = contacts.find(({ id }) => id === selectedId)
  const needle = query.trim().toLowerCase()
  const visible = contacts.filter((message) => (filter === "all" || messageStatus(message.status) === filter) &&
    [message.name, message.email, message.subject, message.message].some((value) => value.toLowerCase().includes(needle)))

  async function update(contact: Contact, action: "read" | "unread" | "delete") {
    setBusy(true)
    setFailure("")
    setFeedback("")
    try {
      if (action === "delete") {
        await adminRequest(`/api/admin/contacts?id=${contact.id}`, { method: "DELETE" })
        setData((current) => current && ({ ...current, data: current.data.filter(({ id }) => id !== contact.id) }))
        setSelectedId(undefined)
        setFeedback("Message deleted.")
      } else {
        await adminRequest("/api/admin/contacts", {
          method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: contact.id, status: action }),
        })
        setData((current) => current && ({ ...current, data: current.data.map((item) =>
          item.id === contact.id ? { ...item, status: action } : item) }))
        setFeedback(`Message marked as ${action}.`)
      }
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Could not update message.")
    } finally {
      setBusy(false)
    }
  }

  function dismiss() {
    setSelectedId(undefined)
    setConfirmDelete(false)
    setFailure("")
  }

  function compose(contact?: Contact) {
    setFailure("")
    setFeedback("")
    setDraft({ to: contact?.email ?? "", subject: contact ? `Re: ${contact.subject}`.slice(0, 255) : "", text: "" })
  }

  function closeDraft() {
    setDraft(undefined)
    setFailure("")
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft || busy) return
    setBusy(true)
    setFailure("")
    try {
      await adminRequest("/api/admin/contacts", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draft),
      })
      closeDraft()
      setFeedback("Email accepted by the SMTP relay.")
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Could not send email.")
    } finally {
      setBusy(false)
    }
  }

  return <AdminPage title="Messages" description="Read and reply to messages from the public contact form."
    action={<div className="flex flex-wrap gap-2"><button className="admin-button" onClick={() => compose()}>
      <Mail className="h-4 w-4" aria-hidden="true" /> Compose email
    </button><button className="admin-button-secondary" disabled={!contacts.length}
      onClick={() => downloadAdminCsv("contacts", ["Name", "Email", "Subject", "Message", "Status", "Date"],
        contacts.map(({ name, email, subject, message, status, createdAt }) =>
          [name, email, subject, message, status, adminDate(createdAt)]))}>
      <Download className="h-4 w-4" aria-hidden="true" /> Export CSV
    </button></div>}>
    {feedback && !selected && <AdminNotice>{feedback}</AdminNotice>}
    <section className="admin-card overflow-hidden" aria-label="Contact inbox">
      <div className="flex flex-wrap items-center gap-3 border-b border-stone-200 p-4 sm:p-5">
        <AdminSearch value={query} onChange={setQuery} label="Search messages" />
        <AdminFilter value={filter} onChange={setFilter} label="Message status" options={filters} />
        {!loading && !error && <p className="ml-auto text-sm text-stone-600">{visible.length} of {contacts.length} messages</p>}
      </div>
      {loading ? <AdminLoading label="Loading messages…" /> : error ? <div className="p-5">
        <AdminNotice error>{error} <button className="font-semibold underline" onClick={reload}>Try again</button></AdminNotice>
      </div> : visible.length ? <ul className="divide-y divide-stone-100">
        {visible.map((message) => <li key={message.id}>
          <button type="button" className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left hover:bg-stone-50 sm:px-6"
            onClick={() => { dismiss(); setFeedback(""); setSelectedId(message.id) }}>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">{message.subject}</span>
              <span className="mt-1 block truncate text-xs text-stone-600">{message.name} · {adminDate(message.createdAt)}</span>
            </span>
            <AdminStatus value={messageStatus(message.status)} />
          </button>
        </li>)}
      </ul> : <AdminEmpty title={contacts.length ? "No messages match these filters" : "No messages yet"} />}
    </section>
    {selected && !draft && <AdminDialog title={confirmDelete ? "Delete this message?" : selected.subject}
      description={`${selected.name} · ${adminDate(selected.createdAt)}`} onClose={dismiss} busy={busy}>
      <div className="space-y-4">
        {failure && <AdminNotice error>{failure}</AdminNotice>}
        {feedback && <AdminNotice>{feedback}</AdminNotice>}
        {confirmDelete ? <div className="flex flex-wrap justify-end gap-2">
          <button className="admin-button-secondary" disabled={busy} onClick={() => setConfirmDelete(false)}>Cancel</button>
          <button className="admin-button" disabled={busy} onClick={() => update(selected, "delete")}>{busy ? "Deleting…" : "Delete message"}</button>
        </div> : <>
          <p className="whitespace-pre-wrap break-words text-sm leading-6 text-stone-800">{selected.message}</p>
          <div className="flex flex-wrap items-center gap-2 border-t border-stone-200 pt-4">
            <button className="admin-button" onClick={() => compose(selected)}>Reply by email</button>
            <button className="admin-button-secondary" disabled={busy} onClick={() => update(selected, selected.status === "read" ? "unread" : "read")}>
              Mark as {selected.status === "read" ? "unread" : "read"}
            </button>
            <button className="ml-auto min-h-10 px-2 text-sm font-semibold text-rose-800 hover:underline" disabled={busy}
              onClick={() => { setFailure(""); setFeedback(""); setConfirmDelete(true) }}>Delete</button>
          </div>
        </>}
      </div>
    </AdminDialog>}
    {draft && <AdminDialog title={selected ? "Reply by email" : "Compose email"} onClose={closeDraft} busy={busy}>
      <form className="space-y-4" onSubmit={send}>
        {failure && <AdminNotice error>{failure}</AdminNotice>}
        <fieldset disabled={busy} className="space-y-4">
          <label className="grid gap-1.5 text-sm font-medium">To
            <input className="admin-field" type="email" required maxLength={254} value={draft.to} onChange={(event) => setDraft({ ...draft, to: event.target.value })} />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">Subject
            <input className="admin-field" required maxLength={255} value={draft.subject} onChange={(event) => setDraft({ ...draft, subject: event.target.value })} />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">Message
            <textarea className="admin-field resize-y" required rows={8} maxLength={10000} value={draft.text} onChange={(event) => setDraft({ ...draft, text: event.target.value })} />
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" className="admin-button-secondary" onClick={closeDraft}>Cancel</button>
            <button type="submit" className="admin-button">{busy ? "Sending…" : "Send email"}</button>
          </div>
        </fieldset>
      </form>
    </AdminDialog>}
  </AdminPage>
}
