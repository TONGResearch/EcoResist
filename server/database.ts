import oracledb, { type Connection, type Pool } from 'oracledb';
import type { GameState } from '../src/domain/models/types';
import type { AnonymousEvent } from '../src/services/contracts';
import type { OracleConnectionConfig } from './config';

oracledb.fetchAsString = [oracledb.CLOB];

type JsonValue = string | Record<string, unknown>;

function parseJson<T>(value: JsonValue): T {
  return (typeof value === 'string' ? JSON.parse(value) : value) as T;
}

export class GameDatabase {
  private readonly poolPromise: Promise<Pool>;

  constructor(config: OracleConnectionConfig, private readonly ruleVersion: string) {
    this.poolPromise = oracledb.createPool({
      user: config.user,
      password: config.password,
      connectString: config.connectString,
      poolMin: 0,
      poolMax: config.poolMax,
      poolIncrement: 1,
    });
  }

  async health(): Promise<void> {
    await this.withConnection(async (connection) => {
      await connection.execute('SELECT 1 FROM dual');
      const result = await connection.execute(
        'SELECT 1 FROM game_rule_versions WHERE rule_version = :ruleVersion',
        { ruleVersion: this.ruleVersion },
      );
      if (result.rows?.length !== 1) throw new Error('Configured game rule version is not seeded.');
    });
  }

  async loadSession(sessionId: string): Promise<GameState | null> {
    return this.withConnection(async (connection) => {
      const result = await connection.execute<{ statePayload: JsonValue }>(
        'SELECT state_payload AS "statePayload" FROM game_sessions WHERE session_id = :sessionId',
        { sessionId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT },
      );
      const payload = result.rows?.[0]?.statePayload;
      return payload === undefined ? null : parseJson<GameState>(payload);
    });
  }

  async loadRounds(sessionId: string): Promise<unknown[]> {
    return this.withConnection(async (connection) => {
      const result = await connection.execute<{ roundPayload: JsonValue }>(
        `SELECT round_payload AS "roundPayload"
         FROM round_records
         WHERE session_id = :sessionId
         ORDER BY round_number`,
        { sessionId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT },
      );
      return (result.rows ?? []).map((row) => parseJson<unknown>(row.roundPayload));
    });
  }

  async saveSession(state: GameState): Promise<void> {
    await this.withTransaction(async (connection) => {
      await connection.execute(
        `MERGE INTO game_sessions target
         USING (SELECT :sessionId AS session_id FROM dual) source
         ON (target.session_id = source.session_id)
         WHEN MATCHED THEN UPDATE SET
           target.state_version = :stateVersion,
           target.rule_version = :ruleVersion,
           target.language = :language,
           target.phase = :phase,
           target.current_round = :currentRound,
           target.max_rounds = :maxRounds,
           target.failures = :failures,
           target.state_payload = :statePayload
         WHEN NOT MATCHED THEN INSERT (
           session_id, state_version, rule_version, language, phase,
           current_round, max_rounds, failures, state_payload
         ) VALUES (
           :sessionId, :stateVersion, :ruleVersion, :language, :phase,
           :currentRound, :maxRounds, :failures, :statePayload
         )`,
        {
          sessionId: state.sessionId,
          stateVersion: state.version,
          ruleVersion: this.ruleVersion,
          language: state.language,
          phase: state.phase,
          currentRound: state.round,
          maxRounds: state.maxRounds,
          failures: state.failures,
          statePayload: { val: JSON.stringify(state), type: oracledb.CLOB },
        },
      );

      await connection.execute('DELETE FROM round_records WHERE session_id = :sessionId', {
        sessionId: state.sessionId,
      });

      if (state.history.length > 0) {
        await connection.executeMany(
          `INSERT INTO round_records (
             session_id, round_number, rule_version, event_id, action_id, district,
             before_metrics, after_metrics, supply_breakdown, risk_breakdown, round_payload
           ) VALUES (
             :sessionId, :roundNumber, :ruleVersion, :eventId, :actionId, :district,
             :beforeMetrics, :afterMetrics, :supplyBreakdown, :riskBreakdown, :roundPayload
           )`,
          state.history.map((round) => ({
            sessionId: state.sessionId,
            roundNumber: round.round,
            ruleVersion: this.ruleVersion,
            eventId: round.eventId,
            actionId: round.actionId,
            district: round.district,
            beforeMetrics: JSON.stringify(round.before),
            afterMetrics: JSON.stringify(round.after),
            supplyBreakdown: JSON.stringify(round.supply),
            riskBreakdown: JSON.stringify(round.risk),
            roundPayload: JSON.stringify(round),
          })),
          {
            bindDefs: {
              sessionId: { type: oracledb.STRING, maxSize: 80 },
              roundNumber: { type: oracledb.NUMBER },
              ruleVersion: { type: oracledb.STRING, maxSize: 32 },
              eventId: { type: oracledb.STRING, maxSize: 80 },
              actionId: { type: oracledb.STRING, maxSize: 80 },
              district: { type: oracledb.STRING, maxSize: 40 },
              beforeMetrics: { type: oracledb.CLOB },
              afterMetrics: { type: oracledb.CLOB },
              supplyBreakdown: { type: oracledb.CLOB },
              riskBreakdown: { type: oracledb.CLOB },
              roundPayload: { type: oracledb.CLOB },
            },
          },
        );
      }
    });
  }

  async deleteSession(sessionId: string): Promise<void> {
    await this.withTransaction(async (connection) => {
      await connection.execute('DELETE FROM game_sessions WHERE session_id = :sessionId', { sessionId });
    });
  }

  async recordEvent(event: AnonymousEvent): Promise<void> {
    await this.withTransaction(async (connection) => {
      await connection.execute(
        `INSERT INTO anonymous_events (session_id, event_name, round_number, crisis_event_id, action_id)
         VALUES (:sessionId, :eventName, :roundNumber, :crisisEventId, :actionId)`,
        {
          sessionId: event.sessionId,
          eventName: event.name,
          roundNumber: event.round ?? null,
          crisisEventId: event.eventId ?? null,
          actionId: event.actionId ?? null,
        },
      );
    });
  }

  async close(): Promise<void> {
    const pool = await this.poolPromise;
    await pool.close(10);
  }

  private async withConnection<T>(work: (connection: Connection) => Promise<T>): Promise<T> {
    const pool = await this.poolPromise;
    const connection = await pool.getConnection();
    try {
      return await work(connection);
    } finally {
      await connection.close();
    }
  }

  private async withTransaction(work: (connection: Connection) => Promise<void>): Promise<void> {
    await this.withConnection(async (connection) => {
      try {
        await work(connection);
        await connection.commit();
      } catch (error) {
        await connection.rollback();
        throw error;
      }
    });
  }
}
