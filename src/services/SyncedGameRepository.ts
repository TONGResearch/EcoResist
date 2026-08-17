import type { GameState } from '../domain/models/types';
import type { GameRepository } from './contracts';
import { GameApiClient } from './GameApiClient';
import { IndexedDbGameRepository } from './IndexedDbGameRepository';

export class SyncedGameRepository implements GameRepository {
  private lastSessionId?: string;

  constructor(
    private readonly api: GameApiClient,
    private readonly local: GameRepository = new IndexedDbGameRepository(),
  ) {}

  async load(): Promise<GameState | null> {
    const state = await this.local.load();
    this.lastSessionId = state?.sessionId;
    return state;
  }

  async save(state: GameState): Promise<void> {
    this.lastSessionId = state.sessionId;
    if (state.consent) this.api.saveSession(state);
    await this.local.save(state);
  }

  async clear(): Promise<void> {
    const sessionId = this.lastSessionId ?? (await this.local.load())?.sessionId;
    if (sessionId) this.api.deleteSession(sessionId);
    await this.local.clear();
    this.lastSessionId = undefined;
  }
}
