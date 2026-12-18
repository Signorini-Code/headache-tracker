/**
 * Utilitários de data/hora local sem fuso ("YYYY-MM-DDTHH:mm").
 *
 * Todas as funções são puras e determinísticas (recebem `now` quando precisam),
 * o que facilita os testes.
 *
 * Aritmética e validação usam só os COMPONENTES da data (ano, mês, dia, hora, minuto),
 * convertidos com `Date.UTC` como se fossem um relógio sem fuso. Nada aqui depende do fuso
 * do aparelho nem do horário de verão: o mesmo registro tem a mesma duração e a mesma
 * validade em qualquer lugar. O `Date` local só entra para converter o "agora" real em
 * hora de parede (`toLocalDateTime`, `minutesAgoLocal`).
 */
import { MONTH_ABBR, MONTH_NAMES, WEEKDAY_ABBR, WEEKDAY_NAMES } from './labels';

const LOCAL_DT_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^(\d{2}):(\d{2})$/;
const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(?:Z|[+-](\d{2}):(\d{2}))$/;

/** Intervalo de anos aceito em datas e timestamps (evita erros de digitação e valores forjados). */
export const MIN_YEAR = 1900;
export const MAX_YEAR = 2200;

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

const pad = (n: number) => String(n).padStart(2, '0');

export function isValidDate(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const m = DATE_RE.exec(value);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (y < MIN_YEAR || y > MAX_YEAR || mo < 1 || mo > 12 || d < 1) return false;
  return d <= daysInMonth(y, mo);
}

export function isValidTime(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const m = TIME_RE.exec(value);
  if (!m) return false;
  return Number(m[1]) <= 23 && Number(m[2]) <= 59;
}

export function isValidLocalDateTime(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const m = LOCAL_DT_RE.exec(value);
  if (!m) return false;
  return isValidDate(`${m[1]}-${m[2]}-${m[3]}`) && isValidTime(`${m[4]}:${m[5]}`);
}

/**
 * Timestamp ISO 8601 com fuso (`Z` ou `±HH:mm`). Os componentes são conferidos um a um
 * (31/02 é rejeitado em vez de "rolar" para março) e o ano precisa estar entre 1900 e 2200.
 */
export function isValidIsoTimestamp(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 40) return false;
  const m = ISO_RE.exec(value);
  if (!m) return false;
  if (!isValidDate(`${m[1]}-${m[2]}-${m[3]}`)) return false;
  if (!isValidTime(`${m[4]}:${m[5]}`)) return false;
  if (m[6] !== undefined && Number(m[6]) > 59) return false;
  if (m[7] !== undefined && (Number(m[7]) > 23 || Number(m[8]) > 59)) return false;
  return !Number.isNaN(Date.parse(value));
}

export function daysInMonth(year: number, month1: number): number {
  return new Date(Date.UTC(year, month1, 0)).getUTCDate();
}

/** Converte um Date (instante real) para "YYYY-MM-DDTHH:mm" no fuso local do aparelho. */
export function toLocalDateTime(date: Date): string {
  return `${toLocalDate(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function toLocalDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function toLocalTime(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Hora de parede de `minutes` minutos REAIS antes de `now` (atalhos "Há 30 min", "Há 1 hora").
 * A subtração é feita no instante e só depois convertida para a hora local, então o resultado
 * é correto também no dia em que o relógio pula ou repete uma hora.
 */
export function minutesAgoLocal(now: Date, minutes: number): string {
  return toLocalDateTime(new Date(now.getTime() - minutes * MINUTE_MS));
}

/**
 * Converte "YYYY-MM-DDTHH:mm" para um `Date` no fuso do aparelho. Use só para exibição; para
 * contas, prefira `minutesBetween`, `addMinutes` e `naiveTime` (independentes do fuso).
 */
export function parseLocalDateTime(value: string): Date | null {
  if (!isValidLocalDateTime(value)) return null;
  const m = LOCAL_DT_RE.exec(value)!;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
}

/** Converte "YYYY-MM-DD" para um `Date` à meia-noite local. Só para exibição. */
export function parseLocalDate(value: string): Date | null {
  const p = dateParts(value);
  return p && value.length === 10 ? new Date(p.year, p.month0, p.day) : null;
}

/** Componentes de uma data "YYYY-MM-DD" (aceita também "YYYY-MM-DDTHH:mm"), ou `null`. */
export function dateParts(value: string): { year: number; month0: number; day: number } | null {
  const date = value.slice(0, 10);
  if (!isValidDate(date)) return null;
  return { year: Number(date.slice(0, 4)), month0: Number(date.slice(5, 7)) - 1, day: Number(date.slice(8, 10)) };
}

/**
 * Milissegundos de um relógio sem fuso (componentes via `Date.UTC`) para "YYYY-MM-DD" ou
 * "YYYY-MM-DDTHH:mm". Serve para posicionar e comparar; nunca representa um instante real.
 */
export function naiveTime(value: string): number | null {
  if (value.length === 10) {
    const p = dateParts(value);
    return p ? Date.UTC(p.year, p.month0, p.day) : null;
  }
  if (!isValidLocalDateTime(value)) return null;
  const m = LOCAL_DT_RE.exec(value)!;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
}

function naiveDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

function naiveDateTime(ms: number): string {
  const d = new Date(ms);
  return `${naiveDate(ms)}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

export function datePart(localDateTime: string): string {
  return localDateTime.slice(0, 10);
}

export function timePart(localDateTime: string): string {
  return localDateTime.slice(11, 16);
}

export function joinDateTime(date: string, time: string): string {
  return `${date}T${time}`;
}

/**
 * Minutos de relógio de parede entre duas datas locais (aritmética de componentes).
 * O resultado não depende do fuso do aparelho: 00:30→01:00 dá 30 min em qualquer lugar,
 * mesmo num dia em que essa hora não existiu localmente. Num dia em que uma hora se repete
 * (fim do horário de verão), a conta também segue o relógio de parede e pode diferir do tempo
 * real decorrido; é o mesmo que a pessoa leria num diário de papel.
 */
export function minutesBetween(startLocal: string, endLocal: string): number | null {
  if (!isValidLocalDateTime(startLocal) || !isValidLocalDateTime(endLocal)) return null;
  return Math.round((naiveTime(endLocal)! - naiveTime(startLocal)!) / MINUTE_MS);
}

/** Soma minutos de relógio de parede (aritmética de componentes, sem fuso). */
export function addMinutes(localDateTime: string, minutes: number): string {
  const t = isValidLocalDateTime(localDateTime) ? naiveTime(localDateTime) : null;
  return t === null ? localDateTime : naiveDateTime(t + minutes * MINUTE_MS);
}

export function addDays(localDate: string, days: number): string {
  const p = dateParts(localDate);
  if (!p || localDate.length !== 10) return localDate;
  return naiveDate(Date.UTC(p.year, p.month0, p.day) + days * DAY_MS);
}

/** Número de dias de calendário de `from` até `to` (datas "YYYY-MM-DD"). */
export function daysBetweenDates(from: string, to: string): number {
  const a = dateParts(from);
  const b = dateParts(to);
  if (!a || !b) return 0;
  return Math.round((Date.UTC(b.year, b.month0, b.day) - Date.UTC(a.year, a.month0, a.day)) / DAY_MS);
}

/** Dia da semana (0 = domingo) de "YYYY-MM-DD" ou "YYYY-MM-DDTHH:mm". */
export function weekdayOf(localDateOrDateTime: string): number {
  const p = dateParts(localDateOrDateTime);
  return p ? new Date(Date.UTC(p.year, p.month0, p.day)).getUTCDay() : 0;
}

/** Primeiro dia do mês seguinte ("YYYY-MM-01"). */
export function nextMonthStart(localDate: string): string {
  const p = dateParts(localDate);
  if (!p) return localDate;
  return naiveDate(Date.UTC(p.year, p.month0 + 1, 1));
}

export function hourOf(localDateTime: string): number {
  return Number(localDateTime.slice(11, 13)) || 0;
}

/** "1h 25min", "45min", "2 dias 3h". */
export function formatDuration(minutes: number | null): string {
  if (minutes === null || !Number.isFinite(minutes) || minutes < 0) return '—';
  const total = Math.round(minutes);
  if (total < 60) return `${total}min`;
  const days = Math.floor(total / 1440);
  const hours = Math.floor((total % 1440) / 60);
  const mins = total % 60;
  if (days > 0) {
    const d = days === 1 ? '1 dia' : `${days} dias`;
    return hours > 0 ? `${d} ${hours}h` : d;
  }
  return mins > 0 ? `${hours}h ${pad(mins)}min` : `${hours}h`;
}

/** Como formatDuration, mas "menos de 1 min" no lugar de "0min" (mensagens para a pessoa, UX-23). */
export function formatElapsed(minutes: number | null): string {
  return minutes !== null && minutes >= 0 && minutes < 1 ? 'menos de 1 min' : formatDuration(minutes);
}

/** "terça-feira, 15 de dezembro" (ano incluído se diferente do ano de `now`). */
export function formatLongDate(localDate: string, now: Date = new Date()): string {
  const p = dateParts(localDate);
  if (!p) return localDate;
  const base = `${WEEKDAY_NAMES[weekdayOf(localDate)]}, ${p.day} de ${MONTH_NAMES[p.month0]}`;
  return p.year === now.getFullYear() ? base : `${base} de ${p.year}`;
}

/** "ter, 15 dez" (ano incluído se diferente do ano de `now`). */
export function formatShortDate(localDate: string, now: Date = new Date()): string {
  const p = dateParts(localDate);
  if (!p) return localDate;
  const base = `${WEEKDAY_ABBR[weekdayOf(localDate)]}, ${p.day} ${MONTH_ABBR[p.month0]}`;
  return p.year === now.getFullYear() ? base : `${base} ${p.year}`;
}

/** "Hoje", "Ontem" ou a data curta. */
export function formatRelativeDay(localDate: string, now: Date = new Date()): string {
  const diff = daysBetweenDates(localDate.slice(0, 10), toLocalDate(now));
  if (diff === 0) return 'Hoje';
  if (diff === 1) return 'Ontem';
  return formatShortDate(localDate, now);
}

export function formatMonthYear(year: number, month0: number): string {
  return `${MONTH_NAMES[month0]} de ${year}`;
}

export function formatNumber(value: number, decimals = 1): string {
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
}
