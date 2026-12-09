import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GameState } from '../src/domain/models/types';
import { GameApiClient } from '../src/services/GameApiClient';

describe('GameApiClient', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('loads a session from the configured backend API', async () => {
    const state = { sessionId: 'oracle-session' } as GameState;
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(state), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }));
    vi.stubGlobal('fetch', fetchMock);

    const client = new GameApiClient('https://api.example.test/api');

    await expect(client.loadSession('oracle-session')).resolves.toEqual(state);
    expect(fetchMock).toHaveBeenCalledWith('https://api.example.test/api/game-sessions/oracle-session');
  });

  it('keeps local persistence usable when the remote API is unavailable', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));

    const client = new GameApiClient('https://api.example.test/api');

    await expect(client.loadSession('offline-session')).resolves.toBeUndefined();
  });
});
