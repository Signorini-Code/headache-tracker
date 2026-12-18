import { toLocalDate } from '../domain/datetime';
import { sortByStartDesc } from '../domain/episode';
import type { Episode, Settings } from '../domain/types';
import {
  APP_NAME,
  APP_VERSION,
  BACKUP_DESCRIPTION,
  BACKUP_FORMAT_ID,
  CURRENT_SCHEMA_VERSION,
  MAX_BACKUP_BYTES,
} from './format';

export interface BackupFile {
  format: typeof BACKUP_FORMAT_ID;
  schemaVersion: number;
  exportedAt: string;
  app: { name: string; version: string };
  description: string;
  settings: { theme: Settings['theme'] };
  episodeCount: number;
  episodes: Episode[];
}

export function buildBackup(episodes: readonly Episode[], settings: Settings, now: Date = new Date()): BackupFile {
  const ordered = sortByStartDesc(episodes).reverse(); // cronológico (mais antigo primeiro)
  return {
    format: BACKUP_FORMAT_ID,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    app: { name: APP_NAME, version: APP_VERSION },
    description: BACKUP_DESCRIPTION,
    settings: { theme: settings.theme },
    episodeCount: ordered.length,
    episodes: ordered,
  };
}

/** headache-tracker-backup-AAAA-MM-DD.json (data local). */
export function backupFileName(now: Date = new Date()): string {
  return `headache-tracker-backup-${toLocalDate(now)}.json`;
}

export function serializeBackup(file: BackupFile): string {
  return `${JSON.stringify(file, null, 2)}\n`;
}

/** Tamanho do backup em bytes (UTF-8, como fica no arquivo). */
export function backupByteLength(content: string): number {
  return new TextEncoder().encode(content).length;
}

/**
 * O backup passa do limite que o próprio app aceita ao importar (QA-05)? A exportação continua
 * permitida (os dados são da pessoa), mas a tela avisa.
 */
export function exceedsImportLimit(content: string): boolean {
  return backupByteLength(content) > MAX_BACKUP_BYTES;
}

export type DeliveryMethod = 'share' | 'download';

function prefersShareSheet(): boolean {
  // No iPhone/iPad a folha de compartilhamento ("Salvar em Arquivos") é o caminho confiável,
  // inclusive no modo standalone. Em computadores, o download direto é mais natural.
  const coarse = globalThis.matchMedia?.('(pointer: coarse)').matches ?? false;
  return coarse && typeof navigator.share === 'function' && typeof navigator.canShare === 'function';
}

/**
 * Entrega o arquivo ao usuário. Retorna o método usado ou `null` se o usuário cancelou a
 * folha de compartilhamento.
 */
export async function deliverBackup(content: string, fileName: string): Promise<DeliveryMethod | null> {
  const blob = new Blob([content], { type: 'application/json' });

  if (prefersShareSheet()) {
    const file = new File([blob], fileName, { type: 'application/json' });
    if (navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: fileName });
        return 'share';
      } catch (err) {
        if ((err as DOMException)?.name === 'AbortError') return null;
        // Outros erros: cai para o download.
      }
    }
  }

  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
  return 'download';
}
