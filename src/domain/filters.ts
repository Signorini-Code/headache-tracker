import { addDays, datePart, toLocalDate } from './datetime';
import { intensityBand, type IntensityBand } from './labels';
import type { Episode } from './types';

export type PeriodFilter =
  | { kind: 'all' }
  | { kind: 'last'; days: number }
  | { kind: 'range'; from: string; to: string }
  | { kind: 'day'; date: string };

export type IntensityFilter = 'all' | IntensityBand;

export interface HistoryFilter {
  period: PeriodFilter;
  intensity: IntensityFilter;
}

export const DEFAULT_FILTER: HistoryFilter = { period: { kind: 'all' }, intensity: 'all' };

/**
 * Intervalo de datas (inclusivo) de um filtro de período.
 * "Últimos N dias" inclui hoje e os N−1 dias anteriores.
 */
export function periodRange(p: PeriodFilter, now: Date = new Date()): { from: string | null; to: string | null } {
  const today = toLocalDate(now);
  switch (p.kind) {
    case 'all':
      return { from: null, to: null };
    case 'last':
      return { from: addDays(today, -(Math.max(1, p.days) - 1)), to: today };
    case 'range': {
      const [from, to] = p.from <= p.to ? [p.from, p.to] : [p.to, p.from];
      return { from, to };
    }
    case 'day':
      return { from: p.date, to: p.date };
  }
}

export function inPeriod(e: Episode, p: PeriodFilter, now: Date = new Date()): boolean {
  const { from, to } = periodRange(p, now);
  const d = datePart(e.startAt);
  if (from && d < from) return false;
  if (to && d > to) return false;
  return true;
}

export function matchesIntensity(e: Episode, f: IntensityFilter): boolean {
  return f === 'all' || intensityBand(e.intensity) === f;
}

export function applyFilter(list: readonly Episode[], f: HistoryFilter, now: Date = new Date()): Episode[] {
  return list.filter((e) => inPeriod(e, f.period, now) && matchesIntensity(e, f.intensity));
}

export function isDefaultFilter(f: HistoryFilter): boolean {
  return f.period.kind === 'all' && f.intensity === 'all';
}
