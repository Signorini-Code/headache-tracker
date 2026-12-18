import { describe, expect, it } from 'vitest';
import { buildInsights, MIN_INSIGHT_SAMPLE, minutesSinceMeal } from '../../src/domain/insights';
import type { Episode } from '../../src/domain/types';
import { ep } from './helpers';

function withCoffee(coffee: boolean | null, intensity: number, day: number): Episode {
  const e = ep({ startAt: `2026-12-${String(day).padStart(2, '0')}T10:00`, intensity });
  return { ...e, caffeine: { ...e.caffeine, coffee } };
}

describe('observações', () => {
  it('não diz nada com menos registros que o mínimo', () => {
    const few = Array.from({ length: MIN_INSIGHT_SAMPLE - 1 }, (_, i) => withCoffee(true, 5, i + 1));
    expect(buildInsights(few)).toEqual([]);
  });

  it('conta apenas registros com a informação preenchida', () => {
    const list = [
      ...[1, 2, 3, 4, 5, 6].map((d) => withCoffee(true, 7, d)),
      ...[7, 8, 9, 10].map((d) => withCoffee(false, 4, d)),
      ...[11, 12].map((d) => withCoffee(null, 9, d)),
    ];
    const coffee = buildInsights(list).find((i) => i.id === 'coffee');
    expect(coffee?.text).toBe('Em 6 de 10 crises com essa informação, houve consumo de café.');
    expect(coffee?.basis).toBe(10);
  });

  it('compara intensidade só com grupos de tamanho mínimo', () => {
    const list = [
      ...[1, 2, 3, 4, 5, 6].map((d) => withCoffee(true, 7, d)),
      ...[7, 8, 9].map((d) => withCoffee(false, 4, d)),
    ];
    const cmp = buildInsights(list).find((i) => i.id === 'coffeeIntensity');
    expect(cmp?.text).toBe('Intensidade média de 7 nas crises com café (6 crises) e de 4 nas crises sem café (3 crises).');

    const unbalanced = [...[1, 2, 3, 4, 5, 6].map((d) => withCoffee(true, 7, d)), withCoffee(false, 2, 7), withCoffee(false, 3, 8)];
    expect(buildInsights(unbalanced).find((i) => i.id === 'coffeeIntensity')).toBeUndefined();
  });

  it('nunca usa linguagem de causalidade ou diagnóstico', () => {
    const list = Array.from({ length: 12 }, (_, i) => {
      const e = withCoffee(i % 2 === 0, (i % 10) + 1, i + 1);
      return {
        ...e,
        locations: ['frontal' as const],
        painTypes: ['throbbing' as const],
        food: { ate: i % 3 === 0, lastMealTime: '08:00', description: '', categories: ['sweets' as const] },
        factors: { sleepQuality: 'bad' as const, sleepHours: 6, water: 'low' as const, stress: 'high' as const, exercise: false, screens: true },
        medication: { taken: true, items: [{ name: 'Remédio X', time: null }] },
      };
    });
    const texts = buildInsights(list).map((i) => i.text.toLowerCase());
    expect(texts.length).toBeGreaterThan(8);
    for (const t of texts) {
      expect(t).not.toMatch(/caus|gatilho|provoc|desencade|diagn|risco|culpa|por causa|leva a|resulta/);
      expect(t).toMatch(/\d/); // toda frase traz números
    }
  });

  it('calcula intervalo desde a refeição, inclusive do dia anterior', () => {
    const e = ep({ startAt: '2026-12-17T02:00' });
    expect(minutesSinceMeal({ ...e, food: { ...e.food, lastMealTime: '21:00' } })).toBe(300);
    expect(minutesSinceMeal({ ...e, food: { ...e.food, lastMealTime: '01:30' } })).toBe(30);
    expect(minutesSinceMeal(e)).toBeNull();
  });

  it('não aponta "mais frequente" quando há empate', () => {
    const list = Array.from({ length: 6 }, (_, i) => ({
      ...ep({ startAt: `2026-12-0${i + 1}T10:00` }),
      locations: [i % 2 === 0 ? ('frontal' as const) : ('nape' as const)],
    }));
    expect(buildInsights(list).find((i) => i.id === 'location')).toBeUndefined();
  });
});
