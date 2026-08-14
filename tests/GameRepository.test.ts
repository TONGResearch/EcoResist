import { describe, expect, it } from 'vitest';
import { GameEngine } from '../src/domain/engine/GameEngine';
import type { GameState } from '../src/domain/models/types';
import type { GameRepository } from '../src/services/contracts';
import { IndexedDbGameRepository } from '../src/services/IndexedDbGameRepository';

class MemoryRepository implements GameRepository {
  state: GameState | null = null;

  async load(): Promise<GameState | null> {
    return this.state;
  }

  async save(state: GameState): Promise<void> {
    this.state = state;
  }

  async clear(): Promise<void> {
    this.state = null;
  }
}

describe('IndexedDbGameRepository', () => {
  it('keeps the game playable when IndexedDB is unavailable', async () => {
    const fallback = new MemoryRepository();
    const repository = new IndexedDbGameRepository(undefined, fallback);
    const state = new GameEngine().createInitialState('database-fallback', 'zh', true);

    await repository.save(state);
    expect(await repository.load()).toEqual(state);
    await repository.clear();
    expect(await repository.load()).toBeNull();
  });
});
