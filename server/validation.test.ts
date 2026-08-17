import { describe, expect, it } from 'vitest';
import { GameEngine } from '../src/domain/engine/GameEngine';
import { validateAnonymousEvent, validateGameState } from './validation';

describe('API payload validation', () => {
  it('accepts the current game state contract', () => {
    const state = new GameEngine().createInitialState('eco-api-test', 'zh', true);
    expect(validateGameState(state, state.sessionId)).toBe(state);
  });

  it('rejects a mismatched session identity', () => {
    const state = new GameEngine().createInitialState('eco-api-test', 'zh', true);
    expect(() => validateGameState(state, 'eco-other')).toThrow('Session identity mismatch');
  });

  it('accepts only the anonymous event contract', () => {
    expect(validateAnonymousEvent({ sessionId: 'eco-api-test', name: 'session_started' })).toEqual({
      sessionId: 'eco-api-test',
      name: 'session_started',
    });
    expect(() => validateAnonymousEvent({ sessionId: 'eco-api-test', name: 'session_started', email: 'x@y.test' }))
      .toThrow('Unexpected event field');
  });
});
