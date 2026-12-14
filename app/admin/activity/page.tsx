"use client"

import { useState } from "react"
import { AdminEmpty, AdminLoading, AdminNotice, AdminPage, AdminSearch } from "@/components/admin/admin-ui"
import { useAdminData } from "@/components/admin/admin-data"

type Entry = { id: number; adminEmail: string; action: string; target: string; createdAt: string }

const time = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "medium", timeZone: "Asia/Kolkata" })

export default function ActivityPage() {
  const { data, error, loading, reload } = useAdminData<{ data: Entry[] }>("/api/admin/audit")
  const [query, setQuery] = useState("")
  const entries = data?.data ?? []
  const needle = query.trim().toLowerCase()
  const visible = entries.filter(({ adminEmail, action, target }) =>
    [adminEmail, action, target].some((value) => value.toLowerCase().includes(needle)))

  return <AdminPage title="Activity log" description="The latest 500 changes made in the admin panel. Times are IST.">
    <section className="admin-card overflow-hidden" aria-label="Admin activity">
      <div className="border-b border-stone-200 p-4 sm:p-5">
        <AdminSearch value={query} onChange={setQuery} label="Search activity" />
      </div>
      {loading ? <AdminLoading label="Loading activity…" /> : error ? <div className="p-5">
        <AdminNotice error>{error} <button className="font-semibold underline" onClick={reload}>Try again</button></AdminNotice>
      </div> : visible.length ? <ul className="divide-y divide-stone-100">
        {visible.map((entry) => <li key={entry.id} className="space-y-1 px-4 py-3 text-sm sm:px-6">
          <p className="break-words"><span className="font-semibold">{entry.action}</span> · {entry.target}</p>
          <p className="break-words text-xs text-stone-600">{entry.adminEmail} · {time.format(new Date(entry.createdAt))}</p>
        </li>)}
      </ul> : <AdminEmpty title={entries.length ? "No activity matches your search" : "No activity yet"} />}
    </section>
  </AdminPage>
}
