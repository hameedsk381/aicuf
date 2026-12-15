# Run AICUF with Docker Compose

Copy `.env.example` to `.env` and replace the example credentials. Use a random URL-safe PostgreSQL password, such as a hex string. Set `NEXT_PUBLIC_SITE_URL` to the exact origin you open in the browser, including the port if applicable. Passkeys use that origin.

```sh
docker compose up --build -d
docker compose ps
docker compose logs -f web
```

Configure Traefik to reach the web container on a shared Docker network and route the public HTTPS hostname to container port `3000`. Open that hostname and sign in at `/admin/login` using `ADMIN_EMAIL` and `ADMIN_PASSWORD`.

Compose starts PostgreSQL, Redis for passkey challenges, and RustFS for nomination documents. Once those services are healthy, the web container applies the checked-in migrations, provisions the admin account, and creates the RustFS bucket before starting Next.js. The Compose stack publishes no host ports. The web container connects to RustFS through the project-network alias `aicuf-rustfs`. This avoids resolving another stack's `rustfs` service when the web container also joins Dokploy's Traefik network. PostgreSQL and RustFS use named volumes that are retained by `docker compose down`.

For an existing deployment, restore the PostgreSQL backup into the Compose database and copy the existing S3 objects into RustFS using the same object keys. Set `S3_BUCKET_NAME` to the target bucket name. The new Compose volumes start empty.

### 2026 election API

Generate a dedicated key with `openssl rand -hex 32`. Hash its exact value without a newline with `printf '%s' "$ELECTION_KEY" | openssl dgst -sha256`, set `ELECTION_API_KEY_SHA256` to the lowercase digest, and redeploy. Keep the raw key private and send it as `Authorization: Bearer <key>` over HTTPS. Clearing the digest and redeploying revokes access.

| Method | Path | Action |
| --- | --- | --- |
| GET | `/api/admin/election` | List the 2026 election and readiness counts |
| POST | `/api/admin/election` | Update the current 2026 election with `electionId` and `action` (`schedule`, `open`, `close`, or `finalize-unopposed`) |
| GET | `/api/admin/election/results?electionId=ID` | Read the aggregate 2026 report, subject to the usual tally release rules |
| GET | `/api/admin/nominations` | List nominations for the current 2026 election |
| PATCH | `/api/admin/nominations` | Set a draft nomination's status with `{"id":123,"status":"approved"}` |
| DELETE | `/api/admin/nominations?id=123` | Delete a draft nomination |

The `schedule` action also takes `nominationsStartAt`, `nominationsEndAt`, `votingStartAt`, and `votingEndAt`, each an ISO 8601 timestamp with an offset. API writes appear in the activity log as **2026 election API key**. Use the admin session to download NOC documents.

### Full site reset


Use this only with the site's dedicated database, Redis database, and unversioned upload bucket. A successful reset erases accounts, elections, public content, uploaded objects, and cached state. It preserves migrations, the upload bucket, and a minimal receipt to prevent key reuse. It creates no backup.

1. Generate a one-time 64-character hex key with `openssl rand -hex 32`. Store the key privately. Hash its exact value without a newline with `printf '%s' "$RESET_KEY" | openssl dgst -sha256`.
2. Set `SITE_RESET_API_KEY_SHA256` to the lowercase digest and deploy. Verify all web replicas are in maintenance mode and the old replicas have stopped before calling the endpoint.
3. Send `POST /api/maintenance/reset` over HTTPS with `Authorization: Bearer <key>` and `X-Confirm-Reset: erase-all-site-data`. Use the key itself in the bearer header. A `200` confirms completion. If a reset reports a failure, keep maintenance enabled and retry using the same key. PostgreSQL changes roll back on failure, while object and cache deletions may already have occurred.
4. Clear `SITE_RESET_API_KEY_SHA256`, rotate `JWT_SECRET` to invalidate previous sessions, and redeploy. The Compose startup recreates the configured admin account. Create any new elections and public content through the admin interface.

On a server, set `NEXT_PUBLIC_SITE_URL` to the public HTTPS origin and rebuild. Next.js embeds public settings at build time.

## Production operations

The app publishes a readiness endpoint at `/api/health`. Terminate TLS at Traefik, forward requests to the web service on port `3000`, and have the proxy set a trusted client-IP header chain. Match `NEXT_PUBLIC_SITE_URL` exactly to the browser origin. Online payments are disabled while event pricing and provider reconciliation are pending.

### SMTP email

Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, and `EMAIL_FROM` in the production environment. Use a sender authorized by your relay. Port 587 requires STARTTLS. Port 465 uses TLS from the start. Set `SMTP_SECURE` to `true` or `false` only when the relay uses a nonstandard port or mode. Leave both credentials blank only for a relay that authorizes the app without SMTP authentication.

Leave `SMTP_HOST` blank to disable email. Registration and newsletter signup still save successfully if the mail relay is unavailable. For passwords containing dollar signs, enclose the value in single quotes in the Compose environment file.

### Backups

Before elections or upgrades, pause writes at the reverse proxy and run these commands from Bash on the Docker host. The backup files contain private member and nomination data. Keep them encrypted with restricted access and an off-host copy.

```sh
umask 077
docker compose exec -T postgres pg_dump -U aicuf -Fc aicuf > postgres.dump
docker compose exec -T web bun /app/ops/storage-backup.js backup > objects.jsonl
```

Keep a protected copy of the production environment settings with the backups. Verify the archives against an isolated database and bucket before relying on them. Restore the database into an empty database and the objects into an empty RustFS bucket. In the restore drill below, use an isolated Compose stack so the commands do not touch active production data.

```sh
docker compose exec -T postgres createdb -U aicuf aicuf_restore_test
docker compose exec -T postgres pg_restore --exit-on-error -U aicuf -d aicuf_restore_test < postgres.dump
docker compose exec -T -e S3_BUCKET_NAME=aicuf-restore-test web bun /app/ops/storage-backup.js restore < objects.jsonl
docker compose exec -T -e S3_BUCKET_NAME=aicuf-restore-test web bun /app/ops/storage-backup.js backup > restored.jsonl
cmp objects.jsonl restored.jsonl
```

CI exercises the restore path on disposable records. For an election deployment, also verify that nomination documents open and that the restored ballot totals match your backed-up totals.

### Election administration

Before upgrading an election with existing votes, take a backup and allow voting to finish. The migration archives an election with existing votes as closed. An election without votes starts as a draft. Older free-text choices are retained and reported separately because the original ballot did not identify a position or candidate.

Use **Elections and results** in the admin dashboard to open and close voting or create the next draft. Opening freezes the approved candidate slate. A closed election remains available in the results selector. An unopposed position appears in the results and is skipped on the ballot.

On the voters page, enter the verified person identifier from the official electoral roll before approving a voter. Use the same stable identifier for that person across elections. Review the existing approvals and fill in roll IDs before opening voting. New ballots require a verified roll ID and a choice for every contested position. The database retains the documented voter-to-ballot linkage.

If a voter loses access to a device, use **Reset passkeys** to revoke the registered credentials, voting sessions, and previous setup links. Share the new one-time link directly with the verified voter.

An administrator can create a one-time passkey setup link from the voters page for a voter who missed the registration enrollment window. Share it directly with that voter.
