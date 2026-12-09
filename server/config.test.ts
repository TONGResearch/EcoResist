import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from './config';

describe('server configuration', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('prefers the hosting platform PORT and allows the deployed frontend origin', () => {
    vi.stubEnv('ORACLE_USER', 'ecoresist_app');
    vi.stubEnv('ORACLE_PASSWORD', 'not-a-real-secret');
    vi.stubEnv('ORACLE_CONNECT_STRING', '127.0.0.1:1521/FREEPDB1');
    vi.stubEnv('PORT', '10000');
    vi.stubEnv('API_PORT', '3001');
    vi.stubEnv('CORS_ORIGINS', 'https://tz90561593-a11y.github.io');

    const config = loadConfig();

    expect(config.port).toBe(10000);
    expect(config.oracle.connectString).toBe('127.0.0.1:1521/FREEPDB1');
    expect(config.corsOrigins.has('https://tz90561593-a11y.github.io')).toBe(true);
  });

  it('keeps API_PORT as the local fallback', () => {
    vi.stubEnv('ORACLE_USER', 'ecoresist_app');
    vi.stubEnv('ORACLE_PASSWORD', 'not-a-real-secret');
    vi.stubEnv('ORACLE_CONNECT_STRING', '127.0.0.1:1521/FREEPDB1');
    vi.stubEnv('PORT', '');
    vi.stubEnv('API_PORT', '3001');

    expect(loadConfig().port).toBe(3001);
  });

  it('does not start without all backend-only Oracle settings', () => {
    vi.stubEnv('ORACLE_USER', 'ecoresist_app');
    vi.stubEnv('ORACLE_PASSWORD', '');
    vi.stubEnv('ORACLE_CONNECT_STRING', '127.0.0.1:1521/FREEPDB1');

    expect(() => loadConfig()).toThrow('ORACLE_PASSWORD is required');
  });
});
