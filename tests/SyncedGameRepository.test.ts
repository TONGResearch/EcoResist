import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameEngine } from '../src/domain/engine/GameEngine';
import type { GameState } from '../src/domain/models/types';
import type { GameRepository } from '../src/services/contracts';
import { GameApiClient } from '../src/services/GameApiClient';
import { SyncedGameRepository } from '../src/services/SyncedGameRepository';

class MemoryRepository implements GameRepository {
  constructor(public state: GameState | null) {}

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

describe('SyncedGameRepository', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('refreshes a consented local session from the API when available', async () => {
    const localState = new GameEngine().createInitialState('oracle-sync', 'en', true);
    const remoteState = { ...localState, failures: 1 };
    const local = new MemoryRepository(localState);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(remoteState), { status: 200 })));

    const repository = new SyncedGameRepository(new GameApiClient('https://api.example.test/api'), local);

    await expect(repository.load()).resolves.toMatchObject({ sessionId: 'oracle-sync', failures: 1 });
    expect(local.state).toMatchObject({ sessionId: 'oracle-sync', failures: 1 });
  });
});
