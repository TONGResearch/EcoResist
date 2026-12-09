# Oracle Database integration

The browser never connects to Oracle Database. The persistence path is:

```text
Vite/Phaser frontend -> server/ HTTPS API -> Oracle Database
```

The Oracle schema, migrations, seed and SQL smoke test are maintained under `oracle/` in the
sibling `UCRIX-Game-Database` repository. Apply the migration and seed as a dedicated,
non-administrative application user before starting this API.

## Local Windows setup

1. Install Oracle XE or Oracle AI Database Free and identify the pluggable database service.
2. Apply `oracle/migrations/V1__initial_game_schema.sql` and `oracle/seed/reference_rules.sql`.
3. Copy this repository's `.env.example` to `.env` and set the local application-user values.
4. Run `npm run dev:full`, or run `npm run dev:api` and `npm run dev` separately.
5. Check `http://127.0.0.1:3001/api/health`.

The backend uses node-oracledb Thin mode and does not call `initOracleClient()`, so Oracle
Instant Client is not required. Without `.env` and the API server, the game remains playable
and continues to use browser-local saves only.

## Backend-only configuration

Configure these values only in the backend process environment or a secret manager:

```text
ORACLE_USER=<dedicated application user>
ORACLE_PASSWORD=<application password>
ORACLE_CONNECT_STRING=127.0.0.1:1521/FREEPDB1
ORACLE_POOL_MAX=10
GAME_RULE_VERSION=2026.1
CORS_ORIGINS=https://tz90561593-a11y.github.io
```

The server accepts a host-provided `PORT` and listens on `0.0.0.0`. A successful
`GET /api/health` response reports `status: "ok"` and `database: "connected"` without
exposing credentials.

## Frontend configuration

The frontend receives only the public API URL. For local development it can be placed in the
non-committed `.env`; for GitHub Pages, create the public repository variable:

```text
VITE_API_BASE_URL=https://your-public-backend.example/api
```

The frontend keeps IndexedDB as an offline fallback. For consented sessions, it saves to both
locations and refreshes the local session from the API when available.
