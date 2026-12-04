# Run AICUF with Docker Compose

Copy `.env.example` to `.env` and replace the example credentials. Use a random URL-safe PostgreSQL password, such as a hex string. Set `NEXT_PUBLIC_SITE_URL` to the exact origin you open in the browser, including the port if applicable. Passkeys use that origin.

```sh
docker compose up --build -d
docker compose ps
docker compose logs -f web
```

Open http://localhost:3000 and sign in at `/admin/login` using `ADMIN_EMAIL` and `ADMIN_PASSWORD`.

Compose starts PostgreSQL, Redis for passkey challenges, and RustFS for nomination documents. Once those services are healthy, the web container applies the checked-in migrations, provisions the admin account, and creates the RustFS bucket before starting Next.js. Only the web port is published. PostgreSQL and RustFS use named volumes that are retained by `docker compose down`.

For an existing deployment, restore the PostgreSQL backup into the Compose database and copy the existing S3 objects into RustFS using the same object keys. Set `S3_BUCKET_NAME` to the target bucket name. The new Compose volumes start empty.

On a server, set `NEXT_PUBLIC_SITE_URL` to the public HTTPS origin and rebuild. Next.js embeds public settings at build time.
