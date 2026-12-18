/**
 * Modelo de dados do Headache Tracker (esquema v1).
 *
 * Convenções:
 * - Datas/horas do episódio: hora local sem fuso, formato "YYYY-MM-DDTHH:mm".
 * - Horários aproximados (refeição, café, remédio): "HH:mm".
 * - `null` = "não informado" (diferente de `false`, que significa "não").
 */

export const LOCATIONS = [
  'frontal',
  'temporal_right',
  'temporal_left',
  'behind_eyes',
  'top',
  'nape',
  'diffuse',
  'other',
] as const;
export type Location = (typeof LOCATIONS)[number];

export const PAIN_TYPES = ['pressure', 'throbbing', 'stabbing', 'tightening', 'other'] as const;
export type PainType = (typeof PAIN_TYPES)[number];

export const FOOD_CATEGORIES = [
  'light_meal',
  'heavy_meal',
  'bread_pasta',
  'sweets',
  'dairy',
  'processed_meat',
  'fried',
  'fast_food',
  'fruit',
  'alcohol',
  'other',
] as const;
export type FoodCategory = (typeof FOOD_CATEGORIES)[number];

export const CAFFEINE_SOURCES = ['tea', 'soda', 'energy_drink', 'other'] as const;
export type CaffeineSource = (typeof CAFFEINE_SOURCES)[number];

export const LEVELS = ['low', 'medium', 'high'] as const;
export type Level3 = (typeof LEVELS)[number];

export const SLEEP_QUALITIES = ['bad', 'ok', 'good'] as const;
export type SleepQuality = (typeof SLEEP_QUALITIES)[number];

export const THEMES = ['system', 'light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

export interface MedicationItem {
  name: string;
  time: string | null;
}

export interface FoodInfo {
  ate: boolean | null;
  lastMealTime: string | null;
  description: string;
  categories: FoodCategory[];
}

export interface CaffeineInfo {
  coffee: boolean | null;
  coffeeCups: number | null;
  coffeeTime: string | null;
  otherSources: CaffeineSource[];
}

export interface FactorsInfo {
  sleepQuality: SleepQuality | null;
  sleepHours: number | null;
  water: Level3 | null;
  stress: Level3 | null;
  exercise: boolean | null;
  screens: boolean | null;
}

export interface MedicationInfo {
  taken: boolean | null;
  items: MedicationItem[];
}

export interface Episode {
  id: string;
  createdAt: string;
  updatedAt: string;
  startAt: string;
  endAt: string | null;
  ongoing: boolean;
  intensity: number;
  locations: Location[];
  locationOther: string;
  painTypes: PainType[];
  painTypeOther: string;
  notes: string;
  food: FoodInfo;
  caffeine: CaffeineInfo;
  factors: FactorsInfo;
  medication: MedicationInfo;
}

export interface Settings {
  theme: Theme;
  lastBackupAt: string | null;
}

export const DEFAULT_SETTINGS: Settings = Object.freeze({
  theme: 'system',
  lastBackupAt: null,
}) as Settings;

/** Limites de validação compartilhados pelo formulário, banco e importação. */
export const LIMITS = Object.freeze({
  notes: 2000,
  shortText: 200,
  foodDescription: 1000,
  medicationItems: 10,
  coffeeCupsMax: 20,
  sleepHoursMax: 24,
  intensityMin: 0,
  intensityMax: 10,
  /** Duração máxima aceita para uma crise (14 dias), em minutos. */
  maxDurationMinutes: 14 * 24 * 60,
});
