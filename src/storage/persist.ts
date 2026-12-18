/**
 * Armazenamento persistente (StorageManager). Pede ao navegador para não apagar os dados
 * automaticamente quando houver pouco espaço. Suporte varia (Safari 17+, Chrome, Firefox).
 */
export type PersistStatus = 'persisted' | 'best-effort' | 'unsupported';

export async function persistStatus(): Promise<PersistStatus> {
  const sm = globalThis.navigator?.storage;
  if (!sm || typeof sm.persisted !== 'function') return 'unsupported';
  try {
    return (await sm.persisted()) ? 'persisted' : 'best-effort';
  } catch {
    return 'unsupported';
  }
}

export async function requestPersistence(): Promise<PersistStatus> {
  const sm = globalThis.navigator?.storage;
  if (!sm || typeof sm.persist !== 'function') return 'unsupported';
  try {
    return (await sm.persist()) ? 'persisted' : 'best-effort';
  } catch {
    return 'unsupported';
  }
}
