"use client"

import { useState, type FormEvent } from "react"
import Image from "next/image"
import Link from "next/link"
import { ArrowLeft, ArrowRight, Eye, EyeOff, LoaderCircle } from "lucide-react"
import { AdminNotice } from "@/components/admin/admin-ui"

export default function AdminLoginPage() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [visible, setVisible] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (loading) return
    setLoading(true)
    setError("")
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, requireAdmin: true }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) throw new Error(data?.error || "Could not sign in. Please try again.")
      window.location.assign("/admin/dashboard")
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not sign in. Please try again.")
      setLoading(false)
    }
  }

  return <main id="main-content" tabIndex={-1} className="admin-surface grid min-h-dvh lg:grid-cols-[minmax(20rem,0.85fr)_minmax(0,1.15fr)]">
    <aside className="relative flex flex-col justify-between overflow-hidden bg-[#351b2a] p-6 text-white sm:p-10 lg:p-14">
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-20 -right-32 h-96 w-96 rounded-full border border-white/15 after:absolute after:inset-10 after:rounded-full after:border after:border-white/15" />
      <div className="relative flex items-center gap-3">
        <span className="grid h-12 w-12 place-items-center rounded-xl bg-white"><Image src="/aicuf-centennial-logo.png" width={36} height={36} alt="" /></span>
        <span className="text-lg font-semibold">APTSAICUF <span className="block text-xs font-normal text-[#e0cbd3]">Administration</span></span>
      </div>
      <h2 className="relative mt-8 max-w-[24rem] text-3xl font-semibold leading-tight tracking-tight sm:text-4xl lg:mt-0">Federation workspace</h2>
      <Link href="/" className="relative mt-6 flex w-fit items-center gap-2 text-sm text-[#eadce2] hover:underline lg:mt-0"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to public site</Link>
    </aside>
    <div className="grid place-items-center px-4 py-8 sm:px-7">
      <section className="admin-card w-full max-w-md p-5 sm:p-8">
        <h1 className="text-2xl font-semibold text-[#321e28] sm:text-[1.8rem]">Admin sign in</h1>
        <p className="mt-2 text-sm text-stone-600">Use your administrator account to continue.</p>
        <form className="mt-6 space-y-4" onSubmit={signIn}>
          <label className="grid gap-1.5 text-sm font-medium">Email
            <input className="admin-field" type="email" autoComplete="username" value={email} required disabled={loading}
              onChange={(event) => setEmail(event.target.value)} />
          </label>
          <div className="grid gap-1.5">
            <label htmlFor="admin-password" className="text-sm font-medium">Password</label>
            <div className="relative">
              <input id="admin-password" type={visible ? "text" : "password"} className="admin-field w-full pr-12" autoComplete="current-password"
                value={password} required disabled={loading} onChange={(event) => setPassword(event.target.value)} />
              <button type="button" className="absolute inset-y-0 right-1 grid w-10 place-items-center rounded-md text-stone-600 hover:text-[#782642]"
                aria-label={visible ? "Hide password" : "Show password"} onClick={() => setVisible(!visible)}>
                {visible ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
            </div>
          </div>
          {error && <AdminNotice error>{error}</AdminNotice>}
          <button type="submit" disabled={loading} className="admin-button w-full">
            {loading ? <><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> Signing in…</> :
              <>Sign in <ArrowRight className="h-4 w-4" aria-hidden="true" /></>}
          </button>
        </form>
        <p className="mt-5 text-xs leading-5 text-stone-600">Forgot your password? Contact your site administrator.</p>
      </section>
    </div>
  </main>
}
