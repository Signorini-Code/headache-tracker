/**
 * QA — datas incorretas, campos inválidos, dados ausentes e entradas maliciosas
 * (regras do domínio usadas pelo formulário, pelo banco e pela importação).
 */
import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMinutes,
  formatDuration,
  isValidIsoTimestamp,
  isValidLocalDateTime,
  minutesBetween,
} from '../../src/domain/datetime';
import { checkEpisodeForSave, durationMinutes, elapsedMinutes } from '../../src/domain/episode';
import { parseEpisode } from '../../src/domain/validation';
import { qaEp } from './qa-helpers';

const NOW = new Date(2026, 11, 17, 12, 0);

const issues = (o: Parameters<typeof qaEp>[0]) => checkEpisodeForSave(qaEp(o), NOW).map((i) => `${i.field}: ${i.message}`);

describe('QA · datas incorretas no formulário', () => {
  it.each(['2026-02-31T10:00', '2026-02-29T10:00', '2025-04-31T10:00', '2026-13-01T10:00', '2026-00-10T10:00', '2026-12-17T24:00', '2026-12-17T10:60', '1899-12-31T10:00', '', 'T10:00', '2026-12-17'])(
    'rejeita início inválido %j',
    (startAt) => {
      expect(issues({ startAt })).toContain('startAt: Informe a data e a hora em que a dor começou.');
    },
  );

  it('aceita 29/02 em ano bissexto', () => {
    expect(isValidLocalDateTime('2024-02-29T10:00')).toBe(true);
    expect(issues({ startAt: '2024-02-29T10:00' })).toEqual([]);
  });

  it('término antes do início é rejeitado; término igual ao início é aceito (0 min)', () => {
    expect(issues({ startAt: '2026-12-10T10:00', endAt: '2026-12-10T09:59' })).toEqual([
      'endAt: O término precisa ser depois do início.',
    ]);
    expect(issues({ startAt: '2026-12-10T10:00', endAt: '2026-12-10T10:00' })).toEqual([]);
  });

  it('início e término no futuro (com 5 min de tolerância)', () => {
    expect(issues({ startAt: '2026-12-17T12:05' })).toEqual([]);
    expect(issues({ startAt: '2026-12-17T12:06' })).toEqual(['startAt: O início não pode estar no futuro.']);
    expect(issues({ startAt: '2026-12-17T11:00', endAt: '2026-12-17T13:00' })).toEqual([
      'endAt: O término não pode estar no futuro.',
    ]);
  });

  it('crise cruzando a meia-noite, a virada de mês e a virada de ano', () => {
    expect(issues({ startAt: '2026-12-16T23:30', endAt: '2026-12-17T01:15' })).toEqual([]);
    expect(durationMinutes({ startAt: '2026-12-16T23:30', endAt: '2026-12-17T01:15' })).toBe(105);
    expect(durationMinutes({ startAt: '2026-11-30T23:00', endAt: '2026-12-01T00:30' })).toBe(90);
    expect(durationMinutes({ startAt: '2025-12-31T23:59', endAt: '2026-01-01T00:01' })).toBe(2);
    expect(durationMinutes({ startAt: '2024-02-28T23:00', endAt: '2024-03-01T01:00' })).toBe(26 * 60);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addMinutes('2026-01-01T00:10', -30)).toBe('2025-12-31T23:40');
  });

  it('limite de 14 dias: exatamente 14 dias passa; 1 minuto a mais é rejeitado', () => {
    expect(issues({ startAt: '2026-12-01T10:00', endAt: '2026-12-15T10:00' })).toEqual([]);
    expect(issues({ startAt: '2026-12-01T10:00', endAt: '2026-12-15T10:01' })).toEqual([
      'endAt: A crise não pode durar mais de 14 dias. Confira as datas.',
    ]);
  });

  it('crise em andamento muito antiga: tempo decorrido e formatação', () => {
    const e = qaEp({ startAt: '2025-12-17T12:00', ongoing: true });
    expect(elapsedMinutes(e, NOW)).toBe(365 * 24 * 60);
    expect(formatDuration(elapsedMinutes(e, NOW))).toBe('365 dias');
    // ainda pode ser salva como "em andamento"
    expect(checkEpisodeForSave(e, NOW)).toEqual([]);
  });

  it('intensidade ausente, fracionária ou fora da escala', () => {
    for (const intensity of [-1, 11, 5.5, Number.NaN]) {
      expect(issues({ startAt: '2026-12-10T10:00', intensity })).toContain('intensity: Escolha a intensidade de 0 a 10.');
    }
    expect(issues({ startAt: '2026-12-10T10:00', intensity: 0 })).toEqual([]);
    expect(issues({ startAt: '2026-12-10T10:00', intensity: 10 })).toEqual([]);
  });
});

describe('QA · validação de registros importados (campos inválidos e dados ausentes)', () => {
  const base = () => JSON.parse(JSON.stringify(qaEp({ startAt: '2026-12-10T10:00', endAt: '2026-12-10T11:00' })));

  it.each([
    ['id ausente', (r: any) => delete r.id, 'id'],
    ['id com caracteres proibidos', (r: any) => (r.id = '../../etc'), 'id'],
    ['id longo demais', (r: any) => (r.id = 'a'.repeat(65)), 'id'],
    ['createdAt ausente', (r: any) => delete r.createdAt, 'createdAt'],
    ['updatedAt em formato local', (r: any) => (r.updatedAt = '2026-12-10T10:00'), 'updatedAt'],
    ['startAt com segundos', (r: any) => (r.startAt = '2026-12-10T10:00:00'), 'startAt'],
    ['startAt 31/02', (r: any) => (r.startAt = '2026-02-31T10:00'), 'startAt'],
    ['startAt número', (r: any) => (r.startAt = 1765360800000), 'startAt'],
    ['endAt antes do início', (r: any) => (r.endAt = '2026-12-10T09:00'), 'endAt'],
    ['endAt > 14 dias', (r: any) => (r.endAt = '2026-12-30T09:00'), 'endAt'],
    ['ongoing com término', (r: any) => (r.ongoing = true), 'ongoing'],
    ['ongoing texto', (r: any) => (r.ongoing = 'sim'), 'ongoing'],
    ['intensity texto', (r: any) => (r.intensity = '7'), 'intensity'],
    ['intensity ausente', (r: any) => delete r.intensity, 'intensity'],
    ['intensity 7.5', (r: any) => (r.intensity = 7.5), 'intensity'],
    ['locations com valor desconhecido', (r: any) => (r.locations = ['frontal', 'joelho']), 'locations'],
    ['locations não é lista', (r: any) => (r.locations = 'frontal'), 'locations'],
    ['notes número', (r: any) => (r.notes = 42), 'notes'],
    ['notes gigante (> 4× limite)', (r: any) => (r.notes = 'x'.repeat(8001)), 'notes'],
    ['food não é objeto', (r: any) => (r.food = 'pão'), 'food'],
    ['food.ate texto', (r: any) => (r.food.ate = 'sim'), 'food.ate'],
    ['food.lastMealTime 25:00', (r: any) => (r.food.lastMealTime = '25:00'), 'food.lastMealTime'],
    ['caffeine.coffeeCups 21', (r: any) => (r.caffeine.coffeeCups = 21), 'caffeine.coffeeCups'],
    ['caffeine.coffeeCups negativo', (r: any) => (r.caffeine.coffeeCups = -1), 'caffeine.coffeeCups'],
    ['factors.sleepHours 24,5', (r: any) => (r.factors.sleepHours = 24.5), 'factors.sleepHours'],
    ['factors.stress desconhecido', (r: any) => (r.factors.stress = 'extremo'), 'factors.stress'],
    ['medication.items com 11 itens', (r: any) => (r.medication.items = Array.from({ length: 11 }, (_, i) => ({ name: `R${i}`, time: null }))), 'medication.items'],
    ['medication.items[0] texto', (r: any) => (r.medication.items = ['dipirona']), 'medication.items[0]'],
  ])('rejeita: %s', (_name, mutate, field) => {
    const r = base();
    mutate(r);
    const res = parseEpisode(r, 'Registro 1');
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errors.join(' | ')).toContain(`"${field}`);
  });

  it('blocos opcionais ausentes ou nulos recebem padrões; null ≠ false', () => {
    const r = base();
    delete r.food;
    r.caffeine = null;
    delete r.factors;
    r.medication = { taken: false };
    delete r.notes;
    delete r.locations;
    const res = parseEpisode(r);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.food).toEqual({ ate: null, lastMealTime: null, description: '', categories: [] });
    expect(res.value.caffeine.coffee).toBeNull();
    expect(res.value.medication).toEqual({ taken: false, items: [] });
    expect(res.value.notes).toBe('');
    expect(res.value.locations).toEqual([]);
  });

  it('textos: remove caracteres de controle, mantém emoji/acentos e corta no limite', () => {
    const r = base();
    r.notes = `  Dor\u0000 forte\u0007 😖 ação\r\nlinha 2  `;
    r.painTypes = ['other'];
    r.painTypeOther = 'y'.repeat(250);
    const res = parseEpisode(r);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.notes).toBe('Dor forte 😖 ação\nlinha 2');
    expect(res.value.painTypeOther).toHaveLength(200);
  });

  it('HTML/script em textos é preservado como texto (o escape acontece na renderização)', () => {
    const r = base();
    r.notes = '<script>alert(1)</script><img src=x onerror=alert(2)>';
    r.medication = { taken: true, items: [{ name: '"><svg onload=alert(3)>', time: '10:00' }] };
    const res = parseEpisode(r);
    expect(res.ok && res.value.notes).toBe(r.notes);
    expect(res.ok && res.value.medication.items[0]!.name).toBe('"><svg onload=alert(3)>');
  });

  it('__proto__ / constructor no JSON não poluem protótipos nem viram campos', () => {
    const json =
      '{"id":"p1","createdAt":"2026-12-01T10:00:00Z","updatedAt":"2026-12-01T10:00:00Z","startAt":"2026-12-10T10:00","intensity":5,' +
      '"__proto__":{"polluted":"sim","isAdmin":true},"constructor":{"prototype":{"polluted2":"sim"}},' +
      '"food":{"__proto__":{"ate":true}},"medication":{"taken":true,"items":[{"name":"A","__proto__":{"time":"10:00"}}]}}';
    const res = parseEpisode(JSON.parse(json));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(({} as Record<string, unknown>).polluted2).toBeUndefined();
    expect(Object.keys(res.value)).not.toContain('__proto__');
    expect(Object.getPrototypeOf(res.value)).toBe(Object.prototype);
    expect(res.value.food.ate).toBeNull();
    expect(res.value.medication.items[0]).toEqual({ name: 'A', time: null });
  });

  it('número com notação estranha ainda é aceito quando o valor é válido (5.0, 1e1, -0)', () => {
    for (const [txt, val] of [['5.0', 5], ['1e1', 10], ['-0', 0]] as const) {
      const r = JSON.parse(JSON.stringify(base()).replace('"intensity":5', `"intensity":${txt}`));
      const res = parseEpisode(r);
      expect(res.ok && res.value.intensity === val).toBe(true);
    }
  });

  it('meio passo: 0,3 xícara vira 0,5; 7,74 horas viram 7,5', () => {
    const r = base();
    r.caffeine.coffeeCups = 0.3;
    r.factors.sleepHours = 7.74;
    const res = parseEpisode(r);
    expect(res.ok && res.value.caffeine.coffeeCups).toBe(0.5);
    expect(res.ok && res.value.factors.sleepHours).toBe(7.5);
  });

  // QA-10 — antes, timestamps ISO com dia impossível passavam porque Date.parse "rolava" a data
  // (2026-02-31 virava 03/03). Agora cada componente é conferido e o ano fica entre 1900 e 2200 (SEC-10).
  it('QA-10: createdAt/updatedAt "2026-02-31T10:00:00Z" deveria ser rejeitado', () => {
    expect(isValidIsoTimestamp('2026-02-31T10:00:00Z')).toBe(false);
    for (const v of ['2025-02-29T10:00:00Z', '2026-04-31T10:00:00Z', '2026-12-17T24:00:00Z', '2026-12-17T10:60:00Z', '2026-12-17T10:00:60Z', '2026-12-17T10:00:00+24:00', '2026-12-17T10:00:00-03:60', '1899-12-31T23:59:59Z', '2201-01-01T00:00:00Z', '9999-12-31T23:59:59Z']) {
      expect(isValidIsoTimestamp(v), v).toBe(false);
    }
    for (const v of ['2024-02-29T10:00:00Z', '2026-12-17T23:59:59.999Z', '2026-12-17T10:00:00-03:00', '2026-12-17T10:00+05:30', '1900-01-01T00:00:00Z', '2200-12-31T23:59:59Z']) {
      expect(isValidIsoTimestamp(v), v).toBe(true);
    }
    const r = JSON.parse(JSON.stringify(qaEp({ startAt: '2026-12-10T10:00' })));
    r.createdAt = '2026-02-31T10:00:00Z';
    const res = parseEpisode(r);
    expect(res.ok).toBe(false);
  });

  it('timestamps ISO claramente inválidos são rejeitados', () => {
    for (const v of ['2026-13-01T10:00:00Z', '2026-12-01', '2026-12-01T10:00:00', 'ontem', '', 1765360800000]) {
      expect(isValidIsoTimestamp(v)).toBe(false);
    }
    expect(minutesBetween('2026-12-01T10:00', 'lixo')).toBeNull();
  });
});
