# PostgreSQL integration

The browser never connects to PostgreSQL. The optional persistence path is:

```text
Vite/Phaser frontend -> server/ HTTP API -> PostgreSQL
```

The canonical schema, migrations, seed and SQL smoke test are maintained in the sibling
`UCRIX-Game-Database` repository. Apply its migration and seed before starting this API.

## Local setup

1. Start PostgreSQL from `UCRIX-Game-Database/compose.yml` and apply its migration and seed.
2. Copy this repository's `.env.example` to `.env` and replace the local sample password.
3. Run `npm run dev:full`, or run `npm run dev:api` and `npm run dev` separately.
4. Check `http://127.0.0.1:3001/api/health`.

Without `.env` and the API server, the game continues to use browser-local saves only.
Production credentials belong only in backend environment variables or a secret manager.

## Hosted API configuration

Configure these values only in the backend hosting service's environment or secret manager:

```text
DATABASE_URL=<managed PostgreSQL connection string>
DATABASE_SSL=true
DATABASE_SSL_REJECT_UNAUTHORIZED=true
GAME_RULE_VERSION=2026.1
CORS_ORIGINS=https://tz90561593-a11y.github.io
```

The server accepts the host-provided `PORT` and listens on `0.0.0.0`. After applying the
database migration and seed, the deployment health check is `GET /api/health`. A successful
response reports `status: "ok"` and `database: "connected"` without exposing credentials.
