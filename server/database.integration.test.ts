import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GameEngine } from '../src/domain/engine/GameEngine';
import { GameDatabase } from './database';

const oracleConfig = {
  user: process.env.ORACLE_USER,
  password: process.env.ORACLE_PASSWORD,
  connectString: process.env.ORACLE_CONNECT_STRING,
};
const suite = Object.values(oracleConfig).every(Boolean) ? describe : describe.skip;
let database: GameDatabase;

suite('Oracle repository integration', () => {
  beforeAll(() => {
    database = new GameDatabase({
      user: oracleConfig.user!,
      password: oracleConfig.password!,
      connectString: oracleConfig.connectString!,
      poolMax: 2,
    }, process.env.GAME_RULE_VERSION ?? '2026.1');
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
