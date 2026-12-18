/**
 * Formato do arquivo de backup. Especificação completa em docs/BACKUP_FORMAT.md.
 */
import { DATA_SCHEMA_VERSION } from '../storage/db';

export const BACKUP_FORMAT_ID = 'headache-tracker-backup';
/** Versão atual do esquema do backup (acompanha o modelo de dados). */
export const CURRENT_SCHEMA_VERSION = DATA_SCHEMA_VERSION;
/** Versão mais antiga que ainda sabemos migrar. */
export const MIN_SUPPORTED_SCHEMA_VERSION = 1;
/** Tamanho máximo aceito na importação, em MB (QA-05). */
export const MAX_BACKUP_MB = 30;
export const MAX_BACKUP_BYTES = MAX_BACKUP_MB * 1024 * 1024;
/** Máximo de registros num backup (SEC-05): décadas de diário, sem travar o aparelho. */
export const MAX_EPISODES = 20_000;
/**
 * Tolerância para início no futuro na importação (QA-04). Maior que a do formulário (5 min)
 * porque o backup pode vir de um aparelho em outro fuso.
 */
export const MAX_FUTURE_START_DAYS = 2;

export const APP_NAME = 'Headache Tracker';
export const APP_VERSION: string =
  typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0-dev';

export const BACKUP_DESCRIPTION =
  'Backup do Headache Tracker. Contém dados pessoais de saúde: guarde em local seguro. ' +
  'Datas de episódios em hora local (AAAA-MM-DDTHH:mm); createdAt/updatedAt/exportedAt em ISO 8601 UTC. ' +
  'Especificação: docs/BACKUP_FORMAT.md no repositório do app.';
