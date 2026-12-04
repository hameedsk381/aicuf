"use client"

import { useEffect, useState, type FormEvent } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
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

export default function ContentAdmin() {
  const [items, setItems] = useState<ContentItem[]>([])
  const [draft, setDraft] = useState(empty)
  const [selectedId, setSelectedId] = useState<number>()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")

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
    setDraft(item ? {
      ...item,
      location: item.location ?? "",
      fee: item.fee ?? "",
      deadline: item.deadline ?? "",
      author: item.author ?? "",
      image: item.image ?? "",
    } : empty)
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
    { field: "slug", label: "URL slug (lowercase words separated by hyphens)", required: true },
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

  return (
    <main className="container max-w-6xl py-8">
      <Link href="/admin/dashboard" className="underline">Admin dashboard</Link>
      <h1 className="my-5 text-3xl font-semibold text-maroon">Events and news</h1>
      <div className="grid gap-8 md:grid-cols-[1fr_2fr]">
        <aside aria-label="Content entries">
          <Button onClick={() => select()} disabled={saving}>New entry</Button>
          {loading && <p className="mt-3" role="status">Loading entries</p>}
          <ul className="mt-4 space-y-2">
            {items.map((item) => (
              <li key={item.id}>
                <button type="button" disabled={saving} aria-pressed={selectedId === item.id}
                  onClick={() => select(item)}
                  className="w-full rounded border p-3 text-left aria-pressed:border-primary aria-pressed:bg-muted">
                  <span className="block font-medium">{item.title}</span>
                  <span className="text-sm text-muted-foreground">{item.kind} · {item.status}</span>
                </button>
              </li>
            ))}
          </ul>
        </aside>
        <form onSubmit={save} className="rounded border p-5">
          <fieldset disabled={saving || loading} className="grid gap-4">
            <label className="grid gap-1">Content type
              <select className="rounded border p-2" value={draft.kind}
                onChange={(event) => setDraft({ ...draft, kind: event.target.value === "event" ? "event" : "news" })}>
                <option value="news">News</option><option value="event">Event</option>
              </select>
            </label>
            {fields.map(({ field, label, required, type }) => (
              <label className="grid gap-1" key={field}>{label}
                <Input required={required} type={type || "text"} value={draft[field]}
                  onChange={(event) => setDraft({ ...draft, [field]: event.target.value })} />
              </label>
            ))}
            <label className="grid gap-1">Summary
              <Textarea required value={draft.summary} onChange={(event) => setDraft({ ...draft, summary: event.target.value })} />
            </label>
            {draft.kind === "news" && <label className="grid gap-1">Article text
              <Textarea rows={6} value={draft.body} onChange={(event) => setDraft({ ...draft, body: event.target.value })} />
            </label>}
            <label className="grid gap-1">Visibility
              <select className="rounded border p-2" value={draft.status}
                onChange={(event) => setDraft({ ...draft, status: event.target.value === "published" ? "published" : "draft" })}>
                <option value="draft">Draft</option><option value="published">Published</option>
              </select>
            </label>
            <Button type="submit">{saving ? "Saving..." : "Save entry"}</Button>
          </fieldset>
          {error && <p role="alert" className="mt-3 text-red-700">{error}</p>}
          {message && <p role="status" className="mt-3">{message}</p>}
        </form>
      </div>
    </main>
  )
}
