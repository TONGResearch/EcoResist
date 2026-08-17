import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { loadConfig } from './config';
import { GameDatabase } from './database';
import { ValidationError, validateAnonymousEvent, validateGameState, validateSessionId } from './validation';

const config = loadConfig();
const database = new GameDatabase(config.databaseUrl, config.databaseSsl, config.ruleVersion);
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function send(response: ServerResponse, status: number, body?: unknown): void {
  response.statusCode = status;
  if (body === undefined) {
    response.end();
    return;
  }
  response.setHeader('content-type', 'application/json; charset=utf-8');
  response.end(JSON.stringify(body));
}

async function readJson(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > 1_000_000) throw new ValidationError('Request body is too large.');
    chunks.push(buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
  } catch {
    throw new ValidationError('Request body must be valid JSON.');
  }
}

function allowRequest(request: IncomingMessage, response: ServerResponse): boolean {
  const origin = request.headers.origin;
  if (origin && !config.corsOrigins.has(origin)) {
    send(response, 403, { error: 'Origin is not allowed.' });
    return false;
  }
  if (origin) {
    response.setHeader('access-control-allow-origin', origin);
    response.setHeader('vary', 'Origin');
    response.setHeader('access-control-allow-methods', 'GET,PUT,POST,DELETE,OPTIONS');
    response.setHeader('access-control-allow-headers', 'content-type');
  }
  const key = request.socket.remoteAddress ?? 'unknown';
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
  else if (++bucket.count > 180) {
    send(response, 429, { error: 'Too many requests.' });
    return false;
  }
  return true;
}

function decodeSessionId(value: string): string {
  try {
    return validateSessionId(decodeURIComponent(value));
  } catch {
    throw new ValidationError('Invalid session ID.');
  }
}

const server = createServer(async (request, response) => {
  if (!allowRequest(request, response)) return;
  if (request.method === 'OPTIONS') return send(response, 204);
  const url = new URL(request.url ?? '/', `http://${request.headers.host ?? '127.0.0.1'}`);

  try {
    if (request.method === 'GET' && url.pathname === '/api/health') {
      await database.health();
      return send(response, 200, { status: 'ok', database: 'connected', ruleVersion: config.ruleVersion });
    }
    if (request.method === 'POST' && url.pathname === '/api/anonymous-events') {
      await database.recordEvent(validateAnonymousEvent(await readJson(request)));
      return send(response, 201, { status: 'recorded' });
    }

    const roundsMatch = url.pathname.match(/^\/api\/game-sessions\/([^/]+)\/rounds$/);
    if (request.method === 'GET' && roundsMatch) {
      return send(response, 200, await database.loadRounds(decodeSessionId(roundsMatch[1])));
    }

    const sessionMatch = url.pathname.match(/^\/api\/game-sessions\/([^/]+)$/);
    if (sessionMatch) {
      const sessionId = decodeSessionId(sessionMatch[1]);
      if (request.method === 'GET') {
        const state = await database.loadSession(sessionId);
        return state ? send(response, 200, state) : send(response, 404, { error: 'Session not found.' });
      }
      if (request.method === 'PUT') {
        await database.saveSession(validateGameState(await readJson(request), sessionId));
        return send(response, 204);
      }
      if (request.method === 'DELETE') {
        await database.deleteSession(sessionId);
        return send(response, 204);
      }
    }
    return send(response, 404, { error: 'Not found.' });
  } catch (error) {
    if (error instanceof ValidationError) return send(response, 400, { error: error.message });
    console.error('API request failed.', error);
    return send(response, 503, { error: 'Database service is unavailable.' });
  }
});

server.listen(config.port, '127.0.0.1', () => {
  console.log(`EcoResist API listening at http://127.0.0.1:${config.port}/api`);
});

async function shutdown(): Promise<void> {
  server.close();
  await database.close();
}

process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());
