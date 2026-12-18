import type {
  CaffeineSource,
  FoodCategory,
  Level3,
  Location,
  PainType,
  SleepQuality,
  Theme,
} from './types';

export const LOCATION_LABELS: Record<Location, string> = {
  frontal: 'Testa',
  temporal_right: 'Têmpora direita',
  temporal_left: 'Têmpora esquerda',
  behind_eyes: 'Atrás dos olhos',
  top: 'Topo da cabeça',
  nape: 'Nuca',
  diffuse: 'Cabeça inteira',
  other: 'Outro lugar',
};

export const PAIN_TYPE_LABELS: Record<PainType, string> = {
  pressure: 'Pressão',
  throbbing: 'Pulsante',
  stabbing: 'Pontada',
  tightening: 'Aperto',
  other: 'Outra',
};

export const FOOD_CATEGORY_LABELS: Record<FoodCategory, string> = {
  light_meal: 'Refeição leve',
  heavy_meal: 'Refeição pesada',
  bread_pasta: 'Pães e massas',
  sweets: 'Doces ou chocolate',
  dairy: 'Queijos e laticínios',
  processed_meat: 'Embutidos',
  fried: 'Frituras',
  fast_food: 'Fast food',
  fruit: 'Frutas',
  alcohol: 'Bebida alcoólica',
  other: 'Outros',
};

export const CAFFEINE_SOURCE_LABELS: Record<CaffeineSource, string> = {
  tea: 'Chá',
  soda: 'Refrigerante',
  energy_drink: 'Energético',
  other: 'Outra',
};

export const SLEEP_LABELS: Record<SleepQuality, string> = {
  bad: 'Ruim',
  ok: 'Regular',
  good: 'Boa',
};

export const WATER_LABELS: Record<Level3, string> = {
  low: 'Pouca',
  medium: 'Normal',
  high: 'Bastante',
};

export const STRESS_LABELS: Record<Level3, string> = {
  low: 'Baixo',
  medium: 'Moderado',
  high: 'Alto',
};

export const THEME_LABELS: Record<Theme, string> = {
  system: 'Automático',
  light: 'Claro',
  dark: 'Escuro',
};

/** Âncoras verbais comuns da escala numérica de dor (0–10). Descritivas, não diagnósticas. */
export function intensityLabel(value: number): string {
  if (value <= 0) return 'Sem dor';
  if (value <= 3) return 'Leve';
  if (value <= 6) return 'Moderada';
  if (value <= 9) return 'Forte';
  return 'A pior possível';
}

export type IntensityBand = 'none' | 'mild' | 'moderate' | 'severe';

export function intensityBand(value: number): IntensityBand {
  if (value <= 0) return 'none';
  if (value <= 3) return 'mild';
  if (value <= 6) return 'moderate';
  return 'severe';
}

export const INTENSITY_BAND_LABELS: Record<IntensityBand, string> = {
  none: 'Sem dor (0)',
  mild: 'Leve (1–3)',
  moderate: 'Moderada (4–6)',
  severe: 'Forte (7–10)',
};

export const WEEKDAY_NAMES = [
  'domingo',
  'segunda-feira',
  'terça-feira',
  'quarta-feira',
  'quinta-feira',
  'sexta-feira',
  'sábado',
] as const;

export const WEEKDAY_SHORT = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'] as const;
export const WEEKDAY_ABBR = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'] as const;

export const MONTH_NAMES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
] as const;

export const MONTH_ABBR = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
] as const;

export type DayPart = 'dawn' | 'morning' | 'afternoon' | 'night';

export const DAY_PART_LABELS: Record<DayPart, string> = {
  dawn: 'de madrugada (0h–6h)',
  morning: 'de manhã (6h–12h)',
  afternoon: 'à tarde (12h–18h)',
  night: 'à noite (18h–24h)',
};

export function dayPartOf(hour: number): DayPart {
  if (hour < 6) return 'dawn';
  if (hour < 12) return 'morning';
  if (hour < 18) return 'afternoon';
  return 'night';
}
