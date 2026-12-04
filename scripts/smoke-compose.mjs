import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { SignJWT } from "jose/jwt/sign"

const base = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"
const secret = new TextEncoder().encode(process.env.JWT_SECRET)
const fixtures = ["--env-file", process.env.SMOKE_ENV_FILE || ".env.ci.local", "exec", "-T", "postgres"]

function query(sql) {
  return execFileSync("docker", ["compose", ...fixtures, "psql", "-v", "ON_ERROR_STOP=1",
    "-U", "aicuf", "-d", "aicuf", "-qtA", "-c", sql], { encoding: "utf8" }).trim()
}

async function request(path, { cookie, body, method, status = 200 } = {}) {
  const headers = new Headers()
  if (cookie) headers.set("Cookie", cookie)
  if (body && !(body instanceof FormData)) headers.set("Content-Type", "application/json")
  const response = await fetch(new URL(path, base), {
    method: method || (body ? "POST" : "GET"),
    headers,
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  })
  assert.equal(response.status, status, `${path} returned ${response.status}: ${response.statusText}`)
  return response
}

async function fixtureToken(claims, cookie) {
  const token = await new SignJWT(claims).setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("5m").sign(secret)
  return `${cookie}=${token}`
}

await request("/api/health")
await request("/api/admin/registrations", { status: 401 })
await request("/api/admin/voters?id=1", { method: "DELETE", status: 401 })
const member = await fixtureToken({ id: 999, email: "member@example.test", role: "member" }, "token")
await request("/api/admin/election/results", { cookie: member, status: 403 })
await request("/api/files/noc/unknown.pdf", { cookie: member, status: 403 })
await request("/api/auth/passkey/register", { body: { step: "options", email: "admin@example.test" }, status: 403 })
await request("/api/payment/verify", { method: "POST", status: 503 })

const login = await request("/api/auth/login", {
  body: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD, requireAdmin: true },
})
const admin = login.headers.getSetCookie()[0].split(";")[0]
const registrations = await (await request("/api/admin/registrations", { cookie: admin })).json()
assert.ok(registrations.data.length)
assert.ok(registrations.data.every((record) => !Object.hasOwn(record, "password")))

const form = new FormData()
form.set("name", "Smoke Candidate")
form.set("unitName", "Smoke Unit")
form.set("contestingFor", "Smoke Position")
form.set("educationQualification", "Test")
form.set("nocFile", new Blob(["%PDF-1.7\nsmoke-test"], { type: "text/plain" }), "noc.pdf")
const nomination = await (await request("/api/nomination", { body: form })).json()
const nominees = await (await request("/api/admin/nominations", { cookie: admin })).json()
const candidate = nominees.data.find(({ id }) => id === nomination.data.nominationId)
assert.ok(candidate)
await request(`/api/files/${candidate.nocFilePath}`, { status: 401 })
const stored = await request(`/api/files/${candidate.nocFilePath}`, { cookie: admin })
assert.equal(stored.headers.get("content-type"), "application/pdf")
assert.equal(await stored.text(), "%PDF-1.7\nsmoke-test")

const draft = {
  kind: "news", slug: "smoke-draft", title: "Smoke draft", summary: "Draft content",
  body: "Body", date: "2026-01-01", category: "News", location: "",
  fee: "", deadline: "", image: "", author: "Editor", status: "draft",
}
const content = await (await request("/api/admin/content", { cookie: admin, body: draft, status: 201 })).json()
const unpublished = await fetch(new URL("/news/smoke-draft", base))
assert.ok([200, 404].includes(unpublished.status))
assert.ok(!(await unpublished.text()).includes("Draft content"))
await request(`/api/admin/content?id=${content.item.id}`, {
  method: "PATCH", cookie: admin, body: { ...draft, status: "published" },
})
await request("/news/smoke-draft")

assert.ok(Number.isSafeInteger(candidate.id))
query(`UPDATE nominations SET status = 'approved' WHERE id = ${candidate.id}`)
query(`INSERT INTO nominations (name, unit_name, contesting_for, education_qualification, noc_file_path, noc_file_name, status)
       VALUES ('Second Candidate', 'Smoke Unit', 'Smoke Position', 'Test', 'fixture', 'fixture.pdf', 'approved')`)
const voterId = "VOTER-SMOKE-TEST"
const id = Number(query(`INSERT INTO voters (voter_id, name, designation, unit_name, mobile_no, status)
                         VALUES ('VOTER-SMOKE-TEST', 'Test Voter', 'Member', 'Smoke Unit', '9999999999', 'approved')
                         RETURNING id`))
assert.ok(Number.isSafeInteger(id) && id > 0)
const voter = await fixtureToken({ id, voterId }, "voterToken")
const ballot = { voterId, selections: [{ position: "Smoke Position", nominationId: candidate.id }] }
const votes = await Promise.all([1, 2].map(() => fetch(`${base}/api/vote/cast`, {
  method: "POST",
  headers: { Cookie: voter, "Content-Type": "application/json" },
  body: JSON.stringify(ballot),
})))
assert.deepEqual(votes.map(({ status }) => status).sort(), [200, 409])
assert.equal(query(`SELECT count(*) FROM ballots WHERE voter_id = ${id}`), "1")
assert.equal(query(`SELECT count(*) FROM votes WHERE voter_id = ${id}`), "1")

console.log("Compose smoke checks passed.")
