import 'dotenv/config';

function parsePort(value: string | undefined): number {
  const port = Number(value ?? 3001);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('API_PORT must be an integer between 1 and 65535.');
  }
  return port;
}

function parsePoolMax(value: string | undefined): number {
  const poolMax = Number(value ?? 10);
  if (!Number.isInteger(poolMax) || poolMax < 1 || poolMax > 100) {
    throw new Error('ORACLE_POOL_MAX must be an integer between 1 and 100.');
  }
  return poolMax;
}

function requireSecret(name: 'ORACLE_USER' | 'ORACLE_PASSWORD' | 'ORACLE_CONNECT_STRING'): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required for the API server.`);
  return value;
}

export interface OracleConnectionConfig {
  user: string;
  password: string;
  connectString: string;
  poolMax: number;
}

export interface ServerConfig {
  port: number;
  oracle: OracleConnectionConfig;
  ruleVersion: string;
  corsOrigins: ReadonlySet<string>;
}

export function loadConfig(): ServerConfig {
  const origins = (process.env.CORS_ORIGINS ?? 'http://127.0.0.1:5173,http://localhost:5173')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);

  return {
    port: parsePort(process.env.PORT?.trim() || process.env.API_PORT),
    oracle: {
      user: requireSecret('ORACLE_USER'),
      password: requireSecret('ORACLE_PASSWORD'),
      connectString: requireSecret('ORACLE_CONNECT_STRING'),
      poolMax: parsePoolMax(process.env.ORACLE_POOL_MAX),
    },
    ruleVersion: process.env.GAME_RULE_VERSION?.trim() || '2026.1',
    corsOrigins: new Set(origins),
  };
}
