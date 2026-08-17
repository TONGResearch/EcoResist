import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GameEngine } from '../src/domain/engine/GameEngine';
import { GameDatabase } from './database';

const databaseUrl = process.env.DATABASE_URL;
const suite = databaseUrl ? describe : describe.skip;
let database: GameDatabase;

suite('PostgreSQL repository integration', () => {
  beforeAll(() => {
    database = new GameDatabase(databaseUrl!, false, process.env.GAME_RULE_VERSION ?? '2026.1');
  });

  afterAll(async () => {
    await database.deleteSession('eco-database-test');
    await database.close();
  });

  it('connects and round-trips a game session', async () => {
    await database.health();
    const state = new GameEngine().createInitialState('eco-database-test', 'en', true);
    await database.saveSession(state);
    await expect(database.loadSession(state.sessionId)).resolves.toMatchObject({ sessionId: state.sessionId });
    await expect(database.loadRounds(state.sessionId)).resolves.toEqual([]);
    await database.recordEvent({ sessionId: state.sessionId, name: 'session_started' });
  });
});
