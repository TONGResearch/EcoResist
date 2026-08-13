import type { GameState } from '../domain/models/types';
import type { GameRepository } from './contracts';

const STORAGE_KEY = 'ecoresist-taiyuan-save-v1';

export class LocalGameRepository implements GameRepository {
  load(): GameState | null {
    try {
      const serialized = localStorage.getItem(STORAGE_KEY);
      if (!serialized) return null;
      const state = JSON.parse(serialized) as GameState;
      return state.version === 1 ? state : null;
    } catch {
      return null;
    }
  }

  save(state: GameState): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // A private or quota-limited browser can still play without persistence.
    }
  }

  clear(): void {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage access failures during reset.
    }
  }
}
