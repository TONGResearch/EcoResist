import type { GameState } from '../domain/models/types';
import type { GameRepository } from './contracts';

const STORAGE_KEY = 'ecoresist-taiyuan-save-v1';

export class LocalGameRepository implements GameRepository {
  async load(): Promise<GameState | null> {
    try {
      const serialized = localStorage.getItem(STORAGE_KEY);
      if (!serialized) return null;
      const state = JSON.parse(serialized) as GameState;
      return state.version === 1 ? state : null;
    } catch {
      return null;
    }
  }

  async save(state: GameState): Promise<void> {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // A private or quota-limited browser can still play without persistence.
    }
  }

  async clear(): Promise<void> {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage access failures during reset.
    }
  }
}
