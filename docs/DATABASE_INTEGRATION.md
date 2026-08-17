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
