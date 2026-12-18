/**
 * Observações descritivas sobre os registros.
 *
 * Regras de linguagem (não negociáveis):
 * - Descrever o que aconteceu NOS REGISTROS, nunca afirmar causa, gatilho ou diagnóstico.
 * - Toda frase traz a contagem que a sustenta ("6 de 10 crises com essa informação").
 * - Só contam registros em que a informação foi preenchida (`null` = não informado).
 * - Nada é dito com menos de MIN_INSIGHT_SAMPLE registros informativos (inclusive o remédio mais
 *   registrado, UX-19); comparações de intensidade exigem MIN_GROUP_SAMPLE em cada grupo.
 * - Vocabulário do app: "remédio", nunca "medicamento" (UX-18).
 */
import { formatDuration, formatNumber, minutesBetween, timePart } from './datetime';
import {
  FOOD_CATEGORY_LABELS,
  LOCATION_LABELS,
  PAIN_TYPE_LABELS,
  SLEEP_LABELS,
  STRESS_LABELS,
  WATER_LABELS,
} from './labels';
import type { Episode, Level3, SleepQuality } from './types';

export const MIN_INSIGHT_SAMPLE = 5;
export const MIN_GROUP_SAMPLE = 3;

export type InsightGroup = 'pain' | 'caffeine' | 'food' | 'routine' | 'medication';

export const INSIGHT_GROUP_LABELS: Record<InsightGroup, string> = {
  pain: 'A dor',
  caffeine: 'Café e cafeína',
  food: 'Alimentação',
  routine: 'Sono e rotina',
  medication: 'Remédios',
};

export interface Insight {
  id: string;
  group: InsightGroup;
  text: string;
  /** Quantidade de registros que sustentam a frase. */
  basis: number;
}

const fmt1 = (n: number) => formatNumber(n, 1);
const avg = (ns: number[]) => ns.reduce((s, n) => s + n, 0) / ns.length;

function crises(n: number): string {
  return n === 1 ? '1 crise' : `${n} crises`;
}

function ratioSentence(yes: number, informed: number, what: string): string {
  return `Em ${yes} de ${informed} crises com essa informação, ${what}.`;
}

function topCount<T extends string>(values: T[][]): { key: T; count: number; tie: boolean } | null {
  const counts = new Map<T, number>();
  for (const arr of values) for (const v of arr) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best: T | null = null;
  let bestN = 0;
  let tie = false;
  for (const [k, n] of counts) {
    if (n > bestN) {
      best = k;
      bestN = n;
      tie = false;
    } else if (n === bestN) {
      tie = true;
    }
  }
  return best === null ? null : { key: best, count: bestN, tie };
}

function distribution<T extends string>(
  values: T[],
  order: readonly T[],
  labels: Record<T, string>,
): string {
  return order
    .filter((k) => values.includes(k))
    .map((k) => `${labels[k].toLowerCase()} em ${values.filter((v) => v === k).length}`)
    .join(', ');
}

function compareIntensity(
  list: readonly Episode[],
  isA: (e: Episode) => boolean | null,
  labelA: string,
  labelB: string,
): { text: string; basis: number } | null {
  const a: number[] = [];
  const b: number[] = [];
  for (const e of list) {
    const r = isA(e);
    if (r === true) a.push(e.intensity);
    else if (r === false) b.push(e.intensity);
  }
  if (a.length < MIN_GROUP_SAMPLE || b.length < MIN_GROUP_SAMPLE) return null;
  return {
    text: `Intensidade média de ${fmt1(avg(a))} ${labelA} (${crises(a.length)}) e de ${fmt1(avg(b))} ${labelB} (${crises(b.length)}).`,
    basis: a.length + b.length,
  };
}

/** Minutos entre a última refeição ("HH:mm") e o início; refeição "depois" do início = dia anterior. */
export function minutesSinceMeal(e: Episode): number | null {
  if (!e.food.lastMealTime) return null;
  const start = timePart(e.startAt);
  const m = minutesBetween(`2000-01-02T${e.food.lastMealTime}`, `2000-01-02T${start}`);
  if (m === null) return null;
  return m >= 0 ? m : m + 1440;
}

export function buildInsights(list: readonly Episode[]): Insight[] {
  const out: Insight[] = [];
  const push = (id: string, group: InsightGroup, text: string, basis: number) =>
    out.push({ id, group, text, basis });

  if (list.length < MIN_INSIGHT_SAMPLE) return out;

  // --- A dor ---------------------------------------------------------------
  const withLoc = list.filter((e) => e.locations.length > 0);
  if (withLoc.length >= MIN_INSIGHT_SAMPLE) {
    const top = topCount(withLoc.map((e) => e.locations));
    if (top && !top.tie && top.count >= 2) {
      push(
        'location',
        'pain',
        `A localização mais registrada foi "${LOCATION_LABELS[top.key]}": ${top.count} de ${withLoc.length} crises com localização informada.`,
        withLoc.length,
      );
    }
  }
  const withType = list.filter((e) => e.painTypes.length > 0);
  if (withType.length >= MIN_INSIGHT_SAMPLE) {
    const top = topCount(withType.map((e) => e.painTypes));
    if (top && !top.tie && top.count >= 2) {
      push(
        'painType',
        'pain',
        `O tipo de dor mais registrado foi "${PAIN_TYPE_LABELS[top.key]}": ${top.count} de ${withType.length} crises com tipo informado.`,
        withType.length,
      );
    }
  }

  // --- Café e cafeína --------------------------------------------------------
  const coffeeInformed = list.filter((e) => e.caffeine.coffee !== null);
  if (coffeeInformed.length >= MIN_INSIGHT_SAMPLE) {
    const yes = coffeeInformed.filter((e) => e.caffeine.coffee === true).length;
    push('coffee', 'caffeine', ratioSentence(yes, coffeeInformed.length, 'houve consumo de café'), coffeeInformed.length);
    const cmp = compareIntensity(list, (e) => e.caffeine.coffee, 'nas crises com café', 'nas crises sem café');
    if (cmp) push('coffeeIntensity', 'caffeine', cmp.text, cmp.basis);
  }
  const otherCaffeine = list.filter((e) => e.caffeine.otherSources.length > 0).length;
  if (otherCaffeine > 0) {
    push(
      'otherCaffeine',
      'caffeine',
      `Outras fontes de cafeína (chá, refrigerante, energético ou outra) aparecem em ${otherCaffeine} dos ${list.length} registros do período.`,
      list.length,
    );
  }

  // --- Alimentação -----------------------------------------------------------
  const ateInformed = list.filter((e) => e.food.ate !== null);
  if (ateInformed.length >= MIN_INSIGHT_SAMPLE) {
    const notAte = ateInformed.filter((e) => e.food.ate === false).length;
    push('ate', 'food', ratioSentence(notAte, ateInformed.length, 'não houve refeição antes da dor'), ateInformed.length);
  }
  const mealGaps = list.map(minutesSinceMeal).filter((m): m is number => m !== null);
  if (mealGaps.length >= MIN_INSIGHT_SAMPLE) {
    push(
      'mealGap',
      'food',
      `Nas ${mealGaps.length} crises com horário da última refeição, o intervalo médio entre a refeição e o início da dor foi de ${formatDuration(avg(mealGaps))}.`,
      mealGaps.length,
    );
  }
  const withCat = list.filter((e) => e.food.categories.length > 0);
  if (withCat.length >= MIN_INSIGHT_SAMPLE) {
    const top = topCount(withCat.map((e) => e.food.categories));
    if (top && !top.tie && top.count >= 2) {
      push(
        'foodCategory',
        'food',
        `A categoria de alimento mais registrada foi "${FOOD_CATEGORY_LABELS[top.key]}": ${top.count} de ${withCat.length} crises com categorias informadas.`,
        withCat.length,
      );
    }
  }

  // --- Sono e rotina ---------------------------------------------------------
  const sleepQ = list.map((e) => e.factors.sleepQuality).filter((v): v is SleepQuality => v !== null);
  if (sleepQ.length >= MIN_INSIGHT_SAMPLE) {
    push(
      'sleepQuality',
      'routine',
      `Qualidade do sono em ${sleepQ.length} registros: ${distribution(sleepQ, ['bad', 'ok', 'good'], SLEEP_LABELS)}.`,
      sleepQ.length,
    );
    const cmp = compareIntensity(
      list,
      (e) => (e.factors.sleepQuality === null ? null : e.factors.sleepQuality === 'bad'),
      'quando o sono foi marcado como ruim',
      'nas demais',
    );
    if (cmp) push('sleepIntensity', 'routine', cmp.text, cmp.basis);
  }
  const sleepH = list.map((e) => e.factors.sleepHours).filter((v): v is number => v !== null);
  if (sleepH.length >= MIN_INSIGHT_SAMPLE) {
    push(
      'sleepHours',
      'routine',
      `Média de ${fmt1(avg(sleepH))} horas de sono registradas em ${sleepH.length} crises.`,
      sleepH.length,
    );
  }
  const stress = list.map((e) => e.factors.stress).filter((v): v is Level3 => v !== null);
  if (stress.length >= MIN_INSIGHT_SAMPLE) {
    push(
      'stress',
      'routine',
      `Estresse percebido em ${stress.length} registros: ${distribution(stress, ['high', 'medium', 'low'], STRESS_LABELS)}.`,
      stress.length,
    );
    const cmp = compareIntensity(
      list,
      (e) => (e.factors.stress === null ? null : e.factors.stress === 'high'),
      'com estresse alto',
      'nas demais',
    );
    if (cmp) push('stressIntensity', 'routine', cmp.text, cmp.basis);
  }
  const water = list.map((e) => e.factors.water).filter((v): v is Level3 => v !== null);
  if (water.length >= MIN_INSIGHT_SAMPLE) {
    push(
      'water',
      'routine',
      `Consumo de água em ${water.length} registros: ${distribution(water, ['low', 'medium', 'high'], WATER_LABELS)}.`,
      water.length,
    );
  }
  const screensInformed = list.filter((e) => e.factors.screens !== null);
  if (screensInformed.length >= MIN_INSIGHT_SAMPLE) {
    const yes = screensInformed.filter((e) => e.factors.screens === true).length;
    push('screens', 'routine', ratioSentence(yes, screensInformed.length, 'houve tempo prolongado em telas'), screensInformed.length);
  }
  const exerciseInformed = list.filter((e) => e.factors.exercise !== null);
  if (exerciseInformed.length >= MIN_INSIGHT_SAMPLE) {
    const yes = exerciseInformed.filter((e) => e.factors.exercise === true).length;
    push('exercise', 'routine', ratioSentence(yes, exerciseInformed.length, 'houve atividade física'), exerciseInformed.length);
  }

  // --- Remédios ----------------------------------------------------------------
  const medInformed = list.filter((e) => e.medication.taken !== null);
  if (medInformed.length >= MIN_INSIGHT_SAMPLE) {
    const yes = medInformed.filter((e) => e.medication.taken === true).length;
    push('medication', 'medication', ratioSentence(yes, medInformed.length, 'foi usado remédio para a dor'), medInformed.length);
  }
  // Nomes comparados sem diferenciar maiúsculas; exibidos com a grafia mais usada.
  const spellings = new Map<string, Map<string, number>>();
  const names = list
    .filter((e) => e.medication.taken === true)
    .map((e) => {
      const keys = new Set<string>();
      for (const item of e.medication.items) {
        const name = item.name.trim();
        if (!name) continue;
        const key = name.toLocaleLowerCase('pt-BR');
        keys.add(key);
        const sp = spellings.get(key) ?? new Map<string, number>();
        sp.set(name, (sp.get(name) ?? 0) + 1);
        spellings.set(key, sp);
      }
      return [...keys];
    });
  const namedCount = names.filter((n) => n.length > 0).length;
  if (namedCount >= MIN_INSIGHT_SAMPLE) {
    const top = topCount(names);
    if (top && !top.tie && top.count >= 2) {
      const shown = [...(spellings.get(top.key) ?? new Map([[top.key, 1]]))].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]![0];
      push(
        'medicationName',
        'medication',
        `O remédio mais registrado foi "${shown}": ${top.count} de ${namedCount} crises com nome do remédio.`,
        namedCount,
      );
    }
  }

  return out;
}
