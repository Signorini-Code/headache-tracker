/**
 * Validação estrita e sanitização de episódios e ajustes vindos de fontes não confiáveis
 * (arquivo de backup importado, dados lidos do banco).
 *
 * Política:
 * - O resultado é sempre um objeto NOVO, montado campo a campo (chaves desconhecidas,
 *   `__proto__`, `constructor` etc. nunca são copiadas).
 * - Campo ausente (`undefined`) em blocos opcionais → valor padrão.
 * - Campo presente com tipo/valor errado → erro descritivo em pt-BR.
 * - Textos: aparados, sem caracteres de controle (exceto quebra de linha e tab) nem controles
 *   de direção bidi, com limite.
 * - Timestamps (`createdAt`, `updatedAt`): ISO 8601 com data real e ano entre 1900 e 2200.
 */
import { isValidIsoTimestamp, isValidLocalDateTime, isValidTime, minutesBetween } from './datetime';
import type {
  CaffeineInfo,
  Episode,
  FactorsInfo,
  FoodInfo,
  MedicationInfo,
  MedicationItem,
  Settings,
} from './types';
import {
  CAFFEINE_SOURCES,
  FOOD_CATEGORIES,
  LEVELS,
  LIMITS,
  LOCATIONS,
  PAIN_TYPES,
  SLEEP_QUALITIES,
  THEMES,
} from './types';

export type Result<T> = { ok: true; value: T } | { ok: false; errors: string[] };

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
// Controles C0 (exceto tab e quebra de linha), DEL e controles de direção bidi
// (U+202A–U+202E e U+2066–U+2069), que podem inverter visualmente um texto importado.
// eslint-disable-next-line no-control-regex
const CONTROL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g;

export function isPlainObject(v: unknown): v is Record<string, unknown> {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

export function cleanText(value: string, max: number): string {
  return value.replace(/\r\n?/g, '\n').replace(CONTROL_RE, '').trim().slice(0, max);
}

/** Coletor de erros com prefixo de contexto ("Registro 3", "campo food"). */
class Checker {
  errors: string[] = [];
  constructor(private readonly where: string) {}

  fail(field: string, message: string): void {
    this.errors.push(`${this.where}: o campo "${field}" ${message}`);
  }

  text(obj: Record<string, unknown>, key: string, max: number, path = key): string {
    const v = obj[key];
    if (v === undefined || v === null) return '';
    if (typeof v !== 'string') {
      this.fail(path, 'deve ser um texto.');
      return '';
    }
    if (v.length > max * 4) {
      this.fail(path, `é longo demais (máximo de ${max} caracteres).`);
      return '';
    }
    return cleanText(v, max);
  }

  boolOrNull(obj: Record<string, unknown>, key: string, path = key): boolean | null {
    const v = obj[key];
    if (v === undefined || v === null) return null;
    if (typeof v !== 'boolean') {
      this.fail(path, 'deve ser verdadeiro, falso ou nulo.');
      return null;
    }
    return v;
  }

  timeOrNull(obj: Record<string, unknown>, key: string, path = key): string | null {
    const v = obj[key];
    if (v === undefined || v === null || v === '') return null;
    if (!isValidTime(v)) {
      this.fail(path, 'deve ser um horário no formato HH:mm.');
      return null;
    }
    return v;
  }

  numberOrNull(
    obj: Record<string, unknown>,
    key: string,
    min: number,
    max: number,
    path = key,
    step = 0.5,
  ): number | null {
    const v = obj[key];
    if (v === undefined || v === null) return null;
    if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) {
      this.fail(path, `deve ser um número entre ${min} e ${max}.`);
      return null;
    }
    return Math.round(v / step) * step;
  }

  enumOrNull<T extends string>(
    obj: Record<string, unknown>,
    key: string,
    allowed: readonly T[],
    path = key,
  ): T | null {
    const v = obj[key];
    if (v === undefined || v === null) return null;
    if (typeof v !== 'string' || !(allowed as readonly string[]).includes(v)) {
      this.fail(path, `tem um valor desconhecido.`);
      return null;
    }
    return v as T;
  }

  enumArray<T extends string>(
    obj: Record<string, unknown>,
    key: string,
    allowed: readonly T[],
    path = key,
  ): T[] {
    const v = obj[key];
    if (v === undefined || v === null) return [];
    if (!Array.isArray(v) || v.length > allowed.length * 2) {
      this.fail(path, 'deve ser uma lista de opções.');
      return [];
    }
    const out: T[] = [];
    for (const item of v) {
      if (typeof item !== 'string' || !(allowed as readonly string[]).includes(item)) {
        this.fail(path, 'contém uma opção desconhecida.');
        return [];
      }
      if (!out.includes(item as T)) out.push(item as T);
    }
    // Ordem canônica (a da lista de opções) para comparação estável.
    return allowed.filter((a) => out.includes(a));
  }

  section(obj: Record<string, unknown>, key: string): Record<string, unknown> {
    const v = obj[key];
    if (v === undefined || v === null) return {};
    if (!isPlainObject(v)) {
      this.fail(key, 'deve ser um objeto.');
      return {};
    }
    return v;
  }
}

export function parseEpisode(raw: unknown, where = 'Registro'): Result<Episode> {
  const c = new Checker(where);
  if (!isPlainObject(raw)) {
    return { ok: false, errors: [`${where}: não é um registro de crise válido.`] };
  }

  const id = raw.id;
  if (typeof id !== 'string' || !ID_RE.test(id)) c.fail('id', 'está ausente ou inválido.');

  const createdAt = raw.createdAt;
  const updatedAt = raw.updatedAt;
  if (!isValidIsoTimestamp(createdAt)) c.fail('createdAt', 'deve ser uma data ISO 8601.');
  if (!isValidIsoTimestamp(updatedAt)) c.fail('updatedAt', 'deve ser uma data ISO 8601.');

  const startAt = raw.startAt;
  if (!isValidLocalDateTime(startAt)) {
    c.fail('startAt', 'deve ser uma data e hora válidas (AAAA-MM-DDTHH:mm).');
  }

  let endAt: string | null = null;
  if (raw.endAt !== undefined && raw.endAt !== null) {
    if (!isValidLocalDateTime(raw.endAt)) {
      c.fail('endAt', 'deve ser uma data e hora válidas (AAAA-MM-DDTHH:mm) ou nulo.');
    } else {
      endAt = raw.endAt;
      if (isValidLocalDateTime(startAt)) {
        const d = minutesBetween(startAt, endAt);
        if (d === null || d < 0) c.fail('endAt', 'é anterior ao início.');
        else if (d > LIMITS.maxDurationMinutes) c.fail('endAt', 'indica duração maior que 14 dias.');
      }
    }
  }

  let ongoing = false;
  if (raw.ongoing !== undefined && raw.ongoing !== null) {
    if (typeof raw.ongoing !== 'boolean') c.fail('ongoing', 'deve ser verdadeiro ou falso.');
    else ongoing = raw.ongoing;
  }
  if (ongoing && endAt !== null) c.fail('ongoing', 'não pode ser verdadeiro quando há término.');

  const intensity = raw.intensity;
  if (
    typeof intensity !== 'number' ||
    !Number.isInteger(intensity) ||
    intensity < LIMITS.intensityMin ||
    intensity > LIMITS.intensityMax
  ) {
    c.fail('intensity', 'deve ser um número inteiro de 0 a 10.');
  }

  const locations = c.enumArray(raw, 'locations', LOCATIONS);
  const painTypes = c.enumArray(raw, 'painTypes', PAIN_TYPES);
  const locationOther = c.text(raw, 'locationOther', LIMITS.shortText);
  const painTypeOther = c.text(raw, 'painTypeOther', LIMITS.shortText);
  const notes = c.text(raw, 'notes', LIMITS.notes);

  const f = c.section(raw, 'food');
  const food: FoodInfo = {
    ate: c.boolOrNull(f, 'ate', 'food.ate'),
    lastMealTime: c.timeOrNull(f, 'lastMealTime', 'food.lastMealTime'),
    description: c.text(f, 'description', LIMITS.foodDescription, 'food.description'),
    categories: c.enumArray(f, 'categories', FOOD_CATEGORIES, 'food.categories'),
  };

  const k = c.section(raw, 'caffeine');
  const caffeine: CaffeineInfo = {
    coffee: c.boolOrNull(k, 'coffee', 'caffeine.coffee'),
    coffeeCups: c.numberOrNull(k, 'coffeeCups', 0, LIMITS.coffeeCupsMax, 'caffeine.coffeeCups'),
    coffeeTime: c.timeOrNull(k, 'coffeeTime', 'caffeine.coffeeTime'),
    otherSources: c.enumArray(k, 'otherSources', CAFFEINE_SOURCES, 'caffeine.otherSources'),
  };

  const x = c.section(raw, 'factors');
  const factors: FactorsInfo = {
    sleepQuality: c.enumOrNull(x, 'sleepQuality', SLEEP_QUALITIES, 'factors.sleepQuality'),
    sleepHours: c.numberOrNull(x, 'sleepHours', 0, LIMITS.sleepHoursMax, 'factors.sleepHours'),
    water: c.enumOrNull(x, 'water', LEVELS, 'factors.water'),
    stress: c.enumOrNull(x, 'stress', LEVELS, 'factors.stress'),
    exercise: c.boolOrNull(x, 'exercise', 'factors.exercise'),
    screens: c.boolOrNull(x, 'screens', 'factors.screens'),
  };

  const m = c.section(raw, 'medication');
  const items: MedicationItem[] = [];
  const rawItems = m.items;
  if (rawItems !== undefined && rawItems !== null) {
    if (!Array.isArray(rawItems) || rawItems.length > LIMITS.medicationItems) {
      c.fail('medication.items', `deve ser uma lista com até ${LIMITS.medicationItems} itens.`);
    } else {
      rawItems.forEach((it, i) => {
        if (!isPlainObject(it)) {
          c.fail(`medication.items[${i}]`, 'deve ser um objeto.');
          return;
        }
        const name = c.text(it, 'name', LIMITS.shortText, `medication.items[${i}].name`);
        const time = c.timeOrNull(it, 'time', `medication.items[${i}].time`);
        if (name) items.push({ name, time });
      });
    }
  }
  const medication: MedicationInfo = {
    taken: c.boolOrNull(m, 'taken', 'medication.taken'),
    items,
  };

  if (c.errors.length > 0) return { ok: false, errors: c.errors };

  return {
    ok: true,
    value: {
      id: id as string,
      createdAt: createdAt as string,
      updatedAt: updatedAt as string,
      startAt: startAt as string,
      endAt,
      ongoing,
      intensity: intensity as number,
      locations,
      locationOther: locations.includes('other') ? locationOther : '',
      painTypes,
      painTypeOther: painTypes.includes('other') ? painTypeOther : '',
      notes,
      food,
      caffeine,
      factors,
      medication,
    },
  };
}

export function parseSettings(raw: unknown): Result<Settings> {
  if (raw === undefined || raw === null) {
    return { ok: true, value: { theme: 'system', lastBackupAt: null } };
  }
  if (!isPlainObject(raw)) return { ok: false, errors: ['Ajustes: formato inválido.'] };
  const c = new Checker('Ajustes');
  const theme = c.enumOrNull(raw, 'theme', THEMES) ?? 'system';
  let lastBackupAt: string | null = null;
  if (raw.lastBackupAt !== undefined && raw.lastBackupAt !== null) {
    if (!isValidIsoTimestamp(raw.lastBackupAt)) c.fail('lastBackupAt', 'deve ser uma data ISO 8601.');
    else lastBackupAt = raw.lastBackupAt;
  }
  if (c.errors.length > 0) return { ok: false, errors: c.errors };
  return { ok: true, value: { theme, lastBackupAt } };
}
