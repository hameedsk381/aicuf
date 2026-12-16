import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { execFileSync } from "node:child_process"
import { createHash, createHmac } from "node:crypto"
import { SignJWT } from "jose/jwt/sign"

const base = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"
const secret = new TextEncoder().encode(process.env.JWT_SECRET)
const fixtures = ["--env-file", process.env.SMOKE_ENV_FILE || ".env.ci.local", "exec", "-T", "postgres"]

function query(sql, database = "aicuf") {
  return execFileSync("docker", ["compose", ...fixtures, "psql", "-v", "ON_ERROR_STOP=1",
    "-U", "aicuf", "-d", database, "-qtA", "-c", sql], { encoding: "utf8" }).trim()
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
const password = "smoke-member-password"
await request("/api/register", { body: {
  applicationType: "membership", name: "Smoke Member", gender: "male", registrationNo: "SMOKE-1", course: "Test",
  age: "20", mobileNo: "9999999997", whatsappNo: "9999999997", emailId: "Smoke.Member@example.test",
  password, confirmPassword: password, religion: "other", address: "1 Smoke Test Street",
  declaration: true, additionalMessage: "A message longer than two characters",
} })
await request("/api/auth/login", { body: { email: "SMOKE.MEMBER@example.test", password } })

const registrations = await (await request("/api/admin/registrations", { cookie: admin })).json()
assert.ok(registrations.data.every((record) => !Object.hasOwn(record, "password") && record.role !== "admin"))
const smokeMember = registrations.data.find(({ emailId }) => emailId === "smoke.member@example.test")
assert.ok(smokeMember)
const adminId = Number(query("SELECT id FROM registrations WHERE role = 'admin' LIMIT 1"))
await request(`/api/admin/registrations?id=${adminId}`, { cookie: admin, method: "DELETE", status: 409 })
query(`INSERT INTO passkey_credentials (user_id, credential_id, public_key) VALUES (${smokeMember.id}, 'bWVtYmVy', 'dGVzdA==')`)
await request(`/api/admin/registrations?id=${smokeMember.id}`, { cookie: admin, method: "DELETE" })

const form = new FormData()
form.set("name", "Smoke Candidate")
form.set("unitName", "Smoke Unit")
form.set("contestingFor", "Unknown position")
form.set("educationQualification", "Test")
form.set("nocFile", new Blob(["%PDF-1.7\nsmoke-test"], { type: "text/plain" }), "noc.pdf")
await request("/api/nomination", { body: form, status: 400 })
form.set("contestingFor", "President")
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
await request(`/api/admin/content?id=${content.item.id}`, { method: "DELETE", cookie: admin })
await request(`/api/admin/content?id=${content.item.id}`, { method: "DELETE", cookie: admin, status: 404 })

assert.ok(Number.isSafeInteger(candidate.id))
const electionId = nominees.election.id
assert.ok(Number.isSafeInteger(electionId))
const electionAction = (action, extra = {}, status = 200) =>
  request("/api/admin/election", { cookie: admin, body: { action, electionId, ...extra }, status })

await request("/api/election/options", { status: 409 })
await request("/api/admin/nominations", { cookie: admin, method: "PATCH", body: { id: candidate.id, status: "approved" } })
query(`INSERT INTO nominations (election_id, name, unit_name, contesting_for, education_qualification, noc_file_path, noc_file_name, status)
       VALUES (${electionId}, 'Second Candidate', 'Smoke Unit', 'President', 'Test', 'fixture', 'fixture.pdf', 'approved'),
              (${electionId}, 'Unopposed Candidate', 'Smoke Unit', 'Treasurer', 'Test', 'fixture', 'fixture.pdf', 'approved')`)

function addVoter(voterId, mobileNo) {
  return Number(query(`INSERT INTO voters (voter_id, name, designation, unit_name, mobile_no, status)
                       VALUES ('${voterId}', 'Test Voter', 'Member', 'Smoke Unit', '${mobileNo}', 'pending')
                       RETURNING id`))
}
const voterId = "VOTER-SMOKE-TEST"
const id = addVoter(voterId, "9999999999")
const secondId = addVoter("VOTER-SECOND-TEST", "9999999998")
assert.ok(Number.isSafeInteger(id) && id > 0)
assert.ok(Number.isSafeInteger(secondId) && secondId > 0)
const updateVoter = (body, status = 200) => request("/api/admin/voters", { cookie: admin, method: "PATCH", body, status })
await updateVoter({ id, status: "approved" }, 409)
await updateVoter({ id, status: "approved", rollId: "ROLL-TEST" })
await updateVoter({ id: secondId, status: "approved", rollId: "roll-test" }, 409)

const readiness = async () => (await (await request("/api/admin/election", { cookie: admin })).json()).readiness
assert.equal((await readiness()).eligibleVoters, 1)
assert.equal((await readiness()).eligibleWithoutPasskey, 1)

const voter = await fixtureToken({ id, voterId, version: 0 }, "voterToken")
const ballot = { electionId, voterId, selections: [{ position: "President", nominationId: candidate.id }] }
await request("/api/vote/cast", { cookie: voter, body: ballot, status: 409 })
await electionAction("open")
const options = await (await request("/api/election/options")).json()
assert.equal(options.electionId, electionId)
assert.deepEqual(options.positions.map(({ position }) => position), ["President"])
await request("/api/admin/nominations", { cookie: admin, method: "PATCH", body: { id: candidate.id, status: "rejected" }, status: 409 })
await request("/api/nomination", { body: form, status: 409 })

await request("/api/vote/cast", { cookie: voter, body: ballot, status: 403 })
const tokenDigest = createHash("sha256").update(voter.slice("voterToken=".length)).digest("hex")
const emailScope = `voter-email:${electionId}:${tokenDigest}`
const emailCode = "012345"
const emailDigest = createHmac("sha256", secret).update(`${emailScope}:${emailCode}`).digest("hex")
execFileSync("docker", ["compose", ...fixtures.slice(0, -1), "redis", "redis-cli", "HSET",
  `${emailScope}:challenge`, "digest", emailDigest, "attempts", "0"])
const verifyEmail = (code, status = 200) => request("/api/vote/email", {
  cookie: voter, body: { action: "verify", electionId, code }, status,
})
await verifyEmail("999999", 400)
await verifyEmail(emailCode)
await verifyEmail(emailCode, 400)

const votes = await Promise.all([1, 2].map(() => fetch(`${base}/api/vote/cast`, {
  method: "POST",
  headers: { Cookie: voter, "Content-Type": "application/json" },
  body: JSON.stringify(ballot),
})))
assert.deepEqual(votes.map(({ status }) => status).sort(), [200, 409])
assert.equal(query(`SELECT count(*) FROM ballots WHERE voter_id = ${id}`), "1")
assert.equal(query(`SELECT count(*) FROM votes WHERE election_id = ${electionId}`), "1")

const sealed = await (await request("/api/admin/election/results", { cookie: admin })).json()
assert.equal(sealed.sealed, true)
assert.ok(!Object.hasOwn(sealed, "results"))
assert.equal(sealed.ballotsCast, 1)
query(`INSERT INTO voter_passkey_credentials (voter_id, credential_id, public_key)
       VALUES (${id}, 'Y3JlZGVudGlhbA', 'dGVzdA==')`)
const passkeyPath = "/api/auth/passkey/voter/login"
assert.equal((await readiness()).eligibleWithoutPasskey, 0)
const roll = await (await request("/api/admin/voters", { cookie: admin })).json()
const listed = roll.data.find((record) => record.id === id)
assert.deepEqual([listed.hasPasskey, listed.hasVoted], [true, true])
await request(passkeyPath, { body: { voterId: "roll-test", step: "options" } })
const firstAttempt = await request(passkeyPath, { body: { voterId, step: "options" } })
const secondAttempt = await request(passkeyPath, { body: { voterId, step: "options" } })
const { attemptId } = await firstAttempt.json()
const firstBrowser = firstAttempt.headers.getSetCookie()[0].split(";")[0]
const otherBrowser = secondAttempt.headers.getSetCookie()[0].split(";")[0]
assert.notEqual(firstBrowser, otherBrowser)
const invalidAssertion = { voterId, step: "verify", attemptId, assertionResponse: { id: "unknown" } }
await request(passkeyPath, { cookie: otherBrowser, body: invalidAssertion, status: 400 })
await request(passkeyPath, { cookie: firstBrowser, body: invalidAssertion, status: 403 })
await request(passkeyPath, { cookie: firstBrowser, body: invalidAssertion, status: 403 })

const oldLink = await (await request("/api/admin/voters/enrollment", { cookie: admin, body: { id } })).json()
const recovery = await (await request("/api/admin/voters/enrollment", { cookie: admin, body: { id, recover: true } })).json()
await request("/api/vote/cast", { cookie: voter, body: ballot, status: 401 })
assert.equal(query(`SELECT count(*) FROM voter_passkey_credentials WHERE voter_id = ${id}`), "0")
await request("/api/auth/passkey/voter/enrollment", { body: { token: oldLink.token }, status: 403 })
await request("/api/auth/passkey/voter/enrollment", { body: { token: recovery.token } })
await request("/api/auth/passkey/voter/enrollment", { body: { token: recovery.token }, status: 403 })

await electionAction("close")
await request("/api/election/options", { status: 409 })
const result = await (await request("/api/admin/election/results", { cookie: admin })).json()
assert.deepEqual(result.results.President.map(({ count }) => count).sort(), [0, 1])
assert.deepEqual(result.unopposedPositions, ["Treasurer"])
await electionAction("create", { name: "Next smoke election" }, 201)
const archived = await (await request(`/api/admin/election/results?electionId=${electionId}`, { cookie: admin })).json()
assert.equal(archived.election.status, "closed")
assert.equal(archived.results.President.find(({ candidateId }) => candidateId === candidate.id).count, 1)

const { elections: [next] } = await (await request("/api/admin/election", { cookie: admin })).json()
const schedule = {
  action: "schedule", electionId: next.id,
  nominationsStartAt: "2020-01-01T00:00:00+05:30", nominationsEndAt: "2099-01-01T00:00:00+05:30",
  votingStartAt: "2099-01-02T09:00:00+05:30", votingEndAt: "2099-01-02T18:00:00+05:30",
}
await request("/api/admin/election", { cookie: admin, body: { ...schedule, votingEndAt: schedule.votingStartAt }, status: 409 })
await request("/api/admin/election", { cookie: admin, body: schedule })
await request("/api/admin/election", { cookie: admin, body: { ...schedule, electionId }, status: 409 })

// Clear the nomination rate limit, then check that deleting a nomination removes its document.
execFileSync("docker", ["compose", ...fixtures.slice(0, -1), "redis", "redis-cli", "flushdb"])
form.set("contestingFor", "President")
const extra = await (await request("/api/nomination", { body: form })).json()
const pending = await (await request("/api/admin/nominations", { cookie: admin })).json()
const { nocFilePath } = pending.data.find(({ id }) => id === extra.data.nominationId)
await request(`/api/files/${nocFilePath}`, { cookie: admin })
await request(`/api/admin/nominations?id=${extra.data.nominationId}`, { cookie: admin, method: "DELETE" })
await request(`/api/files/${nocFilePath}`, { cookie: admin, status: 404 })

await request("/api/admin/audit", { status: 401 })
const { data: activity } = await (await request("/api/admin/audit", { cookie: admin })).json()
for (const action of ["Deleted registration", "Deleted content", "Deleted nomination", "Opened voting",
  "Closed voting", "Changed election schedule", "Updated voter", "Reset passkeys and created setup link"]) {
  assert.ok(activity.some((entry) => entry.action === action && entry.adminEmail === process.env.ADMIN_EMAIL), action)
}

const legacyDatabase = "aicuf_legacy_upgrade_test"
query(`CREATE DATABASE ${legacyDatabase}`)
const journal = JSON.parse(readFileSync(new URL("../drizzle/meta/_journal.json", import.meta.url), "utf8"))
for (const { idx, tag } of journal.entries) {
  if (idx === 5) query("INSERT INTO votes (choice) VALUES ('Legacy free-text ballot')", legacyDatabase)
  query(readFileSync(new URL(`../drizzle/${tag}.sql`, import.meta.url), "utf8"), legacyDatabase)
}
assert.equal(query("SELECT choice FROM votes", legacyDatabase), "Legacy free-text ballot")
assert.equal(query("SELECT status FROM elections WHERE id = 1", legacyDatabase), "closed")

console.log("Compose smoke checks passed.")
