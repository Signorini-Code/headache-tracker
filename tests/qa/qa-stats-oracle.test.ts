/**
 * QA — cálculos estatísticos comparados com um oráculo independente (tests/qa/qa-helpers.ts).
 * Dados sintéticos e determinísticos.
 */
import { describe, expect, it } from 'vitest';
import { applyFilter } from '../../src/domain/filters';
import { buildInsights } from '../../src/domain/insights';
import {
  averageDuration,
  averageIntensity,
  countInLastDays,
  daysSinceLast,
  frequencySeries,
  recentDays,
  summarize,
  weekdayCounts,
} from '../../src/domain/stats';
import type { Episode } from '../../src/domain/types';
import { makeEpisodes } from '../fixtures/synthetic.mjs';
import {
  band,
  dayIndex,
  localYmd,
  oracleAvg,
  oracleAvgDuration,
  oracleDaysSinceLast,
  oracleLastDays,
  oracleMax,
  oracleTopDayPart,
  oracleTopWeekdays,
  oracleWeekdays,
  qaEp,
} from './qa-helpers';

const NOW = new Date(2026, 11, 17, 12, 0); // qui, 17/12/2026 12:00 local

function dataset(): Episode[] {
  const synthetic = makeEpisodes(600, { seed: 2026, now: NOW, days: 500 }) as Episode[];
  const edges: Episode[] = [
    qaEp({ startAt: '2026-12-17T00:00', endAt: '2026-12-17T00:30', intensity: 10 }), // hoje, meia-noite
    qaEp({ startAt: '2026-12-11T23:59', endAt: '2026-12-12T00:10', intensity: 0 }), // limite exato de 7 dias, cruza a meia-noite
    qaEp({ startAt: '2026-12-10T23:59', intensity: 1 }), // 8º dia: fora de "7 dias"
    qaEp({ startAt: '2026-11-18T08:00', intensity: 7 }), // limite exato de 30 dias
    qaEp({ startAt: '2026-11-17T08:00', intensity: 7 }), // 31º dia
    qaEp({ startAt: '2025-12-31T23:00', endAt: '2026-01-01T02:00', intensity: 6 }), // virada de ano
    qaEp({ startAt: '2026-02-28T22:00', endAt: '2026-03-01T01:00', intensity: 4 }), // virada de mês (ano não bissexto)
    qaEp({ startAt: '2024-02-29T10:00', endAt: '2024-02-29T11:00', intensity: 3 }), // 29/02 em ano bissexto
    qaEp({ startAt: '2026-12-17T11:00', ongoing: true, intensity: 8 }), // em andamento
  ];
  return [...synthetic, ...edges];
}

describe('QA · números do Início e das Análises × cálculo independente', () => {
  const all = dataset();

  it('contagens de 7 e 30 dias (inclui hoje e os N−1 dias anteriores)', () => {
    expect(countInLastDays(all, 7, NOW)).toBe(oracleLastDays(all, 7, NOW).length);
    expect(countInLastDays(all, 30, NOW)).toBe(oracleLastDays(all, 30, NOW).length);
    // limites exatos
    const l7 = applyFilter(all, { period: { kind: 'last', days: 7 }, intensity: 'all' }, NOW).map((e) => e.startAt);
    expect(l7).toContain('2026-12-11T23:59');
    expect(l7).not.toContain('2026-12-10T23:59');
    const l30 = applyFilter(all, { period: { kind: 'last', days: 30 }, intensity: 'all' }, NOW).map((e) => e.startAt);
    expect(l30).toContain('2026-11-18T08:00');
    expect(l30).not.toContain('2026-11-17T08:00');
  });

  it.each([30, 90, 365])('resumo das Análises para %i dias confere com o oráculo', (days) => {
    const scoped = applyFilter(all, { period: { kind: 'last', days }, intensity: 'all' }, NOW);
    const oracle = oracleLastDays(all, days, NOW);
    expect(scoped.map((e) => e.id).sort()).toEqual(oracle.map((e) => e.id).sort());
    const s = summarize(all, scoped, NOW);
    expect(s.total).toBe(oracle.length);
    expect(s.avgIntensity).toBe(oracleAvg(oracle));
    expect(s.maxIntensity).toBe(oracleMax(oracle));
    expect(s.avgDuration).toEqual(oracleAvgDuration(oracle));
    expect(s.topWeekdays).toEqual(oracleTopWeekdays(oracle));
    expect(s.topDayPart).toEqual(oracleTopDayPart(oracle));
    expect(weekdayCounts(scoped)).toEqual(oracleWeekdays(oracle));
  });

  it('resumo "Tudo" confere com o oráculo', () => {
    const s = summarize(all, all, NOW);
    expect(s.total).toBe(all.length);
    expect(s.avgIntensity).toBe(oracleAvg(all));
    expect(s.maxIntensity).toBe(10);
    expect(s.avgDuration).toEqual(oracleAvgDuration(all));
    expect(averageIntensity([])).toBeNull();
    expect(averageDuration([qaEp({ startAt: '2026-12-01T10:00', endAt: '2026-12-01T11:00' })])).toBeNull();
  });

  it('média arredonda para 1 casa (ex.: 5, 5, 6 → 5,3)', () => {
    const l = [5, 5, 6].map((i) => qaEp({ startAt: '2026-12-01T10:00', intensity: i }));
    expect(averageIntensity(l)).toBe(5.3);
    const m = [7, 8].map((i) => qaEp({ startAt: '2026-12-01T10:00', intensity: i }));
    expect(averageIntensity(m)).toBe(7.5);
  });

  it('filtro de intensidade separa as faixas 0 / 1–3 / 4–6 / 7–10', () => {
    for (const b of ['none', 'mild', 'moderate', 'severe'] as const) {
      const got = applyFilter(all, { period: { kind: 'all' }, intensity: b }, NOW);
      expect(got.length).toBe(all.filter((e) => band(e.intensity) === b).length);
    }
  });

  it('filtro de dia do calendário e intervalo invertido', () => {
    const day = applyFilter(all, { period: { kind: 'day', date: '2026-12-17' }, intensity: 'all' }, NOW);
    expect(day.length).toBe(all.filter((e) => e.startAt.startsWith('2026-12-17')).length);
    const a = applyFilter(all, { period: { kind: 'range', from: '2026-01-01', to: '2026-03-31' }, intensity: 'all' }, NOW);
    const b = applyFilter(all, { period: { kind: 'range', from: '2026-03-31', to: '2026-01-01' }, intensity: 'all' }, NOW);
    expect(a.map((e) => e.id)).toEqual(b.map((e) => e.id));
    expect(a.length).toBe(all.filter((e) => e.startAt >= '2026-01-01' && e.startAt < '2026-04-01').length);
  });

  it('dias desde a última crise', () => {
    expect(daysSinceLast(all, NOW)).toBe(oracleDaysSinceLast(all, NOW));
    const old = [qaEp({ startAt: '2026-12-01T22:00', endAt: '2026-12-02T03:00' })];
    expect(daysSinceLast(old, NOW)).toBe(15); // conta a partir do término (02/12)
  });

  it('faixa de 30 dias do Início: 30 células consecutivas terminando hoje, com contagem e máximo corretos', () => {
    const strip = recentDays(all, 30, NOW);
    expect(strip).toHaveLength(30);
    expect(strip[29]!.date).toBe('2026-12-17');
    for (let i = 1; i < strip.length; i++) expect(dayIndex(strip[i]!.date) - dayIndex(strip[i - 1]!.date)).toBe(1);
    for (const cell of strip) {
      const same = all.filter((e) => e.startAt.startsWith(cell.date));
      expect(cell.count).toBe(same.length);
      expect(cell.max).toBe(same.length ? Math.max(...same.map((e) => e.intensity)) : null);
    }
  });

  it.each([
    [30, 'day'],
    [90, 'week'],
    [365, 'month'],
  ] as const)('série de frequência (%i dias) soma exatamente as crises do período e usa granularidade %s', (days, g) => {
    const scoped = applyFilter(all, { period: { kind: 'last', days }, intensity: 'all' }, NOW);
    const f = frequencySeries(scoped, { kind: 'last', days }, NOW);
    expect(f.granularity).toBe(g);
    expect(f.buckets.reduce((s, b) => s + b.count, 0)).toBe(scoped.length);
    if (g === 'day') {
      expect(f.buckets).toHaveLength(30);
      for (const b of f.buckets) expect(b.count).toBe(scoped.filter((e) => e.startAt.startsWith(b.start)).length);
    }
    if (g === 'month') {
      for (const b of f.buckets) expect(b.count).toBe(scoped.filter((e) => e.startAt.startsWith(b.start.slice(0, 7))).length);
    }
  });

  it('observações: proporções de café, remédio e média de sono conferem com contagem manual', () => {
    const scoped = applyFilter(all, { period: { kind: 'last', days: 365 }, intensity: 'all' }, NOW);
    const ins = buildInsights(scoped);
    const coffeeInf = scoped.filter((e) => e.caffeine.coffee !== null);
    const coffeeYes = coffeeInf.filter((e) => e.caffeine.coffee === true).length;
    expect(ins.find((i) => i.id === 'coffee')?.text).toBe(
      `Em ${coffeeYes} de ${coffeeInf.length} crises com essa informação, houve consumo de café.`,
    );
    const medInf = scoped.filter((e) => e.medication.taken !== null);
    const medYes = medInf.filter((e) => e.medication.taken === true).length;
    expect(ins.find((i) => i.id === 'medication')?.text).toContain(`Em ${medYes} de ${medInf.length} crises`);
    const sh = scoped.map((e) => e.factors.sleepHours).filter((v): v is number => v !== null);
    const avg = (sh.reduce((s, v) => s + v, 0) / sh.length).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
    expect(ins.find((i) => i.id === 'sleepHours')?.text).toBe(`Média de ${avg} horas de sono registradas em ${sh.length} crises.`);
    // Linguagem: nenhuma frase causal
    for (const i of ins) expect(i.text).not.toMatch(/caus|gatilho|provoc|desencade/i);
  });

  it('desempenho: resumo, filtros, série e observações de 2.000 registros em menos de 300 ms', () => {
    const big = makeEpisodes(2000, { seed: 9, now: NOW, days: 730 }) as Episode[];
    const t0 = performance.now();
    for (const days of [30, 90, 365]) {
      const scoped = applyFilter(big, { period: { kind: 'last', days }, intensity: 'all' }, NOW);
      summarize(big, scoped, NOW);
      frequencySeries(scoped, { kind: 'last', days }, NOW);
      buildInsights(scoped);
    }
    summarize(big, big, NOW);
    frequencySeries(big, { kind: 'all' }, NOW);
    buildInsights(big);
    expect(performance.now() - t0).toBeLessThan(300);
  });

  it('localYmd do oráculo coincide com a data local', () => {
    expect(localYmd(NOW)).toBe('2026-12-17');
  });
});

describe('QA · bugs encontrados nos cálculos', () => {
  // QA-07 — antes, frequencySeries cortava a série em ~400 intervalos a partir do INÍCIO. Com um
  // registro de ano muito antigo (ex.: 1926 digitado no lugar de 2026), o gráfico "Tudo" mostrava
  // só 1926–1959 e as crises recentes sumiam. Agora, acima de 120 meses a série é agrupada por ano,
  // e o corte de proteção (se um dia for atingido) descarta o começo, nunca o fim.
  it('QA-07: série "Tudo" deve contar as crises recentes mesmo com um registro de 1926', () => {
    const list = [
      qaEp({ startAt: '1926-12-01T10:00' }),
      qaEp({ startAt: '2026-12-10T10:00' }),
      qaEp({ startAt: '2026-12-15T10:00' }),
    ];
    const f = frequencySeries(list, { kind: 'all' }, NOW);
    expect(f.buckets.reduce((s, b) => s + b.count, 0)).toBe(3);
    expect(f.granularity).toBe('year');
    expect(f.buckets[0]!.start).toBe('1926-01-01');
    expect(f.buckets.at(-1)).toEqual({ start: '2026-01-01', count: 2 });
    expect(f.buckets).toHaveLength(101);
  });

  it('QA-07: limite extremo (1900 a 2200) continua abaixo do corte e mantém o fim da série', () => {
    const list = [qaEp({ startAt: '1900-01-01T10:00' }), qaEp({ startAt: '2026-12-15T10:00' })];
    const f = frequencySeries(list, { kind: 'range', from: '1900-01-01', to: '2200-12-31' }, NOW);
    expect(f.granularity).toBe('year');
    expect(f.buckets.length).toBeLessThanOrEqual(400);
    expect(f.buckets.at(-1)!.start).toBe('2200-01-01');
    expect(f.buckets.reduce((s, x) => s + x.count, 0)).toBe(2);
  });

  it('até 120 meses a série continua mensal', () => {
    const f = frequencySeries([qaEp({ startAt: '2017-01-05T10:00' }), qaEp({ startAt: '2026-12-15T10:00' })], { kind: 'all' }, NOW);
    expect(f.granularity).toBe('month');
    expect(f.buckets).toHaveLength(120);
    expect(f.buckets.reduce((s, x) => s + x.count, 0)).toBe(2);
  });
});
