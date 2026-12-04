"use client"

import { useEffect, useState } from "react"

export async function adminRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init)
  const result = await response.json().catch(() => null)
  if (!response.ok) throw new Error(result?.message || result?.error || "Request failed. Please try again.")
  return result as T
}

export function useAdminData<T>(endpoint: string) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState("")
  const [revision, setRevision] = useState(0)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const controller = new AbortController()
    adminRequest<T>(endpoint, { signal: controller.signal })
      .then(setData)
      .catch((error: Error) => { if (!controller.signal.aborted) setError(error.message) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [endpoint, revision])

  function reload() {
    setError("")
    setLoading(true)
    setRevision((previous) => previous + 1)
  }

  return { data, setData, error, loading, reload }
}

export function adminDate(value: string, options?: Intl.DateTimeFormatOptions) {
  return new Date(value).toLocaleDateString("en-IN", {
    day: "numeric", month: "short", year: "numeric", ...options,
  })
}

export function downloadAdminCsv(name: string, headers: string[], rows: (string | number)[][]) {
  const csv = [headers, ...rows].map((row) => row.map((entry) => {
    const value = String(entry)
    const safe = /^[\t\r\n]|^\s*[=+@-]/.test(value) ? "'" + value : value
    return '"' + safe.replaceAll('"', '""') + '"'
  }).join(",")).join("\r\n")
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }))
  const link = document.createElement("a")
  link.href = url
  link.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
