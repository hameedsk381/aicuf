"use client"

import { useEffect, useState, type ReactNode } from "react"
import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  ArrowUpRight, FileCheck2, LayoutDashboard, LogOut, Mail, Menu, Newspaper, UserRoundPlus,
  UsersRound, Vote, X, Inbox, History,
} from "lucide-react"

const groups = [
  { label: "Workspace", links: [
    { title: "Overview", href: "/admin/dashboard", icon: LayoutDashboard },
    { title: "Registrations", href: "/admin/registrations", icon: UserRoundPlus },
    { title: "Messages", href: "/admin/contacts", icon: Inbox },
    { title: "Activity log", href: "/admin/activity", icon: History },
  ] },
  { label: "Election", links: [
    { title: "Elections & results", href: "/admin/election/results", icon: Vote },
    { title: "Nominations", href: "/admin/nominations", icon: FileCheck2 },
    { title: "Voter roll", href: "/admin/voters", icon: UsersRound },
  ] },
  { label: "Publishing", links: [
    { title: "Events & news", href: "/admin/content", icon: Newspaper },
    { title: "Newsletter", href: "/admin/newsletter", icon: Mail },
  ] },
]

function Brand() {
  return <Link href="/admin/dashboard" className="flex items-center gap-3 px-1 py-1 text-white">
    <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl bg-white">
      <Image src="/aicuf-centennial-logo.png" width={31} height={31} alt="" className="object-contain" />
    </span>
    <span className="text-base font-semibold tracking-tight">APTSAICUF<span className="block text-xs font-normal text-[#e0cbd3]">Administration</span></span>
  </Link>
}

function Navigation({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  return <nav aria-label="Admin navigation" className="space-y-5">
    {groups.map(({ label, links }) => <div key={label}>
      <p className="mb-1.5 pl-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#dfb9c8]">{label}</p>
      <ul className="space-y-1">
        {links.map(({ href, title, icon: Icon }) => <li key={href}>
          <Link href={href} onClick={onNavigate} aria-current={pathname === href ? "page" : undefined}
            className="flex min-h-10 items-center gap-3 rounded-[10px] px-3 py-2 text-sm font-medium text-[#eadce2] hover:bg-white/10 hover:text-white aria-[current=page]:bg-[#74334b] aria-[current=page]:text-white">
            <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" /> {title}
          </Link>
        </li>)}
      </ul>
    </div>)}
  </nav>
}

export default function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const [menuOpen, setMenuOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [error, setError] = useState("")
  const page = groups.flatMap(({ links }) => links).find(({ href }) => href === pathname)
  useEffect(() => {
    if (!menuOpen) return
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false)
        document.getElementById("admin-menu-toggle")?.focus()
      }
    }
    document.addEventListener("keydown", onEscape)
    return () => document.removeEventListener("keydown", onEscape)
  }, [menuOpen])

  async function signOut() {
    setSigningOut(true)
    setError("")
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" })
      if (!response.ok) throw new Error()
      window.location.assign("/admin/login")
    } catch {
      setSigningOut(false)
      setError("Could not sign out. Please try again.")
    }
  }

  if (pathname === "/admin/login") return children

  return (
    <div className="admin-surface lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] print:block print:bg-white">
      <aside className="sticky top-0 hidden h-dvh flex-col overflow-y-auto bg-[#351b2a] px-4 py-5 lg:flex print:hidden">
        <Brand />
        <div className="mt-8 grow"><Navigation pathname={pathname} /></div>
        <Link href="/" className="mt-6 flex items-center justify-between rounded-[10px] border border-white/15 px-3 py-2.5 text-sm text-[#eadce2] hover:bg-white/10">
          View public site <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-20 border-b border-stone-200 bg-white print:hidden">
          <div className="flex min-h-16 items-center justify-between gap-3 px-4 sm:px-7 xl:px-10">
            <div className="flex min-w-0 items-center gap-3">
              <button type="button" id="admin-menu-toggle" aria-label={menuOpen ? "Close navigation" : "Open navigation"}
                aria-expanded={menuOpen} aria-controls="mobile-admin-navigation" onClick={() => setMenuOpen(!menuOpen)}
                className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] border border-stone-200 hover:bg-stone-50 lg:hidden">
                {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
              <p className="truncate text-sm font-semibold text-stone-800">{page?.title ?? "Administration"}</p>
            </div>
            <button type="button" onClick={signOut} disabled={signingOut} className="admin-button-secondary shrink-0">
              <LogOut className="h-4 w-4" aria-hidden="true" /> {signingOut ? "Signing out…" : "Sign out"}
            </button>
          </div>
          <div hidden={!menuOpen} id="mobile-admin-navigation" className="max-h-[75dvh] overflow-y-auto bg-[#351b2a] px-4 py-5 lg:hidden">
            <Navigation pathname={pathname} onNavigate={() => setMenuOpen(false)} />
            <Link href="/" onClick={() => setMenuOpen(false)} className="mt-4 flex min-h-10 items-center gap-2 px-3 text-sm text-white">
              View public site <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </header>
        <main id="main-content" tabIndex={-1} className="mx-auto w-full min-w-0 max-w-[92rem] px-4 py-6 sm:px-7 sm:py-8 xl:px-10 print:max-w-none print:p-0">
          {error && <p role="alert" className="mb-5 rounded-[10px] border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
          {children}
        </main>
      </div>
    </div>
  )
}
