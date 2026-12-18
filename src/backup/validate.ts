/**
 * Leitura e validação de um arquivo de backup. Nada aqui grava no banco: o resultado é um
 * conjunto de dados validados que a camada de armazenamento aplica de forma atômica.
 */
import type { Episode, Settings } from '../domain/types';
import { addMinutes, isValidIsoTimestamp, toLocalDateTime } from '../domain/datetime';
import { isPlainObject, parseEpisode, parseSettings } from '../domain/validation';
import {
  BACKUP_FORMAT_ID,
  CURRENT_SCHEMA_VERSION,
  MAX_BACKUP_BYTES,
  MAX_BACKUP_MB,
  MAX_EPISODES,
  MAX_FUTURE_START_DAYS,
  MIN_SUPPORTED_SCHEMA_VERSION,
} from './format';
import { migrateBackup, type Migration, MIGRATIONS } from './migrations';

export interface ParsedBackup {
  schemaVersion: number;
  exportedAt: string;
  episodes: Episode[];
  settings: Settings | null;
  warnings: string[];
}

export type BackupResult =
  | { ok: true; value: ParsedBackup }
  | { ok: false; title: string; errors: string[] };

const MAX_LISTED_ERRORS = 8;

function fail(title: string, errors: string[] = []): BackupResult {
  return { ok: false, title, errors };
}

export function parseBackupText(
  text: string,
  registry: Readonly<Record<number, Migration>> = MIGRATIONS,
  currentVersion: number = CURRENT_SCHEMA_VERSION,
  now: Date = new Date(),
): BackupResult {
  if (text.length === 0) return fail('O arquivo está vazio.');
  // Conta unidades UTF-16 (≤ bytes em UTF-8): o tamanho do arquivo já foi conferido antes da leitura.
  if (text.length > MAX_BACKUP_BYTES) return fail(`O arquivo é grande demais para ser um backup deste app (limite de ${MAX_BACKUP_MB} MB).`);

  let data: unknown;
  try {
    data = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
  } catch {
    return fail('O arquivo não é um JSON válido.', ['Ele pode estar corrompido ou incompleto. Exporte o backup novamente.']);
  }
  return parseBackupData(data, registry, currentVersion, now);
}

/**
 * Valida o conteúdo de um backup. `now` é o relógio do aparelho, usado para recusar registros
 * que começam ou terminam mais de 2 dias (MAX_FUTURE_START_DAYS) no futuro (QA-04): o formulário não
 * permite criá-los e eles confundiriam o Início ("dias sem crise").
 */
export function parseBackupData(
  data: unknown,
  registry: Readonly<Record<number, Migration>> = MIGRATIONS,
  currentVersion: number = CURRENT_SCHEMA_VERSION,
  now: Date = new Date(),
): BackupResult {
  if (!isPlainObject(data) || data.format !== BACKUP_FORMAT_ID) {
    return fail('Este arquivo não é um backup do Headache Tracker.', [
      'Escolha um arquivo exportado em Ajustes → Exportar backup.',
    ]);
  }

  const version = data.schemaVersion;
  if (typeof version !== 'number' || !Number.isInteger(version)) {
    return fail('O backup não informa a versão do formato.', ['O campo "schemaVersion" está ausente ou inválido.']);
  }
  if (version > currentVersion) {
    return fail('Este backup foi criado por uma versão mais nova do app.', [
      `Versão do arquivo: ${version}. Versão suportada: até ${currentVersion}. Atualize o app e tente de novo.`,
    ]);
  }
  if (version < MIN_SUPPORTED_SCHEMA_VERSION) {
    return fail('A versão deste backup não é mais suportada.', [
      `Versão do arquivo: ${version}. Versão mínima: ${MIN_SUPPORTED_SCHEMA_VERSION}.`,
    ]);
  }

  let migrated: Record<string, unknown>;
  try {
    migrated = migrateBackup(data, version, currentVersion, registry);
  } catch (err) {
    return fail('Não foi possível converter este backup para a versão atual.', [String((err as Error).message ?? err)]);
  }

  const warnings: string[] = [];
  const exportedAt = migrated.exportedAt;
  if (!isValidIsoTimestamp(exportedAt)) {
    return fail('O backup está incompleto.', ['O campo "exportedAt" (data da exportação) está ausente ou inválido.']);
  }

  const rawEpisodes = migrated.episodes;
  if (!Array.isArray(rawEpisodes)) {
    return fail('O backup está incompleto.', ['A lista "episodes" está ausente ou não é uma lista.']);
  }
  if (rawEpisodes.length > MAX_EPISODES) {
    return fail('O backup tem registros demais.', [`Limite: ${MAX_EPISODES} registros.`]);
  }

  const episodes: Episode[] = [];
  const errors: string[] = [];
  let errorCount = 0;
  const seen = new Set<string>();
  const futureLimit = addMinutes(toLocalDateTime(now), MAX_FUTURE_START_DAYS * 24 * 60);
  rawEpisodes.forEach((raw, i) => {
    const res = parseEpisode(raw, `Registro ${i + 1}`);
    if (!res.ok) {
      errorCount += res.errors.length;
      for (const e of res.errors) if (errors.length < MAX_LISTED_ERRORS) errors.push(e);
      return;
    }
    const future = res.value.startAt > futureLimit ? 'startAt' : res.value.endAt !== null && res.value.endAt > futureLimit ? 'endAt' : null;
    if (future) {
      errorCount++;
      if (errors.length < MAX_LISTED_ERRORS) {
        errors.push(`Registro ${i + 1}: o campo "${future}" está no futuro (${future === 'startAt' ? res.value.startAt : res.value.endAt}). Confira a data e o relógio do aparelho.`);
      }
      return;
    }
    if (seen.has(res.value.id)) {
      errorCount++;
      if (errors.length < MAX_LISTED_ERRORS) errors.push(`Registro ${i + 1}: o id se repete dentro do arquivo.`);
      return;
    }
    seen.add(res.value.id);
    episodes.push(res.value);
  });

  if (errorCount > 0) {
    if (errorCount > errors.length) errors.push(`… e mais ${errorCount - errors.length} problema(s).`);
    return fail('O backup tem registros inválidos. Nada foi importado.', errors);
  }

  let settings: Settings | null = null;
  if (migrated.settings !== undefined) {
    const s = parseSettings(migrated.settings);
    if (s.ok) settings = s.value;
    else warnings.push('Os ajustes do arquivo são inválidos e foram ignorados.');
  }

  return {
    ok: true,
    value: { schemaVersion: currentVersion, exportedAt: exportedAt as string, episodes, settings, warnings },
  };
}
