import type { GameState, RoundHistoryItem } from '../domain/models/types';
import { DEFAULT_GAME_RULES } from '../domain/engine/GameRules';
import type { GameRepository } from './contracts';
import { LocalGameRepository } from './LocalGameRepository';

export const GAME_DATABASE_NAME = 'ecoresist-taiyuan';
export const GAME_DATABASE_VERSION = 1;
export const GAME_RULE_VERSION = DEFAULT_GAME_RULES.version;

const SESSION_STORE = 'sessions';
const ROUND_STORE = 'rounds';
const META_STORE = 'metadata';
const ACTIVE_SESSION_KEY = 'active-session';
const RULE_VERSION_KEY = 'rule-version';
const LEGACY_STORAGE_KEY = 'ecoresist-taiyuan-save-v1';

interface SessionRecord {
  sessionId: string;
  state: GameState;
  ruleVersion: string;
  updatedAt: number;
}

interface RoundRecord {
  id: string;
  sessionId: string;
  round: number;
  ruleVersion: string;
  item: RoundHistoryItem;
}

interface MetadataRecord {
  key: string;
  value: string;
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed.'));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB transaction aborted.'));
    transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB transaction failed.'));
  });
}

/**
 * Browser database for durable game sessions. The localStorage repository is
 * retained only as a compatibility fallback for private or restricted modes.
 */
export class IndexedDbGameRepository implements GameRepository {
  private database?: Promise<IDBDatabase>;

  constructor(
    private readonly indexedDb: IDBFactory | undefined = globalThis.indexedDB,
    private readonly fallback: GameRepository = new LocalGameRepository(),
  ) {}

  async load(): Promise<GameState | null> {
    if (!this.indexedDb) return this.fallback.load();

    try {
      const database = await this.open();
      const transaction = database.transaction([META_STORE, SESSION_STORE], 'readonly');
      const completed = transactionDone(transaction);
      const metadata = await requestResult(
        transaction.objectStore(META_STORE).get(ACTIVE_SESSION_KEY) as IDBRequest<MetadataRecord | undefined>,
      );
      if (metadata) {
        const session = await requestResult(
          transaction.objectStore(SESSION_STORE).get(metadata.value) as IDBRequest<SessionRecord | undefined>,
        );
        await completed;
        if (session?.state.version === 1) return session.state;
      } else {
        await completed;
      }

      return this.migrateLegacySave();
    } catch {
      return this.fallback.load();
    }
  }

  async save(state: GameState): Promise<void> {
    if (!this.indexedDb) return this.fallback.save(state);

    try {
      const database = await this.open();
      const transaction = database.transaction([SESSION_STORE, ROUND_STORE, META_STORE], 'readwrite');
      const completed = transactionDone(transaction);
      transaction.objectStore(SESSION_STORE).put({
        sessionId: state.sessionId,
        state,
        ruleVersion: GAME_RULE_VERSION,
        updatedAt: Date.now(),
      } satisfies SessionRecord);
      const roundStore = transaction.objectStore(ROUND_STORE);
      for (const item of state.history) {
        roundStore.put({
          id: `${state.sessionId}:${item.round}`,
          sessionId: state.sessionId,
          round: item.round,
          ruleVersion: GAME_RULE_VERSION,
          item,
        } satisfies RoundRecord);
      }
      transaction.objectStore(META_STORE).put({
        key: ACTIVE_SESSION_KEY,
        value: state.sessionId,
      } satisfies MetadataRecord);
      transaction.objectStore(META_STORE).put({
        key: RULE_VERSION_KEY,
        value: GAME_RULE_VERSION,
      } satisfies MetadataRecord);
      await completed;
    } catch {
      await this.fallback.save(state);
    }
  }

  async clear(): Promise<void> {
    if (!this.indexedDb) return this.fallback.clear();

    try {
      const database = await this.open();
      const transaction = database.transaction([SESSION_STORE, ROUND_STORE, META_STORE], 'readwrite');
      const completed = transactionDone(transaction);
      transaction.objectStore(SESSION_STORE).clear();
      transaction.objectStore(ROUND_STORE).clear();
      transaction.objectStore(META_STORE).clear();
      await completed;
      await this.fallback.clear();
    } catch {
      await this.fallback.clear();
    }
  }

  private open(): Promise<IDBDatabase> {
    if (this.database) return this.database;
    if (!this.indexedDb) return Promise.reject(new Error('IndexedDB is not available.'));

    this.database = new Promise((resolve, reject) => {
      const request = this.indexedDb!.open(GAME_DATABASE_NAME, GAME_DATABASE_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(SESSION_STORE)) {
          const sessions = database.createObjectStore(SESSION_STORE, { keyPath: 'sessionId' });
          sessions.createIndex('updatedAt', 'updatedAt');
        }
        if (!database.objectStoreNames.contains(ROUND_STORE)) {
          const rounds = database.createObjectStore(ROUND_STORE, { keyPath: 'id' });
          rounds.createIndex('sessionId', 'sessionId');
        }
        if (!database.objectStoreNames.contains(META_STORE)) {
          database.createObjectStore(META_STORE, { keyPath: 'key' });
        }
      };
      request.onsuccess = () => {
        request.result.onversionchange = () => request.result.close();
        resolve(request.result);
      };
      request.onerror = () => {
        this.database = undefined;
        reject(request.error ?? new Error('Unable to open game database.'));
      };
      request.onblocked = () => {
        this.database = undefined;
        reject(new Error('Game database upgrade is blocked by another tab.'));
      };
    });
    return this.database;
  }

  private async migrateLegacySave(): Promise<GameState | null> {
    const state = await this.fallback.load();
    if (!state) return null;
    await this.save(state);
    try {
      localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
      // A migrated save can remain duplicated when storage is restricted.
    }
    return state;
  }
}
