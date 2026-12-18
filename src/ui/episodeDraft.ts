/**
 * Rascunho do formulário de crise: estado da tela e conversão para o registro salvo.
 * Lógica pura (sem DOM), para poder ser testada fora do navegador.
 */
import {
  addDays,
  datePart,
  joinDateTime,
  minutesAgoLocal,
  timePart,
  toLocalDate,
  toLocalDateTime,
  toLocalTime,
} from '../domain/datetime';
import { canEndNow, createEmptyEpisode } from '../domain/episode';
import type { Episode } from '../domain/types';

export type StartMode = 'now' | 'm30' | 'h1' | 'h2' | 'custom';
/** "unknown" = já passou, mas o horário não é conhecido (endAt = null, ongoing = false). */
export type EndMode = 'now' | 'custom' | 'unknown';

export const END_OPTIONS: { value: EndMode; label: string }[] = [
  { value: 'now', label: 'Passou agora' },
  { value: 'custom', label: 'Outro horário' },
  { value: 'unknown', label: 'Não sei' },
];

export const START_OPTIONS: { value: StartMode; label: string; minutes: number }[] = [
  { value: 'now', label: 'Agora', minutes: 0 },
  { value: 'm30', label: 'Há 30 min', minutes: 30 },
  { value: 'h1', label: 'Há 1 hora', minutes: 60 },
  { value: 'h2', label: 'Há 2 horas', minutes: 120 },
  { value: 'custom', label: 'Outro horário', minutes: 0 },
];

export interface Draft {
  base: Episode;
  intensity: number | null;
  startMode: StartMode;
  startDate: string;
  startTime: string;
  ongoing: boolean;
  endMode: EndMode;
  endDate: string;
  endTime: string;
  /** A data do término foi escolhida à mão. Até lá, ela acompanha a data do início. */
  endDateEdited: boolean;
}

/**
 * Rascunho inicial.
 * - Novo registro: início "agora", ainda com dor.
 * - Edição de crise com término: "Outro horário" com as datas gravadas.
 * - Edição de crise sem término informado: "Não sei" (nada é inventado ao salvar).
 * - `finishing`: veio de "A dor passou" numa crise em andamento; já marca "Já passou".
 */
export function draftFrom(e: Episode | null, now: Date, finishing = false): Draft {
  if (!e) {
    const base = createEmptyEpisode(now);
    return {
      base,
      intensity: null,
      startMode: 'now',
      startDate: toLocalDate(now),
      startTime: toLocalTime(now),
      ongoing: true,
      endMode: 'now',
      endDate: toLocalDate(now),
      endTime: toLocalTime(now),
      endDateEdited: false,
    };
  }
  const common = {
    base: e,
    intensity: e.intensity,
    startMode: 'custom' as const,
    startDate: datePart(e.startAt),
    startTime: timePart(e.startAt),
  };
  if (e.endAt) {
    return { ...common, ongoing: false, endMode: 'custom', endDate: datePart(e.endAt), endTime: timePart(e.endAt), endDateEdited: true };
  }
  if (e.ongoing) {
    return {
      ...common,
      ongoing: !finishing,
      // "Passou agora" só faz sentido se não passar do limite de 14 dias.
      endMode: canEndNow(e, now) ? 'now' : 'unknown',
      endDate: datePart(e.startAt),
      endTime: toLocalTime(now),
      endDateEdited: false,
    };
  }
  return { ...common, ongoing: false, endMode: 'unknown', endDate: datePart(e.startAt), endTime: timePart(e.startAt), endDateEdited: false };
}

export function startAtFor(d: Draft, now: Date): string {
  if (d.startMode === 'custom') return joinDateTime(d.startDate, d.startTime);
  return minutesAgoLocal(now, START_OPTIONS.find((o) => o.value === d.startMode)!.minutes);
}

/**
 * Data do término exibida e salva: a escolhida à mão ou, até lá, a do início (QA-01).
 * Se a hora do término for anterior à do início, a dor passou no dia seguinte (ex.: 23:00 → 01:00).
 */
export function endDateFor(d: Draft, now: Date): string {
  if (d.endDateEdited) return d.endDate;
  const start = startAtFor(d, now);
  const sameDay = datePart(start);
  return d.endTime !== '' && d.endTime < timePart(start) ? addDays(sameDay, 1) : sameDay;
}

export function endAtFor(d: Draft, now: Date): string | null {
  if (d.ongoing || d.endMode === 'unknown') return null;
  if (d.endMode === 'now') return toLocalDateTime(now);
  return joinDateTime(endDateFor(d, now), d.endTime);
}

/** Converte o rascunho no episódio a salvar, resolvendo "agora"/"há X" no momento do clique. */
export function resolve(d: Draft, now: Date): Episode {
  const startAt = startAtFor(d, now);
  const endAt = endAtFor(d, now);
  const e = d.base;
  const meds = e.medication.taken === true ? e.medication.items.filter((i) => i.name.trim()) : [];
  return {
    ...e,
    intensity: d.intensity ?? -1,
    startAt,
    endAt,
    ongoing: d.ongoing,
    locationOther: e.locations.includes('other') ? e.locationOther : '',
    painTypeOther: e.painTypes.includes('other') ? e.painTypeOther : '',
    caffeine:
      e.caffeine.coffee === true ? e.caffeine : { ...e.caffeine, coffeeCups: null, coffeeTime: null },
    medication: { taken: e.medication.taken, items: meds },
  };
}

export function snapshot(d: Draft): string {
  const { base, ...rest } = d;
  const { updatedAt: _u, ...b } = base;
  return JSON.stringify([rest, b]);
}
