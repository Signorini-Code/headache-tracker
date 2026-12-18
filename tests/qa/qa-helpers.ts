/**
 * Utilidades do QA (Agente 3). Dados 100% sintéticos.
 *
 * O "oráculo" abaixo recalcula as estatísticas de forma INDEPENDENTE do código do app
 * (sem importar nada de src/domain), para comparar com o que o app mostra.
 */
import type { Episode } from '../../src/domain/types';

let seq = 0;

/** Episódio sintético completo e válido (esquema v1), com sobrescritas. */
export function qaEp(overrides: Partial<Episode> & { startAt: string }): Episode {
  seq++;
  return {
    id: `qa-${seq}`,
    createdAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-01T12:00:00.000Z',
    endAt: null,
    ongoing: false,
    intensity: 5,
    locations: [],
    locationOther: '',
    painTypes: [],
    painTypeOther: '',
    notes: '',
    food: { ate: null, lastMealTime: null, description: '', categories: [] },
    caffeine: { coffee: null, coffeeCups: null, coffeeTime: null, otherSources: [] },
    factors: { sleepQuality: null, sleepHours: null, water: null, stress: null, exercise: null, screens: null },
    medication: { taken: null, items: [] },
    ...overrides,
  };
}

// ----------------------------------------------------------------- oráculo independente

/** Índice de dia absoluto (dias desde 1970-01-01) de "YYYY-MM-DD...", sem fuso. */
export function dayIndex(s: string): number {
  const y = Number(s.slice(0, 4));
  const m = Number(s.slice(5, 7));
  const d = Number(s.slice(8, 10));
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

/** Minutos de relógio entre duas datas locais "YYYY-MM-DDTHH:mm". */
export function wallMinutes(a: string, b: string): number {
  const ms = (s: string) =>
    Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)), Number(s.slice(11, 13)), Number(s.slice(14, 16)));
  return Math.round((ms(b) - ms(a)) / 60_000);
}

export function localYmd(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function oracleLastDays(list: readonly Episode[], days: number, now: Date): Episode[] {
  const today = dayIndex(localYmd(now));
  return list.filter((e) => {
    const diff = today - dayIndex(e.startAt);
    return diff >= 0 && diff <= days - 1;
  });
}

export function oracleAvg(list: readonly Episode[]): number | null {
  if (!list.length) return null;
  const sum = list.reduce((s, e) => s + e.intensity, 0);
  return Math.round((sum / list.length) * 10) / 10;
}

export function oracleMax(list: readonly Episode[]): number | null {
  return list.length ? list.reduce((m, e) => (e.intensity > m ? e.intensity : m), -1) : null;
}

export function oracleAvgDuration(list: readonly Episode[]): { minutes: number; n: number } | null {
  const ds: number[] = [];
  for (const e of list) {
    if (!e.endAt) continue;
    const m = wallMinutes(e.startAt, e.endAt);
    if (m >= 0) ds.push(m);
  }
  if (ds.length < 2) return null;
  return { minutes: Math.round(ds.reduce((s, d) => s + d, 0) / ds.length), n: ds.length };
}

export function oracleWeekdays(list: readonly Episode[]): number[] {
  const c = [0, 0, 0, 0, 0, 0, 0];
  for (const e of list) {
    // 1970-01-01 foi uma quinta-feira (4)
    const wd = (((dayIndex(e.startAt) + 4) % 7) + 7) % 7;
    c[wd]!++;
  }
  return c;
}

export function oracleTopWeekdays(list: readonly Episode[]): { days: number[]; count: number } | null {
  if (list.length < 3) return null;
  const c = oracleWeekdays(list);
  const max = Math.max(...c);
  if (max <= 1) return null;
  const days = c.map((v, i) => (v === max ? i : -1)).filter((i) => i >= 0);
  return days.length > 3 ? null : { days, count: max };
}

export function oracleDayParts(list: readonly Episode[]): Record<'dawn' | 'morning' | 'afternoon' | 'night', number> {
  const out = { dawn: 0, morning: 0, afternoon: 0, night: 0 };
  for (const e of list) {
    const h = Number(e.startAt.slice(11, 13));
    if (h < 6) out.dawn++;
    else if (h < 12) out.morning++;
    else if (h < 18) out.afternoon++;
    else out.night++;
  }
  return out;
}

export function oracleTopDayPart(list: readonly Episode[]): { part: string; count: number } | null {
  if (list.length < 3) return null;
  const entries = Object.entries(oracleDayParts(list));
  const max = Math.max(...entries.map(([, v]) => v));
  const top = entries.filter(([, v]) => v === max);
  if (top.length !== 1 || max <= 1) return null;
  return { part: top[0]![0], count: max };
}

export function oracleDaysSinceLast(list: readonly Episode[], now: Date): number | null {
  if (!list.length) return null;
  let best = -Infinity;
  for (const e of list) {
    const ref = e.endAt && e.endAt > e.startAt ? e.endAt : e.startAt;
    best = Math.max(best, dayIndex(ref));
  }
  return Math.max(0, dayIndex(localYmd(now)) - best);
}

export function band(i: number): 'none' | 'mild' | 'moderate' | 'severe' {
  return i <= 0 ? 'none' : i <= 3 ? 'mild' : i <= 6 ? 'moderate' : 'severe';
}
