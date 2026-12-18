/**
 * Planejamento de importação (sem tocar no banco).
 */
import { fingerprint } from '../domain/episode';
import type { Episode, Settings } from '../domain/types';
import type { ImportPlan } from '../storage/repo';

export interface MergeSummary {
  /** Registros novos que serão adicionados. */
  added: number;
  /** Registros existentes (mesmo id) que serão atualizados pela versão mais recente do backup. */
  updated: number;
  /** Registros ignorados por já existirem iguais ou mais recentes no aparelho. */
  skipped: number;
}

export function planMerge(existing: readonly Episode[], incoming: readonly Episode[]): { plan: ImportPlan; summary: MergeSummary } {
  const byId = new Map(existing.map((e) => [e.id, e]));
  const prints = new Set(existing.map(fingerprint));
  const put: Episode[] = [];
  let added = 0;
  let updated = 0;
  let skipped = 0;

  for (const inc of incoming) {
    const local = byId.get(inc.id);
    if (local) {
      // Compara instantes, não texto: "12:00+05:00" é mais ANTIGO que "10:00Z" (QA-08).
      if (Date.parse(inc.updatedAt) > Date.parse(local.updatedAt) && fingerprintFull(inc) !== fingerprintFull(local)) {
        put.push(inc);
        updated++;
      } else {
        skipped++;
      }
      continue;
    }
    const fp = fingerprint(inc);
    if (prints.has(fp)) {
      skipped++;
      continue;
    }
    prints.add(fp);
    byId.set(inc.id, inc);
    put.push(inc);
    added++;
  }

  return { plan: { mode: 'merge', put, settings: null }, summary: { added, updated, skipped } };
}

export function planReplace(incoming: readonly Episode[], settings: Settings | null, current: Settings): ImportPlan {
  return {
    mode: 'replace',
    put: [...incoming],
    // O tema vem do backup; a data do último backup local é preservada.
    settings: settings ? { ...settings, lastBackupAt: current.lastBackupAt } : null,
  };
}

/** Comparação de conteúdo completo, ignorando metadados de criação/atualização. */
function fingerprintFull(e: Episode): string {
  const { createdAt: _c, updatedAt: _u, ...rest } = e;
  return JSON.stringify(rest);
}
