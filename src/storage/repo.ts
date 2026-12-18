/**
 * Repositório: única porta de entrada para ler e gravar dados do app.
 * Toda gravação passa pela validação do domínio e acontece em uma transação.
 */
import type { Episode, Settings } from '../domain/types';
import { DEFAULT_SETTINGS } from '../domain/types';
import { parseEpisode, parseSettings } from '../domain/validation';
import {
  STORES,
  StorageError,
  openDatabase,
  requestToPromise,
  toStorageError,
  transactionDone,
} from './db';

export class ValidationError extends Error {
  constructor(readonly errors: string[]) {
    super(errors[0] ?? 'Dados inválidos.');
    this.name = 'ValidationError';
  }
}

export interface ImportPlan {
  mode: 'replace' | 'merge';
  /** Episódios a gravar (já validados). Em `replace`, é o conteúdo completo final. */
  put: Episode[];
  /** Ajustes a aplicar (somente no modo `replace`). */
  settings: Settings | null;
}

export interface LoadResult {
  episodes: Episode[];
  /** Registros do banco que não passaram na validação (mantidos intactos, não exibidos). */
  skipped: number;
}

const SETTINGS_KEY = 'app';

export class Repository {
  private constructor(private readonly db: IDBDatabase) {}

  static async open(factory?: IDBFactory): Promise<Repository> {
    return new Repository(await openDatabase(factory));
  }

  close(): void {
    this.db.close();
  }

  private tx(stores: string[], mode: IDBTransactionMode): IDBTransaction {
    try {
      return this.db.transaction(stores, mode);
    } catch (err) {
      throw toStorageError(err);
    }
  }

  async loadEpisodes(): Promise<LoadResult> {
    const tx = this.tx([STORES.episodes], 'readonly');
    const raw = await requestToPromise(tx.objectStore(STORES.episodes).getAll());
    const episodes: Episode[] = [];
    let skipped = 0;
    for (const r of raw) {
      const res = parseEpisode(r);
      if (res.ok) episodes.push(res.value);
      else skipped++;
    }
    return { episodes, skipped };
  }

  async getEpisode(id: string): Promise<Episode | null> {
    const tx = this.tx([STORES.episodes], 'readonly');
    const raw = await requestToPromise(tx.objectStore(STORES.episodes).get(id));
    if (raw === undefined) return null;
    const res = parseEpisode(raw);
    return res.ok ? res.value : null;
  }

  /** Valida e grava (insere ou atualiza). Atualiza `updatedAt`. */
  async saveEpisode(input: Episode, now: Date = new Date()): Promise<Episode> {
    const res = parseEpisode({ ...input, updatedAt: now.toISOString() });
    if (!res.ok) throw new ValidationError(res.errors);
    const tx = this.tx([STORES.episodes], 'readwrite');
    const done = transactionDone(tx);
    try {
      tx.objectStore(STORES.episodes).put(res.value);
    } catch (err) {
      tx.abort();
      await done.catch(() => undefined);
      throw toStorageError(err);
    }
    await done;
    return res.value;
  }

  async deleteEpisode(id: string): Promise<void> {
    const tx = this.tx([STORES.episodes], 'readwrite');
    const done = transactionDone(tx);
    tx.objectStore(STORES.episodes).delete(id);
    await done;
  }

  async getSettings(): Promise<Settings> {
    const tx = this.tx([STORES.settings], 'readonly');
    const row = (await requestToPromise(tx.objectStore(STORES.settings).get(SETTINGS_KEY))) as
      | { key: string; value: unknown }
      | undefined;
    if (!row) return { ...DEFAULT_SETTINGS };
    const res = parseSettings(row.value);
    return res.ok ? res.value : { ...DEFAULT_SETTINGS };
  }

  async saveSettings(settings: Settings): Promise<Settings> {
    const res = parseSettings(settings);
    if (!res.ok) throw new ValidationError(res.errors);
    const tx = this.tx([STORES.settings], 'readwrite');
    const done = transactionDone(tx);
    tx.objectStore(STORES.settings).put({ key: SETTINGS_KEY, value: res.value });
    await done;
    return res.value;
  }

  /**
   * Aplica uma importação em UMA transação (episódios + ajustes).
   * Se qualquer escrita falhar, a transação é abortada e o banco fica exatamente como estava.
   */
  async applyImport(plan: ImportPlan): Promise<void> {
    const tx = this.tx([STORES.episodes, STORES.settings], 'readwrite');
    const done = transactionDone(tx);
    try {
      const store = tx.objectStore(STORES.episodes);
      if (plan.mode === 'replace') store.clear();
      for (const e of plan.put) store.put(e);
      if (plan.mode === 'replace' && plan.settings) {
        tx.objectStore(STORES.settings).put({ key: SETTINGS_KEY, value: plan.settings });
      }
    } catch (err) {
      try {
        tx.abort();
      } catch {
        /* já abortada */
      }
      await done.catch(() => undefined);
      throw toStorageError(err);
    }
    await done;
  }

  /** Remove todos os episódios e restaura os ajustes padrão. */
  async clearAll(): Promise<void> {
    const tx = this.tx([STORES.episodes, STORES.settings], 'readwrite');
    const done = transactionDone(tx);
    tx.objectStore(STORES.episodes).clear();
    tx.objectStore(STORES.settings).clear();
    await done;
  }
}

export { StorageError };
