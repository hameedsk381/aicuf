"use client"

import { useEffect, useId, useRef, type ReactNode } from "react"
import { AlertCircle, Inbox, LoaderCircle, Search, X } from "lucide-react"
import { cn } from "@/lib/utils"

export function AdminPage({ title, description, action, children }: {
  title: string; description?: string; action?: ReactNode; children: ReactNode
}) {
  return <section className="space-y-6">
    <div className="flex flex-wrap items-end justify-between gap-4 print:hidden">
      <div>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight text-[#321e28] sm:text-[2rem]">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-sm leading-6 text-stone-600">{description}</p>}
      </div>
      {action}
    </div>
    {children}
  </section>
}

export function AdminStatus({ value }: { value: string }) {
  const tone = ["approved", "open", "published", "read"].includes(value)
    ? "bg-emerald-50 text-emerald-800"
    : ["pending", "draft", "unread"].includes(value)
      ? "bg-amber-50 text-amber-900"
      : value === "rejected" ? "bg-rose-50 text-rose-800" : "bg-stone-100 text-stone-700"
  return <span className={cn("inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-semibold capitalize", tone)}>{value}</span>
}

export function AdminNotice({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return <div role={error ? "alert" : "status"} className={cn(
    "flex items-start gap-2 rounded-xl border px-4 py-3 text-sm",
    error ? "border-rose-200 bg-rose-50 text-rose-900" : "border-emerald-200 bg-emerald-50 text-emerald-900",
  )}>
    {error && <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}{children}
  </div>
}

export function AdminEmpty({ title, description }: { title: string; description?: string }) {
  return <div className="grid place-items-center px-5 py-12 text-center">
    <Inbox className="mb-3 h-6 w-6 text-stone-500" aria-hidden="true" />
    <p className="text-sm font-semibold text-stone-800">{title}</p>
    {description && <p className="mt-1 text-sm text-stone-600">{description}</p>}
  </div>
}

export function AdminLoading({ label = "Loading…" }: { label?: string }) {
  return <div className="flex items-center justify-center gap-2 px-4 py-12 text-sm text-stone-600" role="status">
    <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />{label}
  </div>
}

export function AdminSearch({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return <label className="relative block w-full min-w-0 sm:max-w-[21rem]">
    <span className="sr-only">{label}</span>
    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-500" aria-hidden="true" />
    <input type="search" value={value} onChange={(event) => onChange(event.target.value)} placeholder={label}
      className="admin-field w-full !pl-9" />
  </label>
}

export function AdminFilter({ value, onChange, label, options }: {
  value: string; onChange: (value: string) => void; label: string; options: [string, string][]
}) {
  return <label>
    <span className="sr-only">{label}</span>
    <select className="admin-field w-full sm:w-auto" value={value} onChange={(event) => onChange(event.target.value)}>
      {options.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
    </select>
  </label>
}

export function AdminDialog({ title, description, children, onClose, busy = false }: {
  title: string; description?: string; children: ReactNode; onClose: () => void; busy?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descriptionId = useId()
  useEffect(() => {
    const dialog = ref.current
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    dialog?.showModal()
    return () => {
      dialog?.close()
      const focusTarget = opener?.isConnected ? opener : document.getElementById("main-content")
      focusTarget?.focus({ preventScroll: true })
    }
  }, [])
  return <dialog ref={ref} aria-labelledby={titleId} aria-describedby={description ? descriptionId : undefined}
    onCancel={(event) => { event.preventDefault(); if (!busy) onClose() }}
    className="admin-dialog admin-card m-auto max-h-[85dvh] w-[calc(100%_-_2rem)] max-w-xl overflow-y-auto p-0 text-stone-900">
    <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-stone-200 bg-white px-5 py-4 sm:px-6">
      <div className="min-w-0">
        <h2 id={titleId} className="break-words text-lg font-semibold">{title}</h2>
        {description && <p id={descriptionId} className="mt-1 break-words text-sm text-stone-600">{description}</p>}
      </div>
      <button autoFocus type="button" aria-label="Close dialog" disabled={busy} onClick={onClose}
        className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] text-stone-600 hover:bg-stone-100 disabled:opacity-40">
        <X className="h-5 w-5" aria-hidden="true" />
      </button>
    </div>
    <div className="px-5 py-5 sm:px-6">{children}</div>
  </dialog>
}
