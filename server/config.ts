import 'dotenv/config';

function parseBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  return value.toLowerCase() === 'true';
}

function parsePort(value: string | undefined): number {
  const port = Number(value ?? 3001);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('API_PORT must be an integer between 1 and 65535.');
  }
  return port;
}

export interface ServerConfig {
  port: number;
  databaseUrl: string;
  databaseSsl: false | { rejectUnauthorized: boolean };
  ruleVersion: string;
  corsOrigins: ReadonlySet<string>;
}

export function loadConfig(): ServerConfig {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) throw new Error('DATABASE_URL is required for the API server.');

  const sslEnabled = parseBoolean(process.env.DATABASE_SSL, false);
  const origins = (process.env.CORS_ORIGINS ?? 'http://127.0.0.1:5173,http://localhost:5173')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);

  return {
    port: parsePort(process.env.PORT?.trim() || process.env.API_PORT),
    databaseUrl,
    databaseSsl: sslEnabled
      ? { rejectUnauthorized: parseBoolean(process.env.DATABASE_SSL_REJECT_UNAUTHORIZED, true) }
      : false,
    ruleVersion: process.env.GAME_RULE_VERSION?.trim() || '2026.1',
    corsOrigins: new Set(origins),
  };
}
