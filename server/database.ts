import { Pool, type PoolClient } from 'pg';
import type { GameState } from '../src/domain/models/types';
import type { AnonymousEvent } from '../src/services/contracts';

export class GameDatabase {
  private readonly pool: Pool;

  constructor(databaseUrl: string, ssl: false | { rejectUnauthorized: boolean }, private readonly ruleVersion: string) {
    this.pool = new Pool({ connectionString: databaseUrl, ssl, max: 10 });
  }

  async health(): Promise<void> {
    await this.pool.query('SELECT 1');
    const result = await this.pool.query('SELECT 1 FROM game_rule_versions WHERE rule_version = $1', [this.ruleVersion]);
    if (result.rowCount !== 1) throw new Error('Configured game rule version is not seeded.');
  }

  async loadSession(sessionId: string): Promise<GameState | null> {
    const result = await this.pool.query<{ state_payload: GameState }>(
      'SELECT state_payload FROM game_sessions WHERE session_id = $1',
      [sessionId],
    );
    return result.rows[0]?.state_payload ?? null;
  }

  async loadRounds(sessionId: string): Promise<unknown[]> {
    const result = await this.pool.query<{ round_payload: unknown }>(
      'SELECT round_payload FROM round_records WHERE session_id = $1 ORDER BY round_number',
      [sessionId],
    );
    return result.rows.map((row) => row.round_payload);
  }

  async saveSession(state: GameState): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO game_sessions (
           session_id, state_version, rule_version, language, phase,
           current_round, max_rounds, failures, state_payload
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)
         ON CONFLICT (session_id) DO UPDATE SET
           state_version = EXCLUDED.state_version,
           rule_version = EXCLUDED.rule_version,
           language = EXCLUDED.language,
           phase = EXCLUDED.phase,
           current_round = EXCLUDED.current_round,
           max_rounds = EXCLUDED.max_rounds,
           failures = EXCLUDED.failures,
           state_payload = EXCLUDED.state_payload`,
        [state.sessionId, state.version, this.ruleVersion, state.language, state.phase,
          state.round, state.maxRounds, state.failures, JSON.stringify(state)],
      );
      await client.query('DELETE FROM round_records WHERE session_id = $1 AND round_number > $2', [
        state.sessionId,
        state.history.length,
      ]);
      for (const round of state.history) await this.upsertRound(client, state.sessionId, round);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async deleteSession(sessionId: string): Promise<void> {
    await this.pool.query('DELETE FROM game_sessions WHERE session_id = $1', [sessionId]);
  }

  async recordEvent(event: AnonymousEvent): Promise<void> {
    await this.pool.query(
      `INSERT INTO anonymous_events (session_id, event_name, round_number, crisis_event_id, action_id)
       VALUES ($1,$2,$3,$4,$5)`,
      [event.sessionId, event.name, event.round ?? null, event.eventId ?? null, event.actionId ?? null],
    );
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  private async upsertRound(client: PoolClient, sessionId: string, round: GameState['history'][number]): Promise<void> {
    await client.query(
      `INSERT INTO round_records (
         session_id, round_number, rule_version, event_id, action_id, district,
         before_metrics, after_metrics, supply_breakdown, risk_breakdown, round_payload
       ) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9::jsonb,$10::jsonb,$11::jsonb)
       ON CONFLICT (session_id, round_number) DO UPDATE SET
         rule_version = EXCLUDED.rule_version,
         event_id = EXCLUDED.event_id,
         action_id = EXCLUDED.action_id,
         district = EXCLUDED.district,
         before_metrics = EXCLUDED.before_metrics,
         after_metrics = EXCLUDED.after_metrics,
         supply_breakdown = EXCLUDED.supply_breakdown,
         risk_breakdown = EXCLUDED.risk_breakdown,
         round_payload = EXCLUDED.round_payload`,
      [sessionId, round.round, this.ruleVersion, round.eventId, round.actionId, round.district,
        JSON.stringify(round.before), JSON.stringify(round.after), JSON.stringify(round.supply),
        JSON.stringify(round.risk), JSON.stringify(round)],
    );
  }
}
