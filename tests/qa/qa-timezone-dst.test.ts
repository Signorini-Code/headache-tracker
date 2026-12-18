/**
 * QA — fuso horário e horário de verão.
 *
 * O app guarda hora local sem fuso ("YYYY-MM-DDTHH:mm"). Desde a correção do QA-09, as contas
 * (duração, validação, somas de dias e minutos) usam só os componentes da data, via Date.UTC,
 * e não dependem do fuso do aparelho. Aqui simulamos aparelhos em fusos com horário de verão
 * alterando process.env.TZ só durante este arquivo (restaurado no afterAll).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseBackupText } from '../../src/backup/validate';
import { addDays, addMinutes, minutesAgoLocal, minutesBetween, toLocalDate } from '../../src/domain/datetime';
import { checkEpisodeForSave } from '../../src/domain/episode';
import { parseEpisode } from '../../src/domain/validation';
import { frequencySeries, recentDays } from '../../src/domain/stats';
import { makeBackup } from '../fixtures/synthetic.mjs';
import { dayIndex, qaEp } from './qa-helpers';

const ORIGINAL_TZ = process.env.TZ;
const setTz = (tz: string) => {
  process.env.TZ = tz;
};

afterAll(() => {
  if (ORIGINAL_TZ === undefined) delete process.env.TZ;
  else process.env.TZ = ORIGINAL_TZ;
});

describe('QA · America/Sao_Paulo (sem horário de verão desde 2019)', () => {
  beforeAll(() => setTz('America/Sao_Paulo'));

  it('o fuso foi aplicado', () => {
    expect(new Date(2026, 0, 1).getTimezoneOffset()).toBe(180);
  });

  it('datas atuais funcionam normalmente', () => {
    expect(addMinutes('2026-11-01T00:30', -60)).toBe('2026-10-31T23:30');
    expect(minutesBetween('2026-11-01T00:30', '2026-11-01T01:30')).toBe(60);
  });

  it('dia de início do antigo horário de verão (04/11/2018, meia-noite inexistente): dias consecutivos', () => {
    expect(addDays('2018-11-03', 1)).toBe('2018-11-04');
    expect(addDays('2018-11-04', 1)).toBe('2018-11-05');
  });

  // QA-09 (parte 1) — 00:30 de 04/11/2018 não existiu em São Paulo. Antes da correção, o app
  // convertia para 01:30 e recusava o registro ("término antes do início"), e o arquivo INTEIRO
  // deixava de ser importável. Regressão: a conta por componentes dá 30 min em qualquer fuso.
  it('QA-09: crise 00:30→01:00 de 04/11/2018 deve ter 30 min e ser importável', () => {
    expect(minutesBetween('2018-11-04T00:30', '2018-11-04T01:00')).toBe(30);
    const e = qaEp({ startAt: '2018-11-04T00:30', endAt: '2018-11-04T01:00' });
    expect(parseBackupText(JSON.stringify(makeBackup([e]))).ok).toBe(true);
  });
});

describe('QA · America/New_York (horário de verão começa 08/03/2026 às 02:00)', () => {
  beforeAll(() => setTz('America/New_York'));

  it('o fuso foi aplicado', () => {
    expect(new Date(2026, 0, 1).getTimezoneOffset()).toBe(300);
    expect(new Date(2026, 6, 1).getTimezoneOffset()).toBe(240);
  });

  it('faixa de 30 dias e série diária atravessando a mudança de horário: sem dias repetidos ou pulados', () => {
    const now = new Date(2026, 2, 20, 12, 0);
    const strip = recentDays([], 30, now);
    for (let i = 1; i < strip.length; i++) expect(dayIndex(strip[i]!.date) - dayIndex(strip[i - 1]!.date)).toBe(1);
    const f = frequencySeries([qaEp({ startAt: '2026-03-08T03:30' })], { kind: 'last', days: 30 }, now);
    expect(f.buckets).toHaveLength(30);
    expect(f.buckets.find((b) => b.start === '2026-03-08')?.count).toBe(1);
  });

  it('dia da semana e data local corretos no dia da mudança', () => {
    expect(toLocalDate(new Date(2026, 2, 8, 0, 0))).toBe('2026-03-08');
    expect(addDays('2026-03-07', 1)).toBe('2026-03-08');
  });

  // QA-09 (parte 2) — antes da correção, o atalho "Há 1 hora" às 03:10 do dia da mudança devolvia
  // 03:10 (o próprio "agora"). O atalho agora subtrai 1 hora do INSTANTE real (minutesAgoLocal)
  // e só depois converte para a hora local. Já addMinutes é aritmética de relógio de parede por
  // componentes (a mesma em qualquer fuso), por isso não é mais ela que resolve o atalho.
  it('QA-09: "Há 1 hora" às 03:10 de 08/03/2026 deve resultar em 01:10', () => {
    expect(minutesAgoLocal(new Date(2026, 2, 8, 3, 10), 60)).toBe('2026-03-08T01:10');
    expect(minutesAgoLocal(new Date(2026, 2, 8, 12, 0), 30)).toBe('2026-03-08T11:30');
    // relógio de parede, sem fuso: 03:10 − 60 min = 02:10 em qualquer aparelho
    expect(addMinutes('2026-03-08T03:10', -60)).toBe('2026-03-08T02:10');
  });

  it('QA-09: crise das 02:30 (hora inexistente) às 03:00 não deve ser recusada como "término antes do início"', () => {
    const now = new Date(2026, 2, 8, 12, 0);
    expect(checkEpisodeForSave(qaEp({ startAt: '2026-03-08T02:30', endAt: '2026-03-08T03:00' }), now)).toEqual([]);
  });

  // Antes da correção este teste DOCUMENTAVA o bug (o registro era recusado em Nova York e
  // aceito em São Paulo). Agora o mesmo arquivo dá o mesmo resultado em qualquer fuso.
  it('registro válido no Brasil também é válido em Nova York: mesmo arquivo, mesmo resultado', () => {
    const raw = JSON.parse(JSON.stringify(qaEp({ startAt: '2026-03-08T02:30', endAt: '2026-03-08T03:00' })));
    const res = parseEpisode(raw);
    expect(res.ok).toBe(true);
    expect(minutesBetween('2026-03-08T02:30', '2026-03-08T03:00')).toBe(30);
    expect(minutesBetween('2026-03-08T01:30', '2026-03-08T03:30')).toBe(120);
  });
});

describe('QA · Europe/Lisbon (horário de verão; usuários de língua portuguesa)', () => {
  beforeAll(() => setTz('Europe/Lisbon'));

  it('fim do horário de verão (25/10/2026, 01:00–02:00 repetido): duração pelo relógio de parede', () => {
    expect(new Date(2026, 6, 1).getTimezoneOffset()).toBe(-60);
    // 00:30 → 01:30 "de novo": o app registra 60 min (relógio de parede), embora possam ter passado 2 h.
    expect(minutesBetween('2026-10-25T00:30', '2026-10-25T01:30')).toBe(60);
  });
});

describe('QA-09 · regressão: contas de data iguais em qualquer fuso', () => {
  const ZONES = ['America/Sao_Paulo', 'America/New_York', 'Europe/Lisbon', 'Australia/Lord_Howe', 'Asia/Kolkata', 'UTC'];
  const compute = () => ({
    durations: [
      minutesBetween('2018-11-04T00:30', '2018-11-04T01:00'),
      minutesBetween('2026-03-08T01:30', '2026-03-08T03:30'),
      minutesBetween('2026-10-25T00:30', '2026-10-25T03:30'),
      minutesBetween('2026-04-05T01:00', '2026-04-05T03:00'),
    ],
    sums: [
      addMinutes('2026-03-08T01:50', 20),
      addMinutes('2026-10-25T01:59', 1),
      addDays('2026-03-07', 1),
      addDays('2026-10-25', -1),
      addDays('2018-11-03', 1),
    ],
    save: checkEpisodeForSave(qaEp({ startAt: '2026-03-08T02:30', endAt: '2026-03-08T03:00' }), new Date(2026, 5, 1, 12, 0)),
    parsed: parseEpisode(JSON.parse(JSON.stringify(qaEp({ startAt: '2018-11-04T00:30', endAt: '2018-11-04T01:00' })))).ok,
  });

  it('duração, somas, validação e importação não dependem do fuso do aparelho', () => {
    const results = ZONES.map((tz) => {
      setTz(tz);
      return compute();
    });
    for (const r of results) expect(r).toEqual(results[0]);
    expect(results[0]!.durations).toEqual([30, 120, 180, 120]);
    expect(results[0]!.sums).toEqual(['2026-03-08T02:10', '2026-10-25T02:00', '2026-03-08', '2026-10-24', '2018-11-04']);
    expect(results[0]!.save).toEqual([]);
    expect(results[0]!.parsed).toBe(true);
  });
});
