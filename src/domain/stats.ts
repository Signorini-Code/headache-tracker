/**
 * Estatísticas descritivas dos registros. Funções puras; `now` injetável para testes.
 */
import {
  addDays,
  datePart,
  daysBetweenDates,
  hourOf,
  toLocalDate,
  weekdayOf,
} from './datetime';
import { durationMinutes } from './episode';
import { inPeriod, periodRange, type PeriodFilter } from './filters';
import { dayPartOf, type DayPart } from './labels';
import type { Episode } from './types';

/** Mínimo de crises com término para exibir a duração média. */
export const MIN_DURATION_SAMPLE = 2;
/** Mínimo de crises para apontar dia da semana/horário mais comum. */
export const MIN_PATTERN_SAMPLE = 3;

export interface Summary {
  total: number;
  last7: number;
  last30: number;
  avgIntensity: number | null;
  maxIntensity: number | null;
  avgDuration: { minutes: number; n: number } | null;
  topWeekdays: { days: number[]; count: number } | null;
  topDayPart: { part: DayPart; count: number } | null;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export function countInLastDays(list: readonly Episode[], days: number, now: Date = new Date()): number {
  return list.filter((e) => inPeriod(e, { kind: 'last', days }, now)).length;
}

export function averageIntensity(list: readonly Episode[]): number | null {
  if (list.length === 0) return null;
  return round1(list.reduce((s, e) => s + e.intensity, 0) / list.length);
}

export function averageDuration(list: readonly Episode[]): { minutes: number; n: number } | null {
  const ds = list.map(durationMinutes).filter((d): d is number => d !== null);
  if (ds.length < MIN_DURATION_SAMPLE) return null;
  return { minutes: Math.round(ds.reduce((s, d) => s + d, 0) / ds.length), n: ds.length };
}

export function weekdayCounts(list: readonly Episode[]): number[] {
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const e of list) counts[weekdayOf(e.startAt)]!++;
  return counts;
}

/** Dia(s) da semana com mais crises. `null` quando há poucos dados ou todos empatados. */
export function topWeekdays(list: readonly Episode[]): { days: number[]; count: number } | null {
  if (list.length < MIN_PATTERN_SAMPLE) return null;
  const counts = weekdayCounts(list);
  const max = Math.max(...counts);
  if (max <= 1) return null;
  const days = counts.flatMap((c, i) => (c === max ? [i] : []));
  if (days.length > 3) return null;
  return { days, count: max };
}

export function dayPartCounts(list: readonly Episode[]): Record<DayPart, number> {
  const out: Record<DayPart, number> = { dawn: 0, morning: 0, afternoon: 0, night: 0 };
  for (const e of list) out[dayPartOf(hourOf(e.startAt))]++;
  return out;
}

export function topDayPart(list: readonly Episode[]): { part: DayPart; count: number } | null {
  if (list.length < MIN_PATTERN_SAMPLE) return null;
  const counts = dayPartCounts(list);
  const entries = Object.entries(counts) as [DayPart, number][];
  const max = Math.max(...entries.map(([, c]) => c));
  const top = entries.filter(([, c]) => c === max);
  if (top.length !== 1 || max <= 1) return null;
  return { part: top[0]![0], count: max };
}

export function summarize(all: readonly Episode[], inScope: readonly Episode[], now: Date = new Date()): Summary {
  return {
    total: inScope.length,
    last7: countInLastDays(all, 7, now),
    last30: countInLastDays(all, 30, now),
    avgIntensity: averageIntensity(inScope),
    maxIntensity: inScope.length ? Math.max(...inScope.map((e) => e.intensity)) : null,
    avgDuration: averageDuration(inScope),
    topWeekdays: topWeekdays(inScope),
    topDayPart: topDayPart(inScope),
  };
}

/** Dias desde a crise mais recente (0 = hoje). `null` se não houver registros. */
export function daysSinceLast(list: readonly Episode[], now: Date = new Date()): number | null {
  if (list.length === 0) return null;
  let latest = list[0]!.startAt;
  for (const e of list) {
    const ref = e.endAt && e.endAt > e.startAt ? e.endAt : e.startAt;
    if (ref > latest) latest = ref;
  }
  return Math.max(0, daysBetweenDates(datePart(latest), toLocalDate(now)));
}

export interface DayCell {
  date: string;
  count: number;
  max: number | null;
}

/** Agrupa por data de início: quantidade e maior intensidade do dia. */
export function byDay(list: readonly Episode[]): Map<string, { count: number; max: number }> {
  const map = new Map<string, { count: number; max: number }>();
  for (const e of list) {
    const d = datePart(e.startAt);
    const cur = map.get(d);
    if (cur) {
      cur.count++;
      cur.max = Math.max(cur.max, e.intensity);
    } else {
      map.set(d, { count: 1, max: e.intensity });
    }
  }
  return map;
}

/** Os últimos `days` dias (do mais antigo a hoje) com contagem e intensidade máxima. */
export function recentDays(list: readonly Episode[], days: number, now: Date = new Date()): DayCell[] {
  const map = byDay(list);
  const today = toLocalDate(now);
  const out: DayCell[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = addDays(today, -i);
    const v = map.get(date);
    out.push({ date, count: v?.count ?? 0, max: v?.max ?? null });
  }
  return out;
}

export type Granularity = 'day' | 'week' | 'month' | 'year';

export interface Bucket {
  /** Primeiro dia do intervalo ("YYYY-MM-DD"). */
  start: string;
  count: number;
}

/** Limite de intervalos de uma série (proteção; com agrupamento por ano nunca é atingido). */
export const MAX_BUCKETS = 400;
/** A partir deste número de meses, a série passa a ser agrupada por ano. */
const MAX_MONTH_BUCKETS = 120;

function startOfWeek(date: string): string {
  return addDays(date, -weekdayOf(date)); // semanas começam no domingo
}

function startOfMonth(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

function startOfYear(date: string): string {
  return `${date.slice(0, 4)}-01-01`;
}

export function granularityFor(fromDate: string, toDate: string): Granularity {
  const span = daysBetweenDates(fromDate, toDate) + 1;
  if (span <= 31) return 'day';
  if (span <= 120) return 'week';
  const months =
    (Number(toDate.slice(0, 4)) - Number(fromDate.slice(0, 4))) * 12 +
    (Number(toDate.slice(5, 7)) - Number(fromDate.slice(5, 7))) +
    1;
  return months <= MAX_MONTH_BUCKETS ? 'month' : 'year';
}

/** Série de frequência para o período (contagem por dia, semana ou mês). */
export function frequencySeries(
  list: readonly Episode[],
  period: PeriodFilter,
  now: Date = new Date(),
): { granularity: Granularity; buckets: Bucket[] } {
  const range = periodRange(period, now);
  const today = toLocalDate(now);
  let from = range.from;
  const to = range.to ?? today;
  if (!from) {
    from = list.length ? list.reduce((m, e) => (datePart(e.startAt) < m ? datePart(e.startAt) : m), today) : today;
  }
  const granularity = granularityFor(from, to);
  const align = (d: string) =>
    granularity === 'day'
      ? d
      : granularity === 'week'
        ? startOfWeek(d)
        : granularity === 'month'
          ? startOfMonth(d)
          : startOfYear(d);

  // Proteção contra intervalos absurdos: se passar do limite, ficam os intervalos MAIS
  // RECENTES (o começo é descartado), para nunca esconder dados recentes.
  const first = align(from);
  const starts: string[] = [];
  for (let s = align(to); s >= first && starts.length < MAX_BUCKETS; s = align(addDays(s, -1))) starts.push(s);
  starts.reverse();

  const buckets: Bucket[] = starts.map((start) => ({ start, count: 0 }));
  const index = new Map(buckets.map((b) => [b.start, b]));
  for (const e of list) {
    const d = datePart(e.startAt);
    if (d < from || d > to) continue;
    const b = index.get(align(d));
    if (b) b.count++;
  }
  return { granularity, buckets };
}

export interface IntensityPoint {
  id: string;
  startAt: string;
  intensity: number;
}

export function intensitySeries(list: readonly Episode[]): IntensityPoint[] {
  return [...list]
    .sort((a, b) => (a.startAt < b.startAt ? -1 : a.startAt > b.startAt ? 1 : 0))
    .map((e) => ({ id: e.id, startAt: e.startAt, intensity: e.intensity }));
}
