/**
 * Acesso de baixo nível ao IndexedDB, com versionamento de esquema.
 *
 * Histórico de versões do banco (DB_VERSION):
 *   1 — stores `episodes` (keyPath id, índice startAt), `settings` e `meta`.
 * Para evoluir: incremente DB_VERSION e adicione um bloco `if (oldVersion < N)` em
 * `upgrade`, sem alterar os blocos anteriores.
 */

export const DB_NAME = 'headache-tracker';
export const DB_VERSION = 1;
/** Versão do modelo de dados dos registros (igual à `schemaVersion` do backup). */
export const DATA_SCHEMA_VERSION = 1;

export const STORES = {
  episodes: 'episodes',
  settings: 'settings',
  meta: 'meta',
} as const;

export class StorageError extends Error {
  constructor(
    message: string,
    readonly code: 'unavailable' | 'blocked' | 'quota' | 'transaction' | 'version',
    override readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'StorageError';
  }
}

function upgrade(db: IDBDatabase, oldVersion: number, tx: IDBTransaction): void {
  if (oldVersion < 1) {
    const episodes = db.createObjectStore(STORES.episodes, { keyPath: 'id' });
    episodes.createIndex('startAt', 'startAt', { unique: false });
    db.createObjectStore(STORES.settings, { keyPath: 'key' });
    const meta = db.createObjectStore(STORES.meta, { keyPath: 'key' });
    meta.put({ key: 'schemaVersion', value: DATA_SCHEMA_VERSION });
  }
  void tx;
}

export function openDatabase(factory: IDBFactory | undefined = globalThis.indexedDB): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!factory) {
      reject(new StorageError('Este navegador não oferece armazenamento local (IndexedDB).', 'unavailable'));
      return;
    }
    let req: IDBOpenDBRequest;
    try {
      req = factory.open(DB_NAME, DB_VERSION);
    } catch (err) {
      reject(new StorageError('Não foi possível abrir o armazenamento local.', 'unavailable', err));
      return;
    }
    req.onupgradeneeded = (ev) => {
      upgrade(req.result, ev.oldVersion, req.transaction!);
    };
    req.onsuccess = () => {
      const db = req.result;
      // Outra aba abriu uma versão mais nova: fecha para não bloquear a migração.
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onblocked = () =>
      reject(new StorageError('Feche outras abas do app e tente novamente.', 'blocked'));
    req.onerror = () => {
      const err = req.error;
      if (err?.name === 'VersionError') {
        reject(new StorageError('Os dados foram criados por uma versão mais nova do app. Atualize a página.', 'version', err));
      } else {
        reject(new StorageError('Não foi possível abrir o armazenamento local.', 'unavailable', err));
      }
    };
  });
}

export function requestToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Resolve quando a transação é confirmada; rejeita se for abortada ou falhar. */
export function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(toStorageError(tx.error));
    tx.onerror = () => {
      /* o evento abort é disparado em seguida */
    };
  });
}

export function toStorageError(err: unknown): StorageError {
  if (err instanceof StorageError) return err;
  const name = (err as { name?: string } | null)?.name;
  if (name === 'QuotaExceededError') {
    return new StorageError('Sem espaço de armazenamento no aparelho.', 'quota', err);
  }
  return new StorageError('A operação de armazenamento falhou. Nenhuma alteração foi feita.', 'transaction', err);
}
