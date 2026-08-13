import { describe, expect, it } from 'vitest';
import { GameEngine } from '../src/domain/engine/GameEngine';
import { getDecisionTiming, simulateDistricts } from '../src/domain/engine/DistrictSimulation';

describe('GameEngine', () => {
  it('creates a bounded, versioned initial state', () => {
    const engine = new GameEngine();
    const state = engine.createInitialState('eco-test', 'zh', true);

    expect(state.version).toBe(1);
    expect(state.maxRounds).toBe(8);
    expect(state.metrics.stability).toBeGreaterThan(0);
    expect(state.infrastructure.storageCharge).toBeLessThanOrEqual(
      state.infrastructure.storageCapacity,
    );
  });

  it('selects a crisis and resolves an available action', () => {
    const engine = new GameEngine();
    let state = engine.createInitialState('eco-deterministic', 'en', true);
    state = engine.prepareNextRound({ ...state, phase: 'game' });
    const event = engine.getEvent(state.currentEventId);

    expect(event).toBeDefined();
    const action = event?.actions.find((candidate) =>
      candidate.isAvailable(state.metrics.budget, state.infrastructure),
    );
    expect(action).toBeDefined();

    const result = engine.resolveRound(state, action?.id ?? '');
    expect(result.state.history).toHaveLength(1);
    expect(result.historyItem.supply.demand).toBeGreaterThan(0);
    expect(result.historyItem.risk.preparedness).toBeGreaterThanOrEqual(0);
    expect(result.state.metrics.stability).toBeGreaterThanOrEqual(0);
    expect(result.state.metrics.stability).toBeLessThanOrEqual(100);
  });

  it('makes field verification improve preparedness and action fit', () => {
    const engine = new GameEngine();
    const base = engine.createInitialState('eco-flood', 'zh', true);
    const floodState = { ...base, phase: 'game' as const, currentEventId: 'flood' };
    const result = engine.resolveRound(floodState, 'flood-inspection');

    expect(result.state.infrastructure.fieldVerification).toBeGreaterThan(
      base.infrastructure.fieldVerification,
    );
    expect(result.historyItem.risk.actionFit).toBeGreaterThan(0.8);
  });

  it('classifies severe fiscal collapse as unstable', () => {
    const engine = new GameEngine();
    const state = engine.createInitialState('eco-outcome', 'zh', true);
    state.metrics.budget = -20;
    expect(engine.evaluateOutcome(state).id).toBe('unstable');
  });

  it('adds recurring municipal revenue to keep the full campaign viable', () => {
    const engine = new GameEngine();
    const state = engine.createInitialState('eco-revenue', 'zh', true);
    const result = engine.resolveRound(
      { ...state, phase: 'game', currentEventId: 'grid-overload' },
      'grid-pricing',
    );

    expect(result.deltas.budget).toBeGreaterThan(-20);
  });

  it('allows limited emergency credit but blocks actions beyond the credit line', () => {
    const engine = new GameEngine();
    const state = engine.createInitialState('eco-credit', 'zh', true);
    const event = engine.getEvent('cold-snap');
    const action = event?.actions[0];
    expect(action?.isAvailable(-10, state.infrastructure)).toBe(true);
    expect(action?.isAvailable(-30, state.infrastructure)).toBe(false);
  });

  it('runs all six districts in parallel and escalates the incident district over time', () => {
    const engine = new GameEngine();
    const startedAt = 1_000_000;
    const state = {
      ...engine.createInitialState('eco-realtime', 'zh', true),
      phase: 'game' as const,
      currentEventId: 'flood',
      currentEventStartedAt: startedAt,
    };
    const event = engine.getEvent('flood');
    expect(event).toBeDefined();
    const early = simulateDistricts(state, event!, startedAt + 5_000);
    const late = simulateDistricts(state, event!, startedAt + 85_000);

    expect(early).toHaveLength(6);
    expect(late.find((district) => district.districtId === 'yingze')?.risk).toBeGreaterThan(
      early.find((district) => district.districtId === 'yingze')?.risk ?? 0,
    );
    expect(late.every((district) => district.power > 0 && district.demand > 0)).toBe(true);
  });

  it('turns elapsed response time into additional round impact', () => {
    const engine = new GameEngine();
    const base = engine.createInitialState('eco-delay', 'zh', true);
    const floodState = { ...base, phase: 'game' as const, currentEventId: 'flood' };
    const immediate = engine.resolveRound(floodState, 'flood-inspection', 0);
    const delayed = engine.resolveRound(floodState, 'flood-inspection', 90);

    expect(delayed.historyItem.risk.realizedLoss).toBeGreaterThan(immediate.historyItem.risk.realizedLoss);
    expect(delayed.state.metrics.budget).toBeLessThan(immediate.state.metrics.budget);
    expect(getDecisionTiming(0, 90_000).overdueSeconds).toBe(30);
  });
});
