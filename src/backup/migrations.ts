/**
 * Migrações do arquivo de backup entre versões do esquema.
 *
 * Cada entrada `N` transforma um backup da versão N na versão N+1. Para criar a versão 2:
 *   1. incremente DATA_SCHEMA_VERSION (src/storage/db.ts) e ajuste o IndexedDB;
 *   2. adicione MIGRATIONS[1] = (data) => ({ ...data, schemaVersion: 2, ... });
 *   3. documente em docs/BACKUP_FORMAT.md e cubra com testes.
 * Migrações recebem e devolvem objetos simples (já passados por JSON.parse) e nunca
 * executam código vindo do arquivo.
 */
import { CURRENT_SCHEMA_VERSION } from './format';

export type RawBackup = Record<string, unknown>;
export type Migration = (data: RawBackup) => RawBackup;

export const MIGRATIONS: Readonly<Record<number, Migration>> = Object.freeze({});

export function migrateBackup(
  data: RawBackup,
  fromVersion: number,
  target: number = CURRENT_SCHEMA_VERSION,
  registry: Readonly<Record<number, Migration>> = MIGRATIONS,
): RawBackup {
  let current = data;
  for (let v = fromVersion; v < target; v++) {
    const step = registry[v];
    if (!step) throw new Error(`Não há migração da versão ${v} para ${v + 1}.`);
    current = step(current);
  }
  return current;
}
