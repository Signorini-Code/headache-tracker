import {
  addMinutes,
  isValidLocalDateTime,
  minutesBetween,
  toLocalDateTime,
} from './datetime';
import type { Episode } from './types';
import { LIMITS } from './types';

export function newId(): string {
  const c: Crypto | undefined = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  // Fallback para Safari < 15.4: UUID v4 a partir de bytes aleatórios seguros.
  const bytes = new Uint8Array(16);
  c!.getRandomValues(bytes);
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Episódio novo com início "agora", ainda em andamento e sem detalhes. */
export function createEmptyEpisode(now: Date = new Date()): Episode {
  const iso = now.toISOString();
  return {
    id: newId(),
    createdAt: iso,
    updatedAt: iso,
    startAt: toLocalDateTime(now),
    endAt: null,
    ongoing: true,
    intensity: 5,
    locations: [],
    locationOther: '',
    painTypes: [],
    painTypeOther: '',
    notes: '',
    food: { ate: null, lastMealTime: null, description: '', categories: [] },
    caffeine: { coffee: null, coffeeCups: null, coffeeTime: null, otherSources: [] },
    factors: {
      sleepQuality: null,
      sleepHours: null,
      water: null,
      stress: null,
      exercise: null,
      screens: null,
    },
    medication: { taken: null, items: [] },
  };
}

/** Duração em minutos, ou `null` se a crise não tem término registrado. */
export function durationMinutes(e: Pick<Episode, 'startAt' | 'endAt'>): number | null {
  if (!e.endAt) return null;
  const m = minutesBetween(e.startAt, e.endAt);
  return m === null || m < 0 ? null : m;
}

/** Minutos decorridos de uma crise em andamento até `now`. */
export function elapsedMinutes(e: Pick<Episode, 'startAt'>, now: Date = new Date()): number {
  const m = minutesBetween(e.startAt, toLocalDateTime(now));
  return m === null ? 0 : Math.max(0, m);
}

/**
 * Uma crise em andamento pode ser encerrada "agora" sem passar do limite de 14 dias?
 * Quando não pode, o app leva a pessoa à edição para informar quando a dor passou.
 */
export function canEndNow(e: Pick<Episode, 'startAt'>, now: Date = new Date()): boolean {
  const m = minutesBetween(e.startAt, toLocalDateTime(now));
  return m === null || m <= LIMITS.maxDurationMinutes;
}

export const END_TOO_LATE_MESSAGE =
  'Esta crise começou há mais de 14 dias. Toque em Editar para informar quando a dor passou.';

/**
 * Impressão digital do conteúdo principal. Dois registros com ids diferentes e a mesma
 * impressão são considerados o mesmo episódio registrado duas vezes (ex.: backup de outro
 * aparelho), e a mesclagem não os duplica.
 */
export function fingerprint(e: Episode): string {
  return [
    e.startAt,
    e.endAt ?? '',
    String(e.intensity),
    [...e.locations].sort().join(','),
    [...e.painTypes].sort().join(','),
    e.notes.trim().toLowerCase(),
  ].join('|');
}

export interface FormIssue {
  field: 'startAt' | 'endAt' | 'intensity' | 'medication';
  message: string;
}

/**
 * Regras de negócio aplicadas antes de salvar pelo formulário (além da validação de tipos).
 * `now` permite testes determinísticos.
 */
export function checkEpisodeForSave(e: Episode, now: Date = new Date()): FormIssue[] {
  const issues: FormIssue[] = [];
  const nowLocal = toLocalDateTime(now);
  if (!isValidLocalDateTime(e.startAt)) {
    issues.push({ field: 'startAt', message: 'Informe a data e a hora em que a dor começou.' });
  } else if (e.startAt > addMinutes(nowLocal, 5)) {
    issues.push({ field: 'startAt', message: 'O início não pode estar no futuro.' });
  }
  if (!Number.isInteger(e.intensity) || e.intensity < LIMITS.intensityMin || e.intensity > LIMITS.intensityMax) {
    issues.push({ field: 'intensity', message: 'Escolha a intensidade de 0 a 10.' });
  }
  if (!e.ongoing && e.endAt !== null) {
    if (!isValidLocalDateTime(e.endAt)) {
      issues.push({ field: 'endAt', message: 'Informe a data e a hora em que a dor passou.' });
    } else if (isValidLocalDateTime(e.startAt)) {
      const d = minutesBetween(e.startAt, e.endAt);
      if (d === null || d < 0) {
        issues.push({ field: 'endAt', message: 'O término precisa ser depois do início.' });
      } else if (d > LIMITS.maxDurationMinutes) {
        issues.push({ field: 'endAt', message: 'A crise não pode durar mais de 14 dias. Confira as datas.' });
      } else if (e.endAt > addMinutes(nowLocal, 5)) {
        issues.push({ field: 'endAt', message: 'O término não pode estar no futuro.' });
      }
    }
  }
  return issues;
}

/** Ordena do mais recente para o mais antigo (início), com desempate estável por id. */
export function sortByStartDesc(list: readonly Episode[]): Episode[] {
  return [...list].sort((a, b) =>
    a.startAt === b.startAt ? (a.id < b.id ? 1 : -1) : a.startAt < b.startAt ? 1 : -1,
  );
}
