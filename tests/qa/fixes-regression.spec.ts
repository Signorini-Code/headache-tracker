/**
 * Regressões E2E das correções (Agente 4). Cada teste cita o item de docs/reports/CONSOLIDATED.md.
 * Relógio fixo em 17/12/2026 12:00 (São Paulo). Dados sintéticos apenas.
 */
import { expect, test, type Page } from '@playwright/test';
import type { Episode } from '../../src/domain/types';
import { makeEpisodes } from '../fixtures/synthetic.mjs';
import { assertClean, FIXED_INSTANT, goTab, guard, type Guards, NOW_LOCAL, openApp, seed } from './e2e-helpers';
import { qaEp } from './qa-helpers';

let g: Guards;
test.beforeEach(async ({ page }) => {
  g = await guard(page, { fixedTime: FIXED_INSTANT });
});
test.afterEach(() => assertClean(g));

const startChips = (page: Page) => page.getByRole('group', { name: 'Quando a dor começou' });
const endChips = (page: Page) => page.getByRole('group', { name: 'Quando a dor passou' });
const endedChips = (page: Page) => page.getByRole('group', { name: 'A dor já passou?' });

/** Gesto de toque real (eventos de toque via CDP → pointer events com pointerType "touch"). */
async function touchPath(page: Page, points: { x: number; y: number }[], stepMs = 16): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  const [first, ...rest] = points;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: first!.x, y: first!.y }] });
  for (const p of rest) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: p.x, y: p.y }] });
    await page.waitForTimeout(stepMs);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

async function segCenter(page: Page, i: number): Promise<{ x: number; y: number }> {
  const b = (await page.locator(`.scale-seg[data-i="${i}"]`).boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

// ------------------------------------------------------------------ régua (UX-01, UX-02, UX-28)

test('UX-01: rolar na vertical sobre a régua não escolhe intensidade; toque e arraste horizontal escolhem', async ({ page }) => {
  await openApp(page, '#/registrar');
  // UX-28: estado vazio mostra só o convite
  await expect(page.locator('.scale-prompt')).toHaveText('Toque na régua para escolher');
  await expect(page.locator('.scale-number')).toHaveCount(0);

  // deslize vertical para baixo começando na régua (página no topo)
  const s3 = await segCenter(page, 3);
  await touchPath(page, [s3, ...[1, 2, 3, 4, 5, 6].map((k) => ({ x: s3.x + 2, y: s3.y + k * 25 }))]);
  await expect(page.locator('.scale-number')).toHaveCount(0);

  // toque simples escolhe
  await touchPath(page, [await segCenter(page, 7)]);
  await expect(page.locator('.scale-number')).toHaveText('7');

  // arraste horizontal escolhe o ponto onde o dedo sai
  const a = await segCenter(page, 2);
  const b = await segCenter(page, 9);
  await touchPath(page, [a, ...[1, 2, 3, 4, 5, 6, 7, 8].map((k) => ({ x: a.x + ((b.x - a.x) * k) / 8, y: a.y + 1 }))]);
  await expect(page.locator('.scale-number')).toHaveText('9');

  // deslize vertical para cima (a página rola) não troca o valor
  const s5 = await segCenter(page, 5);
  await touchPath(page, [s5, ...[1, 2, 3, 4, 5, 6].map((k) => ({ x: s5.x - 2, y: s5.y - k * 20 }))]);
  await expect(page.locator('.scale-number')).toHaveText('9');
  await expect(page.locator('#intensity')).toHaveAttribute('aria-valuenow', '9');
});

test('UX-02: números da régua ficam fora dos segmentos coloridos', async ({ page }) => {
  await openApp(page, '#/registrar');
  await expect(page.locator('.scale-tick')).toHaveCount(11);
  await expect(page.locator('.scale-seg .scale-tick')).toHaveCount(0);
  const seg = (await page.locator('.scale-seg[data-i="5"]').boundingBox())!;
  const tick = (await page.locator('.scale-tick').nth(5).boundingBox())!;
  expect(tick.y, 'número abaixo do segmento').toBeGreaterThanOrEqual(seg.y + seg.height - 1);
});

// ------------------------------------------------------------------ formulário

test('UX-03: "Salvar crise" fica visível no formulário, também depois de rolar', async ({ page }) => {
  await openApp(page, '#/registrar');
  const btn = page.getByRole('button', { name: 'Salvar crise' });
  await expect(btn).toBeInViewport({ ratio: 1 });
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight / 2));
  await expect(btn).toBeInViewport({ ratio: 1 });
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(btn).toBeInViewport({ ratio: 1 });
});

test('UX-24: "opcional" dito uma vez no formulário', async ({ page }) => {
  await openApp(page, '#/registrar');
  await expect(page.locator('form').getByText(/opcional/i)).toHaveCount(1);
  await expect(page.locator('.optional-note')).toHaveText('Só a intensidade é obrigatória. Todo o resto é opcional.');
});

test('UX-13: aviso de crise em andamento no formulário novo, com "A dor passou"', async ({ page }) => {
  await openApp(page, '#/ajustes');
  await seed(page, [qaEp({ id: 'on', startAt: '2026-12-17T10:30', ongoing: true, intensity: 6 })]);
  await goTab(page, 'Registrar crise');
  const notice = page.getByRole('complementary', { name: 'Crise em andamento' });
  await expect(notice).toContainText('Já existe uma crise em andamento, desde hoje às 10:30 (intensidade 6).');
  await notice.getByRole('button', { name: 'A dor passou' }).click();
  await expect(page.getByRole('status').getByText('Crise anterior encerrada. Duração: 1h 30min')).toBeVisible();
  await expect(notice).toHaveCount(0);
  await expect(page.locator('#main h1')).toHaveText('Nova crise');
});

test('SEC-02: formulário e campos de texto livre com autocomplete="off"', async ({ page }) => {
  await openApp(page, '#/registrar');
  await expect(page.locator('form.form')).toHaveAttribute('autocomplete', 'off');
  await page.getByRole('group', { name: 'Onde dói' }).getByRole('button', { name: 'Outro' }).click();
  for (const btn of await page.locator('.disclosure-btn').all()) await btn.click();
  const attrs = await page.locator('form input[type="text"], form textarea').evaluateAll((els) =>
    els.map((e) => `${e.id}:${e.getAttribute('autocomplete')}`),
  );
  expect(attrs.length).toBeGreaterThanOrEqual(3);
  for (const a of attrs) expect(a).toMatch(/:off$/);
});

test('QA-01: término "Não sei" e data do término acompanhando o início (com virada de dia)', async ({ page }) => {
  await openApp(page, '#/registrar');
  await page.locator('.scale-seg[data-i="5"]').click();
  await startChips(page).getByRole('button', { name: 'Outro horário' }).click();
  await page.locator('#start-date').fill('2026-12-10');
  await page.locator('#start-time').fill('10:00');
  await endedChips(page).getByRole('button', { name: 'Já passou' }).click();
  await expect(endChips(page).getByRole('button')).toHaveText(['Passou agora', 'Outro horário', 'Não sei']);
  await endChips(page).getByRole('button', { name: 'Outro horário' }).click();
  // a hora do término começa na hora atual (12:00) e a data acompanha o início
  await expect(page.locator('#end-time')).toHaveValue('12:00');
  await expect(page.locator('#end-date')).toHaveValue('2026-12-10');
  await expect(page.locator('#end-preview')).toHaveText('Duração: 2h');
  await page.locator('#start-date').fill('2026-12-09');
  await expect(page.locator('#end-date')).toHaveValue('2026-12-09');
  // término antes do início no relógio → dia seguinte
  await page.locator('#start-time').fill('23:00');
  await page.locator('#end-time').fill('01:30');
  await expect(page.locator('#end-date')).toHaveValue('2026-12-10');
  await expect(page.locator('#end-preview')).toHaveText('Duração: 2h 30min');
  await endChips(page).getByRole('button', { name: 'Não sei' }).click();
  await expect(page.locator('#end-preview')).toHaveText('O término fica como não informado.');
  await page.getByRole('button', { name: 'Salvar crise' }).click();
  await expect(page.getByRole('status').getByText('Crise registrada')).toBeVisible();

  await goTab(page, 'Histórico');
  await page.locator('.ep-row').first().click();
  await expect(page.locator('.detail-sub')).toHaveText('Moderada, término não informado');
  // editar e salvar não inventa término
  await page.getByRole('button', { name: 'Editar' }).click();
  await expect(endChips(page).getByRole('button', { name: 'Não sei' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(page.getByRole('status').getByText('Alterações salvas')).toBeVisible();
  await expect(page.locator('.detail-sub')).toHaveText('Moderada, término não informado');
});

test('QA-02: no detalhe de crise com mais de 14 dias, "A dor passou" leva ao encerramento e "Não sei" salva', async ({ page }) => {
  await openApp(page, '#/ajustes');
  await seed(page, [qaEp({ id: 'old-on', startAt: '2026-11-20T08:00', ongoing: true })]);
  await openApp(page, '#/crise/old-on');
  await expect(page.locator('.detail-end-note')).toContainText('mais de 14 dias');
  await page.getByRole('button', { name: 'A dor passou' }).click();
  await expect(page).toHaveURL(/#\/crise\/old-on\/encerrar$/);
  await expect(page.locator('.block-note[role="note"]')).toContainText('mais de 14 dias');
  await expect(page.locator('#end-preview')).toHaveText('O término fica como não informado.');
  await page.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(page.getByRole('status').getByText('Alterações salvas')).toBeVisible();
  await expect(page.locator('.detail-sub')).toHaveText('Moderada, término não informado');
});

// ------------------------------------------------------------------ navegação e Histórico

test('UX-06: aba "Registrar" com nome acessível "Registrar crise" e rótulos em uma linha', async ({ page }) => {
  await openApp(page);
  const nav = page.getByRole('navigation', { name: 'Navegação principal' });
  await expect(nav.getByRole('link', { name: 'Registrar crise' })).toHaveText('Registrar');
  const heights = await nav.locator('.tab span:last-child').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
  expect(heights).toHaveLength(5);
  expect(new Set(heights).size, `alturas: ${heights.join(', ')}`).toBe(1);
});

test('UX-25: trocar de tela muda o título da aba e leva o foco ao título da tela', async ({ page }) => {
  await openApp(page, '#/ajustes');
  await seed(page, [qaEp({ startAt: '2026-12-15T10:00', endAt: '2026-12-15T11:00' })]);
  await goTab(page, 'Histórico');
  await expect(page).toHaveTitle('Histórico · Headache Tracker');
  await expect(page.locator('#main h1')).toBeFocused();
  await goTab(page, 'Registrar crise');
  await expect(page).toHaveTitle('Nova crise · Headache Tracker');
  await expect(page.locator('#main h1')).toBeFocused();
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await goTab(page, 'Análises');
  await expect(page).toHaveTitle('Análises · Headache Tracker');
  // seletor de período responde às setas (radiogroup)
  await page.getByRole('radio', { name: '90 dias' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: '1 ano' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('radio', { name: '1 ano' })).toBeFocused();
  await page.keyboard.press('Home');
  await expect(page.getByRole('radio', { name: '30 dias' })).toHaveAttribute('aria-checked', 'true');
});

test('UX-11 / UX-12: legenda do calendário e tocar num dia leva à lista filtrada', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 520 });
  await openApp(page, '#/ajustes');
  await seed(page, [
    qaEp({ startAt: '2026-12-03T10:00', endAt: '2026-12-03T11:00', intensity: 8 }),
    qaEp({ startAt: '2026-12-10T10:00', endAt: '2026-12-10T11:00', intensity: 2 }),
  ]);
  await goTab(page, 'Histórico');
  await expect(page.locator('.cal-legend')).toContainText('Cor do dia = intensidade máxima registrada nele. O número é o dia do mês.');
  const day = page.getByRole('button', { name: /^quinta-feira, 3 de dezembro, / });
  await expect(day).toHaveAccessibleName(/intensidade máxima 8 \(forte\)$/);
  await expect(page.locator('.result-line')).not.toBeInViewport();
  await day.click();
  await expect(page.locator('.result-line .muted')).toHaveText('1 crise');
  await expect(page.locator('.result-line')).toBeInViewport();
});

test('SEC-05: Histórico mostra 60 crises por vez e "Mostrar mais" carrega o resto', async ({ page }) => {
  await openApp(page, '#/ajustes');
  await seed(page, makeEpisodes(65, { seed: 501, now: NOW_LOCAL }) as Episode[]);
  await goTab(page, 'Histórico');
  await expect(page.locator('.result-line .muted')).toHaveText('65 crises');
  await expect(page.locator('.ep-row')).toHaveCount(60);
  await expect(page.locator('.show-more .caption')).toHaveText('Mostrando 60 de 65 crises.');
  await page.getByRole('button', { name: 'Mostrar mais 5' }).click();
  await expect(page.locator('.ep-row')).toHaveCount(65);
  await expect(page.locator('.show-more')).toHaveCount(0);
});

// ------------------------------------------------------------------ Análises

test('UX-14 / UX-21: "Ver crise" no gráfico funciona por toque e por teclado; média como legenda', async ({ page }) => {
  await openApp(page, '#/ajustes');
  await seed(page, [
    qaEp({ id: 'c1', startAt: '2026-12-05T10:00', endAt: '2026-12-05T11:00', intensity: 4 }),
    qaEp({ id: 'c2', startAt: '2026-12-12T10:00', endAt: '2026-12-12T12:00', intensity: 7 }),
  ]);
  await goTab(page, 'Análises');
  const chart = page.locator('.chart').first();
  await expect(chart.locator('.chart-legend')).toHaveText(/Média do período: 5,5/);

  // teclado: End escolhe a última; Shift+Tab chega ao botão sem perder a escolha
  await chart.locator('.scrub').focus();
  await page.keyboard.press('End');
  await expect(chart.locator('.readout')).toContainText('Intensidade 7');
  await page.keyboard.press('Shift+Tab');
  await expect(chart.getByRole('button', { name: 'Ver crise' })).toBeFocused();
  expect((await chart.getByRole('button', { name: 'Ver crise' }).boundingBox())!.height, 'alvo de toque (UX-17)').toBeGreaterThanOrEqual(44);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/crise\/c2$/);

  // toque: tocar no gráfico e depois em "Ver crise"
  await page.goBack();
  const scrub = page.locator('.chart').first().locator('.scrub');
  const box = (await scrub.boundingBox())!;
  await scrub.tap({ position: { x: 8, y: box.height / 2 } });
  await expect(page.locator('.chart').first().locator('.readout')).toContainText('Intensidade 4');
  await page.locator('.chart').first().getByRole('button', { name: 'Ver crise' }).tap();
  await expect(page).toHaveURL(/#\/crise\/c1$/);
});

test('UX-18 / UX-23: seção "Nos seus registros", vocabulário "Remédios" e Análises vazia', async ({ page }) => {
  await openApp(page, '#/analises');
  await expect(page.getByText('Ainda não há registros.')).toBeVisible();
  await expect(page.getByRole('radiogroup', { name: 'Período analisado' })).toHaveCount(0);
  await openApp(page, '#/ajustes');
  await seed(
    page,
    Array.from({ length: 5 }, (_, i) =>
      qaEp({
        startAt: `2026-12-0${i + 1}T10:00`,
        endAt: `2026-12-0${i + 1}T11:00`,
        medication: { taken: true, items: [{ name: 'Remédio A', time: null }] },
      }),
    ),
  );
  await goTab(page, 'Análises');
  await expect(page.getByRole('heading', { name: 'Nos seus registros' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Remédios' })).toBeVisible();
  await expect(page.locator('.insights li', { hasText: 'remédio mais registrado' })).toHaveText(
    'O remédio mais registrado foi "Remédio A": 5 de 5 crises com nome do remédio.',
  );
  await expect(page.locator('main')).not.toContainText(/medicamento/i);
});

// ------------------------------------------------------------------ toast, cores

test('UX-20: aviso usa superfície do tema e fica cerca de 4 s', async ({ page }) => {
  await openApp(page, '#/registrar');
  await page.locator('.scale-seg[data-i="3"]').click();
  await page.getByRole('button', { name: 'Salvar crise' }).click();
  const toast = page.locator('.toast');
  await expect(toast).toBeVisible();
  const [bg, wallStrong] = await toast.evaluate((el) => {
    const probe = document.createElement('div');
    probe.style.background = 'var(--wall-strong)';
    document.body.append(probe);
    const v = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return [getComputedStyle(el).backgroundColor, v];
  });
  expect(bg).toBe(wallStrong);
  await page.waitForTimeout(3300); // antes sumia em 2,8 s
  await expect(toast).toBeVisible();
});

function luminance(hex: string): number {
  const h = hex.replace('#', '');
  const [r, g2, b] = [0, 2, 4].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g2! + 0.0722 * b!;
}
function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

test('UX-07/08/09/15/26: contraste dos pares corrigidos nos dois temas (medido no app)', async ({ page }) => {
  await openApp(page);
  for (const theme of ['dark', 'light'] as const) {
    const t = await page.evaluate((th) => {
      document.documentElement.dataset.theme = th;
      const root = getComputedStyle(document.documentElement);
      const v = (n: string) => root.getPropertyValue(n).trim().toLowerCase();
      const levels = Array.from({ length: 11 }, (_, i) => {
        const el = document.createElement('span');
        el.dataset.i = String(i);
        document.body.append(el);
        const cs = getComputedStyle(el);
        const out = { ic: cs.getPropertyValue('--ic').trim().toLowerCase(), ink: cs.getPropertyValue('--ic-ink').trim().toLowerCase() };
        el.remove();
        return out;
      });
      return {
        room: v('--room'),
        wall: v('--wall'),
        inkFaint: v('--ink-faint'),
        edge: v('--edge'),
        actionInk: v('--action-ink'),
        levels,
      };
    }, theme);
    expect(contrast(t.inkFaint, t.room), `${theme} ink-faint/room`).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t.inkFaint, t.wall), `${theme} ink-faint/wall`).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t.actionInk, t.room), `${theme} Salvar/Editar`).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t.edge, t.room), `${theme} edge/room`).toBeGreaterThanOrEqual(3);
    expect(contrast(t.edge, t.wall), `${theme} edge/wall`).toBeGreaterThanOrEqual(3);
    t.levels.forEach((l, i) => expect(contrast(l.ink, l.ic), `${theme} número do badge ${i}`).toBeGreaterThanOrEqual(4.5));
  }
});

// ------------------------------------------------------------------ segurança

test('SEC-11: apagar todos os dados também limpa as preferências locais (ht-*)', async ({ page }) => {
  await openApp(page, '#/ajustes');
  await seed(page, [qaEp({ startAt: '2026-12-15T10:00', endAt: '2026-12-15T11:00' })]);
  await page.getByRole('group', { name: 'Tema' }).getByRole('button', { name: 'Escuro' }).click();
  expect(await page.evaluate(() => localStorage.getItem('ht-theme'))).toBe('dark');
  await page.getByRole('button', { name: 'Apagar todos os dados' }).click();
  const dlg = page.getByRole('dialog', { name: 'Apagar todos os dados?' });
  await dlg.getByLabel('Digite apagar para confirmar').fill('apagar');
  await dlg.getByRole('button', { name: 'Apagar tudo' }).click();
  await expect(page.getByRole('status').getByText('Todos os dados foram apagados deste aparelho')).toBeVisible();
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('ht-')))).toEqual([]);
});

test('SEC-04: dentro de um iframe o app não abre o banco e pede para abrir numa aba própria', async ({ page }) => {
  await page.setContent('<iframe src="http://localhost:4173/" width="390" height="600" title="app"></iframe>');
  const frame = page.frameLocator('iframe');
  await expect(frame.getByRole('heading', { name: 'Abra o app numa aba própria' })).toBeVisible();
  await expect(frame.getByRole('link', { name: 'Abrir o app' })).toHaveAttribute('target', '_blank');
  // não caiu na tela de erro de armazenamento: o app nem tentou abrir o banco
  await expect(frame.getByRole('heading', { name: 'Não foi possível abrir seus dados' })).toHaveCount(0);
  // num iframe de terceiros o navegador pode até negar o IndexedDB; em qualquer caso, nada foi criado
  const child = page.frames().find((f) => f.url().startsWith('http://localhost:4173/'))!;
  const dbs = await child.evaluate(async () => {
    try {
      return (await indexedDB.databases()).map((d) => d.name);
    } catch (e) {
      return [`sem acesso ao IndexedDB: ${(e as Error).name}`];
    }
  });
  expect(dbs).not.toContain('headache-tracker');
});

test('SEC-01 / UX-16: Ajustes explicam o risco do Safari e o endereço exclusivo', async ({ page }) => {
  await openApp(page, '#/ajustes');
  await expect(page.getByText(/o Safari pode apagar os dados de sites que ficam cerca de 7 dias sem ser\s+abertos/)).toBeVisible();
  await expect(page.getByText(/publicado num endereço só dele/)).toBeVisible();
});
