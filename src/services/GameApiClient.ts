import type { GameState } from '../domain/models/types';
import type { AnonymousEvent } from './contracts';

export class GameApiClient {
  private queue: Promise<void> = Promise.resolve();

  constructor(private readonly baseUrl?: string) {}

  static fromEnvironment(): GameApiClient {
    const value = import.meta.env.VITE_API_BASE_URL?.trim();
    return new GameApiClient(value ? value.replace(/\/$/, '') : undefined);
  }

  get enabled(): boolean {
    return Boolean(this.baseUrl);
  }

  async loadSession(sessionId: string): Promise<GameState | undefined> {
    if (!this.baseUrl) return undefined;
    try {
      const response = await fetch(`${this.baseUrl}/game-sessions/${encodeURIComponent(sessionId)}`);
      if (response.status === 404) return undefined;
      if (!response.ok) throw new Error(`API request failed with ${response.status}`);
      return await response.json() as GameState;
    } catch (error: unknown) {
      console.warn('Remote persistence is unavailable; local save remains active.', error);
      return undefined;
    }
  }

  async health(): Promise<boolean> {
    if (!this.baseUrl) return false;
    try {
      const response = await fetch(`${this.baseUrl}/health`);
      return response.ok;
    } catch {
      return false;
    }
  }

  saveSession(state: GameState): void {
    this.enqueue(`/game-sessions/${encodeURIComponent(state.sessionId)}`, {
      method: 'PUT',
      body: JSON.stringify(state),
    });
  }

  deleteSession(sessionId: string): void {
    this.enqueue(`/game-sessions/${encodeURIComponent(sessionId)}`, { method: 'DELETE' });
  }

  recordEvent(event: AnonymousEvent): void {
    this.enqueue('/anonymous-events', {
      method: 'POST',
      body: JSON.stringify(event),
    });
  }

  private enqueue(path: string, init: RequestInit): void {
    if (!this.baseUrl) return;
    this.queue = this.queue
      .then(async () => {
        const response = await fetch(`${this.baseUrl}${path}`, {
          ...init,
          headers: { 'content-type': 'application/json', ...init.headers },
        });
        if (!response.ok) throw new Error(`API request failed with ${response.status}`);
      })
      .catch((error: unknown) => {
        console.warn('Remote persistence is unavailable; local save remains active.', error);
      });
  }
}
