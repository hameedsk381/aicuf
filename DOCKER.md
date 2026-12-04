# Run AICUF with Docker Compose

Copy `.env.example` to `.env` and replace the example credentials. Use a random URL-safe PostgreSQL password, such as a hex string. Set `NEXT_PUBLIC_SITE_URL` to the exact origin you open in the browser, including the port if applicable. Passkeys use that origin.

```sh
docker compose up --build -d
docker compose ps
docker compose logs -f web
```

Configure Traefik to reach the web container on a shared Docker network and route the public HTTPS hostname to container port `3000`. Open that hostname and sign in at `/admin/login` using `ADMIN_EMAIL` and `ADMIN_PASSWORD`.

Compose starts PostgreSQL, Redis for passkey challenges, and RustFS for nomination documents. Once those services are healthy, the web container applies the checked-in migrations, provisions the admin account, and creates the RustFS bucket before starting Next.js. The Compose stack publishes no host ports. PostgreSQL and RustFS use named volumes that are retained by `docker compose down`.

For an existing deployment, restore the PostgreSQL backup into the Compose database and copy the existing S3 objects into RustFS using the same object keys. Set `S3_BUCKET_NAME` to the target bucket name. The new Compose volumes start empty.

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

The migration seeds the existing election and preserves historical selections. New submissions record one ballot per approved voter and require a candidate for every contested position. The current election retains the existing voter-to-ballot linkage. Decide whether future elections need a secret-ballot protocol before collecting votes under a promise of anonymity.

An administrator can create a one-time passkey setup link from the voters page for a voter who missed the registration enrollment window. Share it directly with that voter.
