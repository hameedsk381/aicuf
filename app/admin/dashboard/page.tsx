"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ArrowRight, FileCheck2, Inbox, UserRoundPlus, UsersRound, Vote } from "lucide-react"
import { adminDate, adminRequest } from "@/components/admin/admin-data"
import { AdminEmpty, AdminLoading, AdminNotice, AdminPage, AdminStatus } from "@/components/admin/admin-ui"

type Collection<T> = { data: T[]; count: number }
type Registration = { id: number; name: string; applicationType: string; createdAt: string }
type Message = { id: number; name: string; subject: string; status: string }
type Election = { id: number; name: string; status: "draft" | "open" | "closed" }

const sources = [
  ["/api/admin/registrations", "registrations"],
  ["/api/admin/nominations", "nominations"],
  ["/api/admin/voters", "voters"],
  ["/api/admin/contacts", "messages"],
  ["/api/admin/election", "elections"],
] as const

export default function AdminDashboard() {
  const [revision, setRevision] = useState(0)
  const [loading, setLoading] = useState(true)
  const [errors, setErrors] = useState<string[]>([])
  const [registrations, setRegistrations] = useState<Collection<Registration>>()
  const [nominations, setNominations] = useState<Collection<{ status: string }>>()
  const [voters, setVoters] = useState<Collection<{ status: string; rollId: string | null }>>()
  const [messages, setMessages] = useState<Collection<Message>>()
  const [election, setElection] = useState<Election>()

  useEffect(() => {
    const controller = new AbortController()
    const get = <T,>(index: number) => adminRequest<T>(sources[index][0], { signal: controller.signal })
    Promise.allSettled([
      get<Collection<Registration>>(0),
      get<Collection<{ status: string }>>(1),
      get<Collection<{ status: string; rollId: string | null }>>(2),
      get<Collection<Message>>(3),
      get<{ elections: Election[] }>(4),
    ]).then(([registrations, nominations, voters, messages, elections]) => {
      if (controller.signal.aborted) return
      if (registrations.status === "fulfilled") setRegistrations(registrations.value)
      if (nominations.status === "fulfilled") setNominations(nominations.value)
      if (voters.status === "fulfilled") setVoters(voters.value)
      if (messages.status === "fulfilled") setMessages(messages.value)
      if (elections.status === "fulfilled") setElection(elections.value.elections[0])
      setErrors([registrations, nominations, voters, messages, elections]
        .flatMap((source, index) => source.status === "rejected" ? [sources[index][1]] : []))
      setLoading(false)
    })
    return () => controller.abort()
  }, [revision])

  const metrics = [
    { title: "Registrations", value: registrations?.count, note: "Membership and leadership", href: "/admin/registrations", icon: UserRoundPlus, color: "bg-[#f8edf1] text-[#782642]" },
    { title: "Nominations to review", value: nominations?.data.filter(({ status }) => status === "pending").length, note: "Current election", href: "/admin/nominations", icon: FileCheck2, color: "bg-amber-50 text-amber-800" },
    { title: "Voters to verify", value: voters?.data.filter(({ status, rollId }) => status === "pending" || (status === "approved" && !rollId)).length, note: "Electoral roll", href: "/admin/voters", icon: UsersRound, color: "bg-emerald-50 text-emerald-800" },
    { title: "Unread messages", value: messages?.data.filter(({ status }) => status !== "read").length, note: "Contact inbox", href: "/admin/contacts", icon: Inbox, color: "bg-sky-50 text-sky-800" },
  ]

  return <AdminPage title="Overview" description="Review incoming work and manage the current election.">
    <section className="relative overflow-hidden rounded-2xl bg-[#4a2234] px-5 py-6 text-white sm:px-8 sm:py-8">
      <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-32 h-96 w-96 rounded-full border border-white/15 after:absolute after:inset-9 after:rounded-full after:border after:border-white/15" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-40 right-36 h-80 w-80 rounded-full bg-[#6c3048]/60" />
      <div className="relative flex flex-wrap items-end justify-between gap-5">
        <div className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center gap-2 text-xs font-medium text-[#f0d7e1]">
            <Vote className="h-4 w-4" aria-hidden="true" /> Current election
            {election && <AdminStatus value={election.status} />}
          </div>
          <h2 className="break-words text-2xl font-semibold tracking-tight sm:text-3xl">{election?.name ?? (loading ? "Loading election…" : errors.includes("elections") ? "Election unavailable" : "No current election")}</h2>
          {election && <p className="mt-2 text-sm leading-6 text-[#edd9e2]">
            {election.status === "draft" ? "Review nominations and verify the voter roll before opening voting."
              : election.status === "open" ? "Voting is open. The candidate slate is frozen."
              : "Voting is closed. View the tally or prepare the next election."}
          </p>}
        </div>
        <Link href="/admin/election/results" className="inline-flex min-h-10 items-center gap-2 rounded-[10px] bg-white px-4 py-2 text-sm font-semibold text-[#4a2234] hover:bg-rose-50">
          {election?.status === "closed" ? "View results" : "Manage election"} <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </section>

    {errors.length > 0 && <AdminNotice error>
      <div>Could not load {errors.join(", ")}.{" "}
        <button className="font-semibold underline" onClick={() => { setLoading(true); setErrors([]); setRevision(revision + 1) }}>Try again</button>
      </div>
    </AdminNotice>}

    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4 xl:gap-4">
      {metrics.map(({ title, value, note, href, icon: Icon, color }) => <Link href={href} key={href}
        className="admin-card group flex min-h-[8.5rem] flex-col p-3.5 hover:border-[#c5a1af] sm:p-5">
        <div className="flex items-center justify-between">
          <span className={`grid h-9 w-9 place-items-center rounded-[10px] ${color}`}><Icon className="h-[18px] w-[18px]" aria-hidden="true" /></span>
          <ArrowRight className="h-4 w-4 text-stone-400 group-hover:text-[#782642]" aria-hidden="true" />
        </div>
        <p className="mt-3 text-[1.65rem] font-semibold leading-none tabular-nums">{value ?? "—"}</p>
        <p className="mt-2 text-sm font-semibold leading-tight">{title}</p>
        <p className="mt-1 text-xs text-stone-600">{note}</p>
      </Link>)}
    </div>

    <div className="grid gap-4 xl:grid-cols-2">
      <section className="admin-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 px-5 py-4">
          <h2 className="text-base font-semibold">Recent registrations</h2>
          <Link href="/admin/registrations" className="text-sm font-semibold text-[#782642] hover:underline">View all</Link>
        </div>
        {loading && !registrations ? <AdminLoading /> : !registrations?.data.length
          ? <AdminEmpty title={registrations ? "No registrations yet" : "Registrations unavailable"} />
          : <ul className="divide-y divide-stone-100">{registrations.data.slice(0, 4).map((record) =>
            <li key={record.id} className="flex items-center justify-between gap-4 px-5 py-3">
              <div className="min-w-0"><p className="truncate text-sm font-semibold">{record.name}</p>
                <p className="text-xs capitalize text-stone-600">{record.applicationType}</p></div>
              <time dateTime={record.createdAt} className="shrink-0 text-xs text-stone-600">{adminDate(record.createdAt)}</time>
            </li>)}</ul>}
      </section>
      <section className="admin-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 px-5 py-4">
          <h2 className="text-base font-semibold">Recent messages</h2>
          <Link href="/admin/contacts" className="text-sm font-semibold text-[#782642] hover:underline">Open inbox</Link>
        </div>
        {loading && !messages ? <AdminLoading /> : !messages?.data.length
          ? <AdminEmpty title={messages ? "No messages yet" : "Messages unavailable"} />
          : <ul className="divide-y divide-stone-100">{messages.data.slice(0, 4).map((message) =>
            <li key={message.id} className="flex items-center justify-between gap-4 px-5 py-3">
              <div className="min-w-0"><p className="truncate text-sm font-semibold">{message.subject}</p>
                <p className="truncate text-xs text-stone-600">{message.name}</p></div>
              <AdminStatus value={message.status === "read" ? "read" : "unread"} />
            </li>)}</ul>}
      </section>
    </div>
  </AdminPage>
}
