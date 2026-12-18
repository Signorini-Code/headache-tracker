import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMinutes,
  daysBetweenDates,
  formatDuration,
  formatRelativeDay,
  isValidDate,
  isValidIsoTimestamp,
  isValidLocalDateTime,
  isValidTime,
  minutesBetween,
  parseLocalDateTime,
  toLocalDateTime,
  weekdayOf,
} from '../../src/domain/datetime';
import { NOW } from './helpers';

describe('validação de datas', () => {
  it('aceita datas reais e rejeita impossíveis', () => {
    expect(isValidDate('2024-02-29')).toBe(true);
    expect(isValidDate('2023-02-29')).toBe(false);
    expect(isValidDate('2026-13-01')).toBe(false);
    expect(isValidDate('2026-04-31')).toBe(false);
    expect(isValidDate('26-04-01')).toBe(false);
    expect(isValidDate(20260401)).toBe(false);
  });

  it('valida horários', () => {
    expect(isValidTime('00:00')).toBe(true);
    expect(isValidTime('23:59')).toBe(true);
    expect(isValidTime('24:00')).toBe(false);
    expect(isValidTime('9:30')).toBe(false);
    expect(isValidTime('12:60')).toBe(false);
  });

  it('valida data e hora locais', () => {
    expect(isValidLocalDateTime('2026-12-17T08:05')).toBe(true);
    expect(isValidLocalDateTime('2026-12-17 08:05')).toBe(false);
    expect(isValidLocalDateTime('2026-12-17T08:05:00')).toBe(false);
    expect(isValidLocalDateTime('2026-02-30T08:05')).toBe(false);
  });

  it('valida timestamps ISO', () => {
    expect(isValidIsoTimestamp('2026-12-17T21:00:00.000Z')).toBe(true);
    expect(isValidIsoTimestamp('2026-12-17T21:00:00-03:00')).toBe(true);
    expect(isValidIsoTimestamp('ontem')).toBe(false);
    expect(isValidIsoTimestamp('2026-12-17')).toBe(false);
  });
});

describe('cálculos', () => {
  it('converte ida e volta sem fuso', () => {
    const d = parseLocalDateTime('2026-03-08T01:30')!;
    expect(toLocalDateTime(d)).toBe('2026-03-08T01:30');
  });

  it('calcula minutos entre datas, inclusive virando o dia', () => {
    expect(minutesBetween('2026-12-16T23:30', '2026-12-17T01:00')).toBe(90);
    expect(minutesBetween('2026-12-17T10:00', '2026-12-17T09:00')).toBe(-60);
    expect(minutesBetween('invalido', '2026-12-17T09:00')).toBeNull();
  });

  it('soma minutos e dias atravessando meses e anos', () => {
    expect(addMinutes('2026-12-31T23:50', 20)).toBe('2027-01-01T00:10');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(daysBetweenDates('2026-12-01', '2026-12-17')).toBe(16);
  });

  it('identifica o dia da semana', () => {
    expect(weekdayOf('2026-12-17T10:00')).toBe(4); // quinta-feira
    expect(weekdayOf('2026-12-20')).toBe(0); // domingo
  });

  it('formata durações', () => {
    expect(formatDuration(0)).toBe('0min');
    expect(formatDuration(45)).toBe('45min');
    expect(formatDuration(60)).toBe('1h');
    expect(formatDuration(85)).toBe('1h 25min');
    expect(formatDuration(1500)).toBe('1 dia 1h');
    expect(formatDuration(null)).toBe('—');
    expect(formatDuration(-5)).toBe('—');
  });

  it('formata dia relativo', () => {
    expect(formatRelativeDay('2026-12-17T08:00', NOW)).toBe('Hoje');
    expect(formatRelativeDay('2026-12-16T08:00', NOW)).toBe('Ontem');
    expect(formatRelativeDay('2026-12-15T08:00', NOW)).toBe('ter, 15 dez');
    expect(formatRelativeDay('2025-12-15T08:00', NOW)).toBe('seg, 15 dez 2025');
  });
});
