"use client"

import { useEffect, useState } from "react"
import type { voters as voterTable } from "@/lib/db/schema"

type Voter = typeof voterTable.$inferSelect

export default function AdminVotersPage() {
  const [voters, setVoters] = useState<Voter[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [invite, setInvite] = useState("")
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    setIsLoading(true)
    try {
      const res = await fetch("/api/admin/voters")
      const result = await res.json()
      if (!res.ok) throw new Error(result.message || "Failed to fetch voters")
      setVoters(result.data)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load voters")
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => { load() }, [])


  const updateVoter = async (id: number, updates: Partial<Voter>) => {
    setError(null)
    try {
      const res = await fetch("/api/admin/voters", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...updates }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message || "Failed to update voter")
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to update voter")
    }
  }

  const createInvite = async (id: number, recover = false) => {
    if (recover && !window.confirm("Revoke all existing passkeys and voting sessions for this voter?")) return
    setError(null)
    setInvite("")
    try {
      const response = await fetch("/api/admin/voters/enrollment", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, recover }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.message)
      setInvite(new URL(`/voter/setup#${result.token}`, window.location.origin).href)
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not create setup link")
    }
  }

  const deleteVoter = async (id: number) => {
    setError(null)
    try {
      const res = await fetch(`/api/admin/voters?id=${id}`, { method: "DELETE" })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message || "Failed to delete voter")
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to delete voter")
    }
  }

  return (
    <div className="p-6">
      <h1 className="text-2xl font-light text-maroon mb-4">Registered Voters</h1>
      {error && <div className="p-3 bg-red-50 border border-red-200 text-red-800 text-sm mb-4">{error}</div>}


      {invite && <label className="my-4 block max-w-lg text-sm">
        Share this one-time link with the voter. It expires in 24 hours.
        <input readOnly value={invite} onFocus={(event) => event.target.select()} className="mt-1 w-full rounded border p-2" />
      </label>}
      {isLoading ? (
        <div>Loading...</div>
      ) : (
        <div className="overflow-x-auto border border-gray-200">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="bg-gray-50">
                <th className="px-4 py-2 text-left">Voter ID</th>
                <th className="px-4 py-2 text-left">Name</th>
                <th className="px-4 py-2 text-left">Designation</th>
                <th className="px-4 py-2 text-left">Unit</th>
                <th className="px-4 py-2 text-left">Mobile</th>
                <th className="px-4 py-2 text-left">Verified roll ID</th>
                <th className="px-4 py-2 text-left">Status</th>
                <th className="px-4 py-2 text-left">Actions</th>
              </tr>
            </thead>
            <tbody>
              {voters.length === 0 ? (
                <tr>
                  <td className="px-4 py-3" colSpan={8}>No voters found</td>
                </tr>
              ) : (
                voters.map((v) => (
                  <tr key={v.id} className="border-t">
                    <td className="px-4 py-3 font-medium">{v.voterId}</td>
                    <td className="px-4 py-3">
                      <input className="border px-2 py-1" defaultValue={v.name} onBlur={(e) => updateVoter(v.id, { name: e.target.value })} />
                    </td>
                    <td className="px-4 py-3">
                      <input className="border px-2 py-1" defaultValue={v.designation} onBlur={(e) => updateVoter(v.id, { designation: e.target.value })} />
                    </td>
                    <td className="px-4 py-3">
                      <input className="border px-2 py-1" defaultValue={v.unitName} onBlur={(e) => updateVoter(v.id, { unitName: e.target.value })} />
                    </td>
                    <td className="px-4 py-3">
                      <input className="border px-2 py-1" defaultValue={v.mobileNo} onBlur={(e) => updateVoter(v.id, { mobileNo: e.target.value })} />
                    </td>
                    <td className="px-4 py-3">
                      <input aria-label={`Verified roll ID for ${v.name}`} className="border px-2 py-1"
                        defaultValue={v.rollId ?? ""} placeholder="Verified roll ID"
                        onBlur={(event) => {
                          const rollId = event.target.value.trim().toUpperCase()
                          if (rollId && rollId !== v.rollId) updateVoter(v.id, { rollId })
                        }} />
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-1 text-xs rounded ${v.status === 'approved' ? 'bg-green-100 text-green-700' : v.status === 'rejected' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700'}`}>{v.status}</span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-2">
                        <button disabled={!v.rollId} onClick={() => updateVoter(v.id, { status: 'approved' })} className="px-3 py-1 bg-green-600 text-white">Approve</button>
                        <button onClick={() => updateVoter(v.id, { status: 'pending' })} className="px-3 py-1 bg-gray-600 text-white">Pending</button>
                        <button onClick={() => updateVoter(v.id, { status: 'rejected' })} className="px-3 py-1 bg-orange-600 text-white">Reject</button>
                        {v.status !== "rejected" && <button onClick={() => createInvite(v.id)} className="px-3 py-1 bg-blue-700 text-white">Setup link</button>}
                        {v.status !== "rejected" && <button onClick={() => createInvite(v.id, true)} className="px-3 py-1 bg-orange-700 text-white">Reset passkeys</button>}
                        <button onClick={() => deleteVoter(v.id)} className="px-3 py-1 bg-red-600 text-white">Delete</button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
