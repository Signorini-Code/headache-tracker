/**
 * QA E2E — números do Início/Análises e filtros do Histórico comparados com cálculo
 * independente (oráculo em qa-helpers.ts) sobre os MESMOS dados sintéticos importados.
 * Relógio do navegador fixo em 17/12/2026 12:00 (São Paulo).
 */
import { expect, test, type Page } from '@playwright/test';
import type { Episode } from '../../src/domain/types';
import { makeEpisodes } from '../fixtures/synthetic.mjs';
import {
  assertClean,
  crisesTxt,
  DAY_PARTS_PT,
  FIXED_INSTANT,
  fmt1,
  fmtDuration,
  goTab,
  guard,
  type Guards,
  NOW_LOCAL,
  openApp,
  seed,
  WEEKDAYS_PT,
} from './e2e-helpers';
import {
  band,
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

const DATA: Episode[] = [
  ...(makeEpisodes(260, { seed: 4242, now: NOW_LOCAL, days: 420 }) as Episode[]),
  qaEp({ id: 'edge-today', startAt: '2026-12-17T00:15', endAt: '2026-12-17T01:00', intensity: 9 }),
  qaEp({ id: 'edge-7', startAt: '2026-12-11T23:59', endAt: '2026-12-12T00:20', intensity: 0 }),
  qaEp({ id: 'edge-8', startAt: '2026-12-10T23:59', intensity: 2 }),
  qaEp({ id: 'edge-30', startAt: '2026-11-18T06:00', intensity: 7 }),
  qaEp({ id: 'edge-31', startAt: '2026-11-17T06:00', intensity: 7 }),
  qaEp({ id: 'edge-year', startAt: '2025-12-31T23:30', endAt: '2026-01-01T01:30', intensity: 6 }),
];

let g: Guards;
test.beforeEach(async ({ page }) => {
  g = await guard(page, { fixedTime: FIXED_INSTANT });
  await openApp(page, '#/ajustes');
  await seed(page, DATA);
});
test.afterEach(() => assertClean(g));

async function kv(page: Page, scope: string, label: string): Promise<string> {
  return ((await page.locator(scope).locator('.kv', { has: page.locator('dt', { hasText: label }) }).locator('dd').textContent()) ?? '').trim();
}

test('Início: 7 dias, 30 dias, média de 30 dias, total, título e faixa de 30 dias', async ({ page }) => {
  await goTab(page, 'Início');
  const l7 = oracleLastDays(DATA, 7, NOW_LOCAL);
  const l30 = oracleLastDays(DATA, 30, NOW_LOCAL);
  const fig = (label: string) => page.locator('.figure', { has: page.locator('dt', { hasText: label }) }).locator('dd');
  await expect(fig('Crises em 7 dias')).toHaveText(String(l7.length));
  await expect(fig('Crises em 30 dias')).toHaveText(String(l30.length));
  await expect(fig('Intensidade média')).toHaveText(fmt1(oracleAvg(l30)!));
  await expect(page.locator('.total-line')).toContainText(`${DATA.length} crises registradas no total.`);
  const since = oracleDaysSinceLast(DATA, NOW_LOCAL);
  await expect(page.locator('h1.title')).toHaveText(since === 0 ? 'Teve crise hoje' : since === 1 ? 'Última crise foi ontem' : `${since} dias sem crise`);
  const daysWith = new Set(l30.map((e) => e.startAt.slice(0, 10))).size;
  await expect(page.locator('.daystrip .readout')).toHaveText(`${daysWith} dias com crise nos últimos 30 dias`);
  // Lembrete de backup (≥ 5 crises e nunca exportado)
  await expect(page.getByText('Você ainda não fez nenhum backup.')).toBeVisible();
});

test('Histórico: filtros de período e intensidade conferem com o oráculo', async ({ page }) => {
  await goTab(page, 'Histórico');
  const period = page.getByRole('combobox', { name: 'Período' });
  const intensity = page.getByRole('combobox', { name: 'Intensidade' });
  const result = page.locator('.result-line .muted');
  await expect(result).toHaveText(crisesTxt(DATA.length));
  for (const [key, days] of [['7', 7], ['30', 30], ['90', 90], ['365', 365]] as const) {
    await period.selectOption(key);
    const base = oracleLastDays(DATA, days, NOW_LOCAL);
    await expect(result, `período ${key}`).toHaveText(crisesTxt(base.length));
    for (const b of ['severe', 'moderate', 'mild', 'none'] as const) {
      await intensity.selectOption(b);
      await expect(result, `período ${key} + ${b}`).toHaveText(crisesTxt(base.filter((e) => band(e.intensity) === b).length));
    }
    await intensity.selectOption('all');
  }
  // Intervalo personalizado (inclusive nas duas pontas) — e em ordem invertida
  await period.selectOption('range');
  await page.getByLabel('De', { exact: true }).fill('2026-01-01');
  await page.getByLabel('Até', { exact: true }).fill('2026-03-31');
  const inRange = DATA.filter((e) => e.startAt.slice(0, 10) >= '2026-01-01' && e.startAt.slice(0, 10) <= '2026-03-31');
  await expect(result).toHaveText(crisesTxt(inRange.length));
  await page.getByLabel('De', { exact: true }).fill('2026-03-31');
  await page.getByLabel('Até', { exact: true }).fill('2026-01-01');
  await expect(result).toHaveText(crisesTxt(inRange.length));
  // Lista agrupada por mês, mais recente primeiro
  await page.getByRole('button', { name: 'Limpar filtros' }).click();
  await expect(result).toHaveText(crisesTxt(DATA.length));
  await expect(page.locator('.month-title').first()).toHaveText('dezembro de 2026');
  // SEC-05: a lista é paginada (60 por vez) e "Mostrar mais" chega à lista completa.
  for (let shown = 60; shown < DATA.length; shown += 60) {
    await expect(page.locator('.ep-row')).toHaveCount(shown);
    await expect(page.locator('.show-more .caption')).toHaveText(`Mostrando ${shown} de ${DATA.length} crises.`);
    await page.getByRole('button', { name: /^Mostrar mais \d+$/ }).click();
  }
  await expect(page.locator('.ep-row')).toHaveCount(DATA.length);
  await expect(page.locator('.show-more')).toHaveCount(0);
});

test('Histórico: calendário (contagem do mês e filtro por dia, inclusive virada de ano)', async ({ page }) => {
  await goTab(page, 'Histórico');
  const caption = page.locator('.cal-title .caption');
  const monthCount = (ym: string) => DATA.filter((e) => e.startAt.startsWith(ym)).length;
  await expect(page.locator('.cal-month')).toHaveText('dezembro de 2026');
  await expect(caption).toHaveText(monthCount('2026-12') === 0 ? 'Sem crises' : crisesTxt(monthCount('2026-12')));
  await expect(page.getByRole('button', { name: 'Próximo mês' })).toBeDisabled();

  // Dia 17 (hoje): filtra a lista
  const today = DATA.filter((e) => e.startAt.startsWith('2026-12-17'));
  await page.getByRole('button', { name: /^quinta-feira, 17 de dezembro, / }).click();
  await expect(page.locator('.result-line .muted')).toHaveText(crisesTxt(today.length));
  await expect(page.locator('.pill-active')).toContainText('qui, 17 dez');
  // tocar de novo remove o filtro
  await page.getByRole('button', { name: /^quinta-feira, 17 de dezembro, / }).click();
  await expect(page.locator('.result-line .muted')).toHaveText(crisesTxt(DATA.length));

  // Volta 12 meses até dezembro de 2025 e filtra 31/12/2025 (crise que atravessa o ano)
  for (let i = 0; i < 12; i++) await page.getByRole('button', { name: 'Mês anterior' }).click();
  await expect(page.locator('.cal-month')).toHaveText('dezembro de 2025');
  await expect(caption).toHaveText(crisesTxt(monthCount('2025-12')));
  const d31 = DATA.filter((e) => e.startAt.startsWith('2025-12-31'));
  await page.getByRole('button', { name: /31 de dezembro de 2025, / }).click();
  await expect(page.locator('.result-line .muted')).toHaveText(crisesTxt(d31.length));
  await expect(page.locator('.ep-row', { hasText: '23:30–01:30 (+1 dia)' })).toBeVisible();
  // janeiro de 2026 não conta a crise iniciada em 31/12
  await page.getByRole('button', { name: 'Próximo mês' }).click();
  await expect(caption).toHaveText(crisesTxt(monthCount('2026-01')));
});

test('Análises: resumo, dia da semana e horário em 30 d / 90 d / 1 ano / Tudo (UX-22: "12 meses" virou "1 ano")', async ({ page }) => {
  await goTab(page, 'Análises');
  for (const [label, days] of [['30 dias', 30], ['90 dias', 90], ['1 ano', 365], ['Tudo', null]] as const) {
    await page.getByRole('radio', { name: label }).click();
    const scoped = days === null ? DATA : oracleLastDays(DATA, days, NOW_LOCAL);
    await expect(page.locator('.summary .kv').first().locator('dd'), label).toHaveText(String(scoped.length));
    expect(await kv(page, '.summary', 'Intensidade média'), label).toBe(fmt1(oracleAvg(scoped)!));
    expect(await kv(page, '.summary', 'Maior intensidade'), label).toBe(String(oracleMax(scoped)));
    const dur = oracleAvgDuration(scoped);
    const durTxt = await kv(page, '.summary', 'Duração média');
    if (dur) expect(durTxt, label).toBe(`${fmtDuration(dur.minutes)}em ${crisesTxt(dur.n)} com término`);
    const wd = oracleTopWeekdays(scoped);
    const wdTxt = await kv(page, '.summary', 'Dia com mais registros');
    if (wd) expect(wdTxt, label).toContain(`${wd.days.map((d) => WEEKDAYS_PT[d]).join(', ')}${crisesTxt(wd.count)}`);
    else expect(wdTxt).toBe('Ainda sem padrão claro');
    const dp = oracleTopDayPart(scoped);
    const dpTxt = await kv(page, '.summary', 'Horário mais comum');
    if (dp) expect(dpTxt, label).toBe(`${DAY_PARTS_PT[dp.part]}${crisesTxt(dp.count)}`);
    else expect(dpTxt).toBe('Ainda sem padrão claro');
    const counts = await page.locator('.weekday-count').allTextContents();
    expect(counts.map(Number), `${label} — barras por dia da semana`).toEqual(oracleWeekdays(scoped));
    // observação de café com a contagem que a sustenta
    const coffeeInf = scoped.filter((e) => e.caffeine.coffee !== null);
    if (coffeeInf.length >= 5) {
      const yes = coffeeInf.filter((e) => e.caffeine.coffee === true).length;
      await expect(page.locator('.insights li', { hasText: 'consumo de café' })).toHaveText(
        `Em ${yes} de ${coffeeInf.length} crises com essa informação, houve consumo de café.`,
      );
    }
  }
  // Tabela da frequência soma o total do período "Tudo" … exceto se houver datas futuras
  await page.locator('.chart').nth(1).getByText('Ver dados em tabela').click();
  const cells = await page.locator('.chart').nth(1).locator('tbody td').allTextContents();
  expect(cells.map(Number).reduce((s, n) => s + n, 0)).toBe(DATA.length);
});
