"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"
import { Plus } from "lucide-react"
import { AdminDialog, AdminEmpty, AdminLoading, AdminNotice, AdminPage, AdminSearch, AdminStatus } from "@/components/admin/admin-ui"
import type { ContentFields } from "@/lib/content-schema"

type ContentItem = Omit<ContentFields, "location" | "fee" | "deadline" | "author" | "image"> & {
  id: number
  location: string | null
  fee: string | null
  deadline: string | null
  author: string | null
  image: string | null
}

const empty: ContentFields = {
  kind: "news", status: "draft", slug: "", title: "", summary: "", body: "", date: "",
  category: "", location: "", fee: "", deadline: "", author: "", image: "",
}

function slugFromTitle(title: string) {
  return title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 120).replace(/-$/, "")
}

export default function ContentAdmin() {
  const [query, setQuery] = useState("")
  const titleField = useRef<HTMLInputElement>(null)
  const [items, setItems] = useState<ContentItem[]>([])
  const [draft, setDraft] = useState(empty)
  const [selectedId, setSelectedId] = useState<number>()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")
  const [saved, setSaved] = useState(empty)
  const [deleting, setDeleting] = useState(false)
  const dirty = (Object.keys(empty) as (keyof ContentFields)[]).some((field) => draft[field] !== saved[field])

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = "" }
    // Sidebar links change pages without unloading, so ask on those clicks too.
    const guard = (event: MouseEvent) => {
      const link = (event.target as Element).closest("a[href]")
      if (link && !window.confirm("Discard your unsaved changes?")) {
        event.preventDefault()
        event.stopPropagation()
      }
    }
    window.addEventListener("beforeunload", warn)
    document.addEventListener("click", guard, true)
    return () => {
      window.removeEventListener("beforeunload", warn)
      document.removeEventListener("click", guard, true)
    }
  }, [dirty])

  useEffect(() => {
    const controller = new AbortController()
    fetch("/api/admin/content", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load content")
        setItems((await response.json()).items)
      })
      .catch((err: Error) => { if (err.name !== "AbortError") setError(err.message) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [])

  function select(item?: ContentItem) {
    setSelectedId(item?.id)
    const fields = item ? {
      ...item,
      location: item.location ?? "",
      fee: item.fee ?? "",
      deadline: item.deadline ?? "",
      author: item.author ?? "",
      image: item.image ?? "",
    } : empty
    setDraft(fields)
    setSaved(fields)
    setMessage("")
    setError("")
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setMessage("")
    setError("")
    try {
      const response = await fetch(selectedId ? `/api/admin/content?id=${selectedId}` : "/api/admin/content", {
        method: selectedId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.message || "Could not save content")
      const item: ContentItem = result.item
      setItems((current) => [item, ...current.filter(({ id }) => id !== item.id)])
      select(item)
      setMessage(item.status === "published" ? "Published." : "Draft saved.")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save content")
    } finally {
      setSaving(false)
    }
  }

  const fields: { field: keyof ContentFields; label: string; required?: boolean; type?: string }[] = [
    { field: "title", label: "Title", required: true },
    { field: "slug", label: "URL slug", required: true },
    { field: "date", label: "Date", required: true, type: "date" },
    { field: "category", label: "Category", required: true },
    ...(draft.kind === "event" ? [
      { field: "location" as const, label: "Location", required: true },
      { field: "fee" as const, label: "Fee" },
      { field: "deadline" as const, label: "Registration deadline" },
    ] : [
      { field: "author" as const, label: "Author" },
      { field: "image" as const, label: "Image path or URL" },
    ]),
  ]

  async function remove() {
    if (!selectedId) return
    setSaving(true)
    setMessage("")
    setError("")
    try {
      const response = await fetch(`/api/admin/content?id=${selectedId}`, { method: "DELETE" })
      if (!response.ok) throw new Error((await response.json().catch(() => null))?.message || "Could not delete content")
      setItems((current) => current.filter(({ id }) => id !== selectedId))
      select()
      setMessage("Entry deleted.")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete content")
    } finally {
      setDeleting(false)
      setSaving(false)
    }
  }

  function openEditor(item?: ContentItem) {
    if (dirty && !window.confirm("Discard your unsaved changes?")) return
    select(item)
    titleField.current?.focus()
  }

  const needle = query.trim().toLowerCase()
  const visible = items.filter(({ title, kind }) => `${title} ${kind}`.toLowerCase().includes(needle))
  return <AdminPage title="Events and news" description="Prepare drafts and publish updates to the public website."
    action={<button className="admin-button" onClick={() => openEditor()} disabled={saving || loading}>
      <Plus className="h-4 w-4" aria-hidden="true" /> New entry
    </button>}>
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(16rem,1fr)_minmax(0,2fr)]">
      <aside aria-label="Content entries" className="admin-card overflow-hidden">
        <div className="border-b border-stone-200 p-4">
          <AdminSearch value={query} onChange={setQuery} label="Search entries" />
        </div>
        {loading ? <AdminLoading label="Loading entries…" /> : visible.length
          ? <ul className="max-h-[min(34rem,60dvh)] divide-y divide-stone-100 overflow-y-auto">
            {visible.map((item) => <li key={item.id}>
              <button type="button" disabled={saving} aria-pressed={selectedId === item.id} onClick={() => openEditor(item)}
                className="flex w-full items-center justify-between gap-3 p-4 text-left hover:bg-stone-50 aria-pressed:bg-[#f8edf1]">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{item.title}</span>
                  <span className="mt-1 block text-xs capitalize text-stone-600">{item.kind}</span>
                </span>
                <AdminStatus value={item.status} />
              </button>
            </li>)}
          </ul>
          : <AdminEmpty title={query ? "No entries match your search" : "No entries yet"} />}
      </aside>
      <form onSubmit={save} className="admin-card p-4 sm:p-6">
        <div className="mb-5 border-b border-stone-200 pb-4">
          <h2 className="text-lg font-semibold">{selectedId ? "Edit entry" : "New entry"}</h2>
        </div>
        <fieldset disabled={saving || loading} className="grid min-w-0 gap-4 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm font-medium">Content type
            <select className="admin-field" value={draft.kind}
              onChange={(event) => setDraft({ ...draft, kind: event.target.value === "event" ? "event" : "news" })}>
              <option value="news">News</option><option value="event">Event</option>
            </select>
          </label>
          <label className="grid gap-1.5 text-sm font-medium">Visibility
            <select className="admin-field" value={draft.status}
              onChange={(event) => setDraft({ ...draft, status: event.target.value === "published" ? "published" : "draft" })}>
              <option value="draft">Draft</option><option value="published">Published</option>
            </select>
          </label>
          {fields.map(({ field, label, required, type }) => (
            <label className="grid min-w-0 gap-1.5 text-sm font-medium" key={field}>{label}
              <input ref={field === "title" ? titleField : undefined} className="admin-field w-full" required={required}
                type={type || "text"} value={draft[field]}
                onChange={(event) => {
                  const value = event.target.value
                  setDraft((previous) => ({
                    ...previous,
                    [field]: value,
                    ...(field === "title" && !selectedId && (!previous.slug || previous.slug === slugFromTitle(previous.title))
                      ? { slug: slugFromTitle(value) } : {}),
                  }))
                }} />
            </label>
          ))}
          <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">Summary
            <textarea className="admin-field" rows={3} required value={draft.summary} onChange={(event) => setDraft({ ...draft, summary: event.target.value })} />
          </label>
          {draft.kind === "news" && <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">Article text
            <textarea className="admin-field" rows={6} value={draft.body} onChange={(event) => setDraft({ ...draft, body: event.target.value })} />
          </label>}
          <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
            <button type="submit" className="admin-button">{saving ? "Saving…" : draft.status === "draft" ? "Save draft" : "Save and publish"}</button>
            {selectedId && <button type="button" className="min-h-10 px-2 text-sm font-semibold text-rose-800 hover:underline"
              onClick={() => setDeleting(true)}>Delete entry</button>}
          </div>
        </fieldset>
        {error && <div className="mt-4"><AdminNotice error>{error}</AdminNotice></div>}
        {message && <div className="mt-4"><AdminNotice>{message}</AdminNotice></div>}
      </form>
    </div>
    {deleting && <AdminDialog title="Delete this entry?" description={saved.title} busy={saving} onClose={() => setDeleting(false)}>
      <p className="mb-4 text-sm text-stone-700">It will be removed from the website. This cannot be undone.</p>
      <div className="flex flex-wrap justify-end gap-2">
        <button className="admin-button-secondary" disabled={saving} onClick={() => setDeleting(false)}>Cancel</button>
        <button className="admin-button" disabled={saving} onClick={remove}>{saving ? "Deleting…" : "Delete entry"}</button>
      </div>
    </AdminDialog>}
  </AdminPage>
}
