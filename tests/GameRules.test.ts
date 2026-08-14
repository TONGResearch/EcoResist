import { describe, expect, it } from 'vitest';
import { GameEngine } from '../src/domain/engine/GameEngine';
import { calculateRound, DEFAULT_GAME_RULES } from '../src/domain/engine/GameRules';

describe('GameRules', () => {
  it('calculates the same result for the same state and inputs', () => {
    const engine = new GameEngine();
    const state = {
      ...engine.createInitialState('rules-deterministic', 'zh', true),
      phase: 'game' as const,
      currentEventId: 'flood',
    };
    const event = engine.getEvent('flood')!;
    const action = event.actions.find((candidate) => candidate.id === 'flood-inspection')!;

    const first = calculateRound(state, event, action, 30);
    const second = calculateRound(state, event, action, 30);

    expect(second).toEqual(first);
    expect(first.infrastructure.storageCharge).toBeLessThanOrEqual(
      first.infrastructure.storageCapacity,
    );
  });

  it('applies versioned rule parameters instead of hidden engine constants', () => {
    const engine = new GameEngine();
    const state = engine.createInitialState('rules-config', 'en', true);
    const event = engine.getEvent('grid-overload')!;
    const action = event.actions.find((candidate) => candidate.id === 'grid-pricing')!;
    const baseline = calculateRound(state, event, action, 0);
    const higherRevenue = calculateRound(state, event, action, 0, {
      ...DEFAULT_GAME_RULES,
      municipalRevenue: DEFAULT_GAME_RULES.municipalRevenue + 5,
    });

    expect(higherRevenue.metrics.budget - baseline.metrics.budget).toBe(5);
  });
});
