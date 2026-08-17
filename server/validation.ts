import type { GameState, RoundHistoryItem } from '../src/domain/models/types';
import type { AnonymousEvent } from '../src/services/contracts';

const SESSION_ID = /^[A-Za-z0-9_-]{1,80}$/;
const LANGUAGES = new Set(['zh', 'en']);
const PHASES = new Set(['welcome', 'pretest', 'briefing', 'game', 'result']);
const DISTRICTS = new Set(['jiancaoping', 'xinghualing', 'yingze', 'wanbailin', 'xiaodian', 'jinyuan']);
const EVENT_NAMES = new Set(['session_started', 'quiz_completed', 'decision_confirmed', 'game_completed']);
const STATE_KEYS = new Set([
  'version', 'sessionId', 'language', 'consent', 'phase', 'round', 'maxRounds', 'rngState',
  'metrics', 'infrastructure', 'currentEventId', 'currentEventStartedAt', 'history', 'failures',
  'preTestAnswers', 'preTestScore', 'postTestAnswers', 'postTestScore',
]);

export class ValidationError extends Error {}

export function validateSessionId(value: string): string {
  if (!SESSION_ID.test(value)) throw new ValidationError('Invalid session ID.');
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isInteger(value: unknown, minimum = 0): value is number {
  return Number.isInteger(value) && Number(value) >= minimum;
}

function isShortString(value: unknown, maximum = 80): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= maximum;
}

function isRound(value: unknown): value is RoundHistoryItem {
  if (!isRecord(value)) return false;
  return isInteger(value.round, 1)
    && isShortString(value.eventId)
    && isShortString(value.actionId)
    && typeof value.district === 'string'
    && DISTRICTS.has(value.district)
    && isRecord(value.before)
    && isRecord(value.after)
    && isRecord(value.supply)
    && isRecord(value.risk)
    && isRecord(value.summary);
}

export function validateGameState(value: unknown, pathSessionId: string): GameState {
  validateSessionId(pathSessionId);
  if (!isRecord(value)) throw new ValidationError('Invalid game session.');
  if (Object.keys(value).some((key) => !STATE_KEYS.has(key))) throw new ValidationError('Unexpected game-state field.');
  if (value.version !== 1 || value.sessionId !== pathSessionId) throw new ValidationError('Session identity mismatch.');
  if (typeof value.language !== 'string' || !LANGUAGES.has(value.language)) throw new ValidationError('Invalid language.');
  if (typeof value.phase !== 'string' || !PHASES.has(value.phase)) throw new ValidationError('Invalid phase.');
  if (typeof value.consent !== 'boolean') throw new ValidationError('Invalid consent state.');
  if (!isInteger(value.round, 1) || !isInteger(value.maxRounds, 1) || value.round > value.maxRounds) {
    throw new ValidationError('Invalid round counters.');
  }
  if (!isInteger(value.failures) || !isRecord(value.metrics) || !isRecord(value.infrastructure)) {
    throw new ValidationError('Invalid state metrics.');
  }
  if (!Array.isArray(value.history) || !value.history.every(isRound)) throw new ValidationError('Invalid round history.');
  if (value.history.some((round, index) => round.round !== index + 1 || round.round > Number(value.maxRounds))) {
    throw new ValidationError('Round history must be sequential.');
  }
  return value as unknown as GameState;
}

export function validateAnonymousEvent(value: unknown): AnonymousEvent {
  if (!isRecord(value)) throw new ValidationError('Invalid event.');
  const allowed = new Set(['sessionId', 'name', 'round', 'eventId', 'actionId']);
  if (Object.keys(value).some((key) => !allowed.has(key))) throw new ValidationError('Unexpected event field.');
  if (typeof value.sessionId !== 'string') throw new ValidationError('Invalid session ID.');
  validateSessionId(value.sessionId);
  if (typeof value.name !== 'string' || !EVENT_NAMES.has(value.name)) throw new ValidationError('Invalid event name.');
  if (value.round !== undefined && !isInteger(value.round, 1)) throw new ValidationError('Invalid event round.');
  if (value.eventId !== undefined && !isShortString(value.eventId)) throw new ValidationError('Invalid crisis event ID.');
  if (value.actionId !== undefined && !isShortString(value.actionId)) throw new ValidationError('Invalid action ID.');
  return value as unknown as AnonymousEvent;
}
