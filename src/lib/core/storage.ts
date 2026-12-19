import {
  DEFAULT_GAME_RULES,
  DEFAULT_GLOBAL_SETTINGS,
  type BackupPayload,
  type GameId,
  type GameRulesMap,
  type GameSave,
  type GameStatsEntry,
  type GlobalSettings
} from './types';
import { getRuleKeyAndLabel } from './games';

const DB_NAME = 'pocket-classics-db';
const DB_VERSION = 1;

const STORE_KV = 'kv';
const STORE_SAVES = 'saves';
const STORE_STATS = 'stats';

export function toPlain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

class StorageManager {
  private dbPromise: Promise<IDBDatabase> | null = null;
  private memoryKv = new Map<string, unknown>();
  private memorySaves = new Map<GameId, GameSave>();
  private memoryStats = new Map<string, GameStatsEntry>();

  private get hasIndexedDB(): boolean {
    return typeof indexedDB !== 'undefined';
  }

  async init(): Promise<void> {
    if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) {
      navigator.storage.persist().catch(() => {});
    }
    if (this.hasIndexedDB) {
      await this.getDb();
    }
  }

  private getDb(): Promise<IDBDatabase> {
    if (!this.dbPromise) {
      this.dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_KV)) {
            db.createObjectStore(STORE_KV);
          }
          if (!db.objectStoreNames.contains(STORE_SAVES)) {
            db.createObjectStore(STORE_SAVES, { keyPath: 'gameId' });
          }
          if (!db.objectStoreNames.contains(STORE_STATS)) {
            db.createObjectStore(STORE_STATS, { keyPath: 'key' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    return this.dbPromise;
  }

  private async kvGet<T>(key: string): Promise<T | undefined> {
    if (!this.hasIndexedDB) return this.memoryKv.get(key) as T | undefined;
    const db = await this.getDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readonly');
      const req = tx.objectStore(STORE_KV).get(key);
      req.onsuccess = () => resolve(req.result as T | undefined);
      req.onerror = () => reject(req.error);
    });
  }

  private async kvSet(key: string, value: unknown): Promise<void> {
    const plain = toPlain(value);
    if (!this.hasIndexedDB) {
      this.memoryKv.set(key, plain);
      return;
    }
    const db = await this.getDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readwrite');
      tx.objectStore(STORE_KV).put(plain, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async getGlobalSettings(): Promise<GlobalSettings> {
    const saved = await this.kvGet<Partial<GlobalSettings>>('globalSettings');
    return { ...DEFAULT_GLOBAL_SETTINGS, ...(saved ?? {}) };
  }

  async saveGlobalSettings(settings: GlobalSettings): Promise<void> {
    await this.kvSet('globalSettings', settings);
  }

  async getGameRules(): Promise<GameRulesMap> {
    const saved = await this.kvGet<Partial<GameRulesMap>>('gameRules');
    const merged = toPlain(DEFAULT_GAME_RULES);
    if (saved) {
      for (const key of Object.keys(DEFAULT_GAME_RULES) as GameId[]) {
        if (saved[key]) {
          (merged as unknown as Record<string, unknown>)[key] = {
            ...DEFAULT_GAME_RULES[key],
            ...(saved[key] as object)
          };
        }
      }
    }
    return merged;
  }

  async saveGameRules(rules: GameRulesMap): Promise<void> {
    await this.kvSet('gameRules', rules);
  }

  async getSave<TRules = unknown, TMove = unknown>(
    gameId: GameId
  ): Promise<GameSave<TRules, TMove> | null> {
    if (!this.hasIndexedDB) {
      const v = this.memorySaves.get(gameId);
      return v ? (toPlain(v) as GameSave<TRules, TMove>) : null;
    }
    const db = await this.getDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_SAVES, 'readonly');
      const req = tx.objectStore(STORE_SAVES).get(gameId);
      req.onsuccess = () => resolve((req.result as GameSave<TRules, TMove> | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  }

  async getAllSaves(): Promise<Partial<Record<GameId, GameSave>>> {
    if (!this.hasIndexedDB) {
      const out: Partial<Record<GameId, GameSave>> = {};
      for (const [k, v] of this.memorySaves.entries()) {
        out[k] = toPlain(v);
      }
      return out;
    }
    const db = await this.getDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_SAVES, 'readonly');
      const req = tx.objectStore(STORE_SAVES).getAll();
      req.onsuccess = () => {
        const out: Partial<Record<GameId, GameSave>> = {};
        for (const item of req.result as GameSave[]) {
          out[item.gameId] = item;
        }
        resolve(out);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async putSave(save: GameSave): Promise<void> {
    const cloned = toPlain(save);
    if (!this.hasIndexedDB) {
      this.memorySaves.set(cloned.gameId, cloned);
      return;
    }
    const db = await this.getDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_SAVES, 'readwrite');
      tx.objectStore(STORE_SAVES).put(cloned);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async deleteSave(gameId: GameId): Promise<void> {
    if (!this.hasIndexedDB) {
      this.memorySaves.delete(gameId);
      return;
    }
    const db = await this.getDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_SAVES, 'readwrite');
      tx.objectStore(STORE_SAVES).delete(gameId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async getAllStats(): Promise<Record<string, GameStatsEntry>> {
    if (!this.hasIndexedDB) {
      const out: Record<string, GameStatsEntry> = {};
      for (const [k, v] of this.memoryStats.entries()) {
        out[k] = toPlain(v);
      }
      return out;
    }
    const db = await this.getDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_STATS, 'readonly');
      const req = tx.objectStore(STORE_STATS).getAll();
      req.onsuccess = () => {
        const out: Record<string, GameStatsEntry> = {};
        for (const item of req.result as GameStatsEntry[]) {
          out[item.key] = item;
        }
        resolve(out);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async recordGameResult<K extends GameId>(
    gameId: K,
    rules: GameRulesMap[K],
    outcome: 'won' | 'lost' | 'abandoned',
    elapsedMs: number,
    moveCount: number
  ): Promise<GameStatsEntry> {
    const { key: ruleKey, label: ruleLabel } = getRuleKeyAndLabel(gameId, rules);
    const fullKey = `${gameId}:${ruleKey}`;
    const all = await this.getAllStats();
    const existing: GameStatsEntry = all[fullKey] ?? {
      key: fullKey,
      gameId,
      ruleKey,
      ruleLabel,
      played: 0,
      won: 0,
      bestTimeMs: null,
      fewestMoves: null,
      currentStreak: 0,
      bestStreak: 0
    };

    existing.played += 1;
    if (outcome === 'won') {
      existing.won += 1;
      existing.currentStreak += 1;
      if (existing.currentStreak > existing.bestStreak) {
        existing.bestStreak = existing.currentStreak;
      }
      if (existing.bestTimeMs === null || elapsedMs < existing.bestTimeMs) {
        existing.bestTimeMs = elapsedMs;
      }
      if (existing.fewestMoves === null || moveCount < existing.fewestMoves) {
        existing.fewestMoves = moveCount;
      }
    } else {
      existing.currentStreak = 0;
    }

    await this.putStat(existing);
    return existing;
  }

  private async putStat(entry: GameStatsEntry): Promise<void> {
    const cloned = toPlain(entry);
    if (!this.hasIndexedDB) {
      this.memoryStats.set(cloned.key, cloned);
      return;
    }
    const db = await this.getDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_STATS, 'readwrite');
      tx.objectStore(STORE_STATS).put(cloned);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async exportBackup(): Promise<BackupPayload> {
    const [globalSettings, gameRules, saves, stats] = await Promise.all([
      this.getGlobalSettings(),
      this.getGameRules(),
      this.getAllSaves(),
      this.getAllStats()
    ]);
    return {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      globalSettings,
      gameRules,
      saves,
      stats
    };
  }

  async importBackup(payload: BackupPayload): Promise<void> {
    if (!payload || payload.schemaVersion !== 1) {
      throw new Error('Unsupported backup format');
    }
    await this.saveGlobalSettings({
      ...DEFAULT_GLOBAL_SETTINGS,
      ...(payload.globalSettings ?? {})
    });

    const mergedRules = toPlain(DEFAULT_GAME_RULES);
    if (payload.gameRules) {
      for (const key of Object.keys(DEFAULT_GAME_RULES) as GameId[]) {
        if (payload.gameRules[key]) {
          (mergedRules as unknown as Record<string, unknown>)[key] = {
            ...DEFAULT_GAME_RULES[key],
            ...(payload.gameRules[key] as object)
          };
        }
      }
    }
    await this.saveGameRules(mergedRules);

    if (this.hasIndexedDB) {
      const db = await this.getDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction([STORE_SAVES, STORE_STATS], 'readwrite');
        const saveStore = tx.objectStore(STORE_SAVES);
        const statStore = tx.objectStore(STORE_STATS);
        saveStore.clear();
        statStore.clear();
        for (const save of Object.values(payload.saves ?? {})) {
          if (save) saveStore.put(toPlain(save));
        }
        for (const stat of Object.values(payload.stats ?? {})) {
          if (stat) statStore.put(toPlain(stat));
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } else {
      this.memorySaves.clear();
      this.memoryStats.clear();
      for (const save of Object.values(payload.saves ?? {})) {
        if (save) this.memorySaves.set(save.gameId, toPlain(save));
      }
      for (const stat of Object.values(payload.stats ?? {})) {
        if (stat) this.memoryStats.set(stat.key, toPlain(stat));
      }
    }
  }
}

export const storage = new StorageManager();
