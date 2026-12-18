import { describe, expect, it } from 'vitest';
import { applyFilter, periodRange } from '../../src/domain/filters';
import {
  averageDuration,
  averageIntensity,
  byDay,
  countInLastDays,
  daysSinceLast,
  frequencySeries,
  granularityFor,
  recentDays,
  summarize,
  topDayPart,
  topWeekdays,
  weekdayCounts,
} from '../../src/domain/stats';
import { ep, NOW } from './helpers';

const list = [
  ep({ startAt: '2026-12-17T09:00', endAt: '2026-12-17T10:00', intensity: 8 }), // qui
  ep({ startAt: '2026-12-14T15:00', endAt: '2026-12-14T17:00', intensity: 4 }), // seg
  ep({ startAt: '2026-12-11T15:30', endAt: null, intensity: 6 }), // sex (7 dias: 11..17)
  ep({ startAt: '2026-12-10T22:00', endAt: '2026-12-10T23:00', intensity: 2 }), // qui (fora dos 7 dias)
  ep({ startAt: '2026-11-18T14:00', endAt: '2026-11-18T14:30', intensity: 10 }), // qua (dentro de 30: 18/11..17/12)
  ep({ startAt: '2026-11-17T14:00', endAt: null, intensity: 1 }), // fora de 30
];

describe('filtros', () => {
  it('últimos N dias incluem hoje e N−1 dias anteriores', () => {
    expect(periodRange({ kind: 'last', days: 7 }, NOW)).toEqual({ from: '2026-12-11', to: '2026-12-17' });
    expect(countInLastDays(list, 7, NOW)).toBe(3);
    expect(countInLastDays(list, 30, NOW)).toBe(5);
  });

  it('filtra por intensidade e intervalo (em qualquer ordem)', () => {
    expect(applyFilter(list, { period: { kind: 'all' }, intensity: 'severe' }, NOW).map((e) => e.intensity)).toEqual([8, 10]);
    expect(applyFilter(list, { period: { kind: 'all' }, intensity: 'mild' }, NOW).map((e) => e.intensity)).toEqual([2, 1]);
    expect(applyFilter(list, { period: { kind: 'range', from: '2026-12-14', to: '2026-12-10' }, intensity: 'all' }, NOW)).toHaveLength(3);
    expect(applyFilter(list, { period: { kind: 'day', date: '2026-12-14' }, intensity: 'all' }, NOW)).toHaveLength(1);
  });
});

describe('estatísticas', () => {
  it('média e máximo', () => {
    expect(averageIntensity(list)).toBe(5.2); // (8+4+6+2+10+1)/6 = 5.1667 → 5.2
    expect(averageIntensity([])).toBeNull();
  });

  it('duração média só com crises que têm término', () => {
    expect(averageDuration(list)).toEqual({ minutes: Math.round((60 + 120 + 60 + 30) / 4), n: 4 });
    expect(averageDuration(list.slice(0, 1))).toBeNull();
  });

  it('contagem por dia da semana e dia mais frequente', () => {
    expect(weekdayCounts(list)).toEqual([0, 1, 1, 1, 2, 1, 0]);
    expect(topWeekdays(list)).toEqual({ days: [4], count: 2 });
    expect(topWeekdays(list.slice(0, 2))).toBeNull();
  });

  it('faixa do dia mais comum', () => {
    expect(topDayPart(list)).toEqual({ part: 'afternoon', count: 4 });
  });

  it('resumo combina tudo', () => {
    const s = summarize(list, list, NOW);
    expect(s).toMatchObject({ total: 6, last7: 3, last30: 5, maxIntensity: 10, avgIntensity: 5.2 });
  });

  it('dias desde a última crise', () => {
    expect(daysSinceLast(list, NOW)).toBe(0);
    expect(daysSinceLast(list.slice(1), NOW)).toBe(3);
    expect(daysSinceLast([], NOW)).toBeNull();
  });

  it('agrupa por dia com intensidade máxima', () => {
    const extra = [...list, ep({ startAt: '2026-12-14T20:00', intensity: 9 })];
    expect(byDay(extra).get('2026-12-14')).toEqual({ count: 2, max: 9 });
    const days = recentDays(extra, 30, NOW);
    expect(days).toHaveLength(30);
    expect(days[29]).toEqual({ date: '2026-12-17', count: 1, max: 8 });
    expect(days[0]?.date).toBe('2026-11-18');
  });

  it('frequência escolhe granularidade pelo tamanho do período', () => {
    expect(granularityFor('2026-12-01', '2026-12-31')).toBe('day');
    expect(granularityFor('2026-09-19', '2026-12-17')).toBe('week');
    expect(granularityFor('2025-12-18', '2026-12-17')).toBe('month');

    const f30 = frequencySeries(list, { kind: 'last', days: 30 }, NOW);
    expect(f30.granularity).toBe('day');
    expect(f30.buckets).toHaveLength(30);
    expect(f30.buckets.reduce((s, b) => s + b.count, 0)).toBe(5);

    const all = frequencySeries(list, { kind: 'all' }, NOW);
    expect(all.granularity).toBe('day'); // 17/11 a 17/12 = 31 dias
    expect(all.buckets.reduce((s, b) => s + b.count, 0)).toBe(6);

    const year = frequencySeries(list, { kind: 'last', days: 365 }, NOW);
    expect(year.granularity).toBe('month');
    expect(year.buckets.map((b) => b.count).slice(-2)).toEqual([2, 4]);
  });
});
