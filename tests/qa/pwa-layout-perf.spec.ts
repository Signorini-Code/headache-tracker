/**
 * QA E2E — offline após o primeiro carregamento, navegação mobile, tamanhos de tela
 * (320–430 px, paisagem e tablet) com textos extremos e desempenho com 2.000 registros.
 */
import { expect, test, type Page } from '@playwright/test';
import type { Episode } from '../../src/domain/types';
import { makeEpisodes } from '../fixtures/synthetic.mjs';
import { assertClean, chooseBackup, FIXED_INSTANT, goTab, guard, type Guards, NOW_LOCAL, openApp, seed, settingsCount } from './e2e-helpers';
import { qaEp } from './qa-helpers';
import { makeBackup } from '../fixtures/synthetic.mjs';

let g: Guards;
test.afterEach(() => assertClean(g));

const overflowX = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe('offline e navegação', () => {
  test('offline depois do 1º carregamento: todas as telas, link direto, registrar, importar e exportar', async ({ page, context }) => {
    g = await guard(page);
    await openApp(page);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
    const cacheNames = await page.evaluate(() => caches.keys());
    expect(cacheNames.some((k) => k.startsWith('headache-tracker-'))).toBe(true);

    await context.setOffline(true);
    g.failed.length = 0;
    for (const hash of ['#/', '#/historico', '#/registrar', '#/analises', '#/ajustes', '#/rota-inexistente']) {
      await page.goto(`./${hash}`);
      await expect(page.locator('main'), hash).toBeVisible();
    }
    await expect(page.locator('h1.title')).toHaveText('Página não encontrada.');
    // fonte própria carregada do cache
    expect(await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts].some((f) => f.status === 'loaded');
    })).toBe(true);

    await page.goto('./#/registrar');
    await page.locator('.scale-seg[data-i="5"]').click();
    await page.getByRole('button', { name: 'Salvar crise' }).click();
    await expect(page.getByRole('status').getByText(/Crise registrada/)).toBeVisible();
    await chooseBackup(page, makeBackup(makeEpisodes(10, { seed: 301, now: NOW_LOCAL }) as Episode[]));
    await page.getByRole('button', { name: 'Juntar', exact: true }).click();
    await expect(page.getByRole('status').getByText(/Backup importado: 10 novas/)).toBeVisible();
    const dl = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Exportar backup' }).click();
    expect((await dl).suggestedFilename()).toMatch(/^headache-tracker-backup-/);
    await page.reload();
    expect(await settingsCount(page)).toBe(11);
    expect(g.failed, 'nenhuma requisição falhou offline').toEqual([]);
    await context.setOffline(false);
  });

  test('navegação mobile: abas, voltar, filtros preservados, formulário sem barra de abas', async ({ page }) => {
    g = await guard(page, { fixedTime: FIXED_INSTANT });
    await openApp(page, '#/ajustes');
    await seed(page, makeEpisodes(15, { seed: 302, now: NOW_LOCAL }) as Episode[]);
    const nav = page.getByRole('navigation', { name: 'Navegação principal' });
    await expect(nav.getByRole('link')).toHaveCount(5);
    for (const [tab, heading] of [['Início', null], ['Histórico', 'Histórico'], ['Análises', 'Análises'], ['Ajustes', 'Ajustes']] as const) {
      await goTab(page, tab);
      await expect(nav.getByRole('link', { name: tab })).toHaveAttribute('aria-current', 'page');
      if (heading) await expect(page.locator('h1.title')).toHaveText(heading);
    }
    // Histórico → filtro → detalhe → Voltar mantém o filtro
    await goTab(page, 'Histórico');
    await page.getByRole('combobox', { name: 'Intensidade' }).selectOption('moderate');
    const n = await page.locator('.ep-row').count();
    await page.locator('.ep-row').first().click();
    await expect(nav.getByRole('link', { name: 'Histórico' })).toHaveAttribute('aria-current', 'page');
    await page.getByRole('button', { name: 'Voltar' }).click();
    await expect(page.getByRole('combobox', { name: 'Intensidade' })).toHaveValue('moderate');
    await expect(page.locator('.ep-row')).toHaveCount(n);
    // botão "voltar" do sistema a partir do detalhe
    await page.locator('.ep-row').first().click();
    await page.goBack();
    await expect(page.locator('h1.title')).toHaveText('Histórico');
    // Registrar: barra de abas some; cancelar sem alterações volta sem perguntar
    await goTab(page, 'Registrar crise');
    await expect(nav).toHaveCount(0);
    await page.getByRole('button', { name: 'Cancelar' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(nav).toBeVisible();
    // link direto para um detalhe: "Voltar" cai no Histórico
    const id = (makeEpisodes(1, { seed: 302, now: NOW_LOCAL }) as Episode[])[0]!.id;
    await openApp(page, `#/crise/${id}`);
    await page.getByRole('button', { name: 'Voltar' }).click();
    await expect(page.locator('h1.title')).toHaveText('Histórico');
    // período das Análises lembrado durante a sessão
    await goTab(page, 'Análises');
    await page.getByRole('radio', { name: '1 ano' }).click();
    await goTab(page, 'Início');
    await goTab(page, 'Análises');
    await expect(page.getByRole('radio', { name: '1 ano' })).toHaveAttribute('aria-checked', 'true');
    // dica de instalação (iPhone no Safari) pode ser dispensada e não volta
    await goTab(page, 'Início');
    await page.getByRole('button', { name: 'Dispensar dica' }).click();
    await page.reload();
    await expect(page.getByRole('complementary', { name: 'Instalar na Tela de Início' })).toHaveCount(0);
  });
});

test.describe('tamanhos de tela', () => {
  const long = (n: number, c = 'A') => c.repeat(n);
  const worst: Episode = qaEp({
    id: 'longo',
    startAt: '2026-12-16T23:45',
    endAt: '2026-12-17T01:05',
    intensity: 10,
    locations: ['frontal', 'temporal_right', 'temporal_left', 'behind_eyes', 'top', 'nape', 'diffuse', 'other'],
    locationOther: long(200),
    painTypes: ['pressure', 'throbbing', 'stabbing', 'tightening', 'other'],
    painTypeOther: long(200, 'B'),
    notes: long(2000, 'C'),
    food: { ate: true, lastMealTime: '20:15', description: long(1000, 'D'), categories: ['light_meal', 'heavy_meal', 'bread_pasta', 'sweets', 'dairy', 'processed_meat', 'fried', 'fast_food', 'fruit', 'alcohol', 'other'] },
    caffeine: { coffee: true, coffeeCups: 20, coffeeTime: '18:00', otherSources: ['tea', 'soda', 'energy_drink', 'other'] },
    factors: { sleepQuality: 'bad', sleepHours: 24, water: 'low', stress: 'high', exercise: true, screens: true },
    medication: { taken: true, items: Array.from({ length: 10 }, (_, i) => ({ name: `${i}${long(199, 'M')}`, time: '23:59' })) },
  });

  const sizes: [string, number, number][] = [
    ['iPhone SE 1ª geração', 320, 568],
    ['Android compacto', 360, 740],
    ['iPhone SE/8', 375, 667],
    ['iPhone 13/14', 390, 844],
    ['iPhone 11/XR', 414, 896],
    ['iPhone Pro Max', 430, 932],
    ['iPhone em paisagem', 844, 390],
    ['iPad retrato', 768, 1024],
    ['iPad paisagem', 1024, 768],
  ];

  test('sem rolagem horizontal em nenhuma tela, com textos no tamanho máximo', async ({ page }) => {
    test.setTimeout(180_000);
    g = await guard(page, { fixedTime: FIXED_INSTANT });
    await openApp(page, '#/ajustes');
    await seed(page, [worst, ...(makeEpisodes(40, { seed: 303, now: NOW_LOCAL }) as Episode[])]);
    const problems: string[] = [];
    for (const [name, w, h] of sizes) {
      await page.setViewportSize({ width: w, height: h });
      for (const hash of ['#/', '#/historico', '#/registrar', '#/analises', '#/ajustes', '#/crise/longo', '#/crise/longo/editar']) {
        await page.goto(`./${hash}`);
        await expect(page.locator('main')).toBeVisible();
        if (hash.endsWith('editar')) {
          const closed = page.locator('.disclosure-btn[aria-expanded="false"]');
          while ((await closed.count()) > 0) await closed.first().click();
        }
        if (hash === '#/analises') {
          await page.getByRole('radio', { name: 'Tudo' }).click();
          for (const s of await page.getByText('Ver dados em tabela').all()) await s.click();
        }
        // estado estável (o estouro transitório do 1º quadro é o bug QA-12, testado à parte)
        const o = await expect
          .poll(() => overflowX(page), { timeout: 2000 })
          .toBeLessThanOrEqual(0)
          .then(() => 0)
          .catch(async () => overflowX(page));
        if (o > 0) problems.push(`${name} ${w}×${h} ${hash}: ${o}px`);
        // barra inferior inteira dentro da tela
        if (!hash.includes('registrar') && !hash.endsWith('editar')) {
          const box = await page.locator('nav.tabbar').boundingBox();
          if (!box || box.y + box.height > h + 1 || box.width > w + 1) problems.push(`${name} ${hash}: barra de abas fora da tela`);
        }
      }
      // diálogo de exclusão cabe na tela
      await page.goto('./#/crise/longo');
      await page.getByRole('button', { name: 'Excluir crise' }).click();
      const dlg = page.getByRole('dialog');
      await expect(dlg).toBeVisible();
      const b = await dlg.boundingBox();
      if (!b || b.x < 0 || b.x + b.width > w + 1) problems.push(`${name}: diálogo maior que a tela`);
      await page.keyboard.press('Escape');
    }
    expect(problems).toEqual([]);
  });

  test('QA-12: a 320 px, nenhum quadro da abertura do Início/Análises tem rolagem horizontal', async ({ page }) => {
    g = await guard(page, { fixedTime: FIXED_INSTANT });
    await openApp(page, '#/ajustes');
    await seed(page, makeEpisodes(20, { seed: 305, now: NOW_LOCAL }) as Episode[]);
    // amostra a largura do documento em TODOS os quadros desde o carregamento
    await page.addInitScript(() => {
      const w = window as unknown as { __maxOverflow: number };
      w.__maxOverflow = 0;
      const tick = () => {
        const d = document.documentElement;
        // nos primeiros quadros o documento ainda pode não existir (erro do próprio teste, antes oculto pelo test.fail)
        if (d) w.__maxOverflow = Math.max(w.__maxOverflow, d.scrollWidth - d.clientWidth);
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await page.setViewportSize({ width: 320, height: 568 });
    const worst: Record<string, number> = {};
    for (const hash of ['#/', '#/analises']) {
      await page.goto(`./${hash}`);
      await page.reload();
      await expect(page.locator('main')).toBeVisible();
      await page.waitForTimeout(800);
      worst[hash] = await page.evaluate(() => (window as unknown as { __maxOverflow: number }).__maxOverflow);
    }
    expect(worst).toEqual({ '#/': 0, '#/analises': 0 });
  });

  test('QA-11: gráfico de frequência com 2 intervalos não repete o rótulo do eixo', async ({ page }) => {
    g = await guard(page, { fixedTime: FIXED_INSTANT });
    await openApp(page, '#/ajustes');
    await seed(page, [qaEp({ startAt: '2026-12-16T10:00' }), qaEp({ startAt: '2026-12-17T08:00' })]);
    await goTab(page, 'Análises');
    await page.getByRole('radio', { name: 'Tudo' }).click();
    const ticks = await page.locator('.chart').nth(1).locator('text.tick').allTextContents();
    const axis = ticks.filter((t) => /\D/.test(t));
    expect(new Set(axis).size, `rótulos: ${axis.join(' | ')}`).toBe(axis.length);
  });
});

test.describe('desempenho com 2.000 registros', () => {
  test('importar, abrir Início, Histórico (paginado) e Análises "Tudo" em tempo aceitável', async ({ page }) => {
    test.setTimeout(120_000);
    g = await guard(page, { fixedTime: FIXED_INSTANT });
    const many = makeEpisodes(2000, { seed: 304, now: NOW_LOCAL, days: 730 }) as Episode[];
    const timings: Record<string, number> = {};
    const time = async (label: string, fn: () => Promise<void>) => {
      const t0 = Date.now();
      await fn();
      timings[label] = Date.now() - t0;
    };
    await openApp(page, '#/ajustes');
    await time('ler e validar arquivo (prévia)', async () => {
      await chooseBackup(page, makeBackup(many));
      await expect(page.getByText(/com 2000 crises\./)).toBeVisible({ timeout: 20_000 });
    });
    await time('gravar (Juntar)', async () => {
      await page.getByRole('button', { name: 'Juntar', exact: true }).click();
      await expect(page.getByRole('status').getByText('Backup importado: 2000 novas, 0 atualizadas')).toBeVisible({ timeout: 20_000 });
    });
    await time('recarregar app (ler 2.000 do IndexedDB)', async () => {
      await page.reload();
      await expect(page.locator('.kv', { hasText: 'Crises registradas' }).locator('dd')).toHaveText('2000', { timeout: 20_000 });
    });
    await time('Início', async () => {
      await goTab(page, 'Início');
      await expect(page.locator('.total-line')).toContainText('2000 crises registradas no total.');
    });
    // SEC-05: o Histórico mostra 60 por vez (antes montava as 2.000 linhas de uma vez).
    await time('Histórico (contagem total + primeiras 60 linhas)', async () => {
      await goTab(page, 'Histórico');
      await expect(page.locator('.result-line .muted')).toHaveText('2000 crises', { timeout: 20_000 });
      await expect(page.locator('.ep-row')).toHaveCount(60);
      await expect(page.locator('.show-more .caption')).toHaveText('Mostrando 60 de 2000 crises.');
    });
    await time('Histórico: mostrar mais 60', async () => {
      await page.getByRole('button', { name: 'Mostrar mais 60' }).click();
      await expect(page.locator('.ep-row')).toHaveCount(120);
    });
    await time('filtro de intensidade', async () => {
      await page.getByRole('combobox', { name: 'Intensidade' }).selectOption('severe');
      await expect(page.locator('.result-line .muted')).toHaveText(`${many.filter((e) => e.intensity >= 7).length} crises`);
    });
    await time('Análises "Tudo"', async () => {
      await goTab(page, 'Análises');
      await page.getByRole('radio', { name: 'Tudo' }).click();
      await expect(page.locator('.summary .kv').first().locator('dd')).toHaveText('2000');
    });
    await time('exportar', async () => {
      await goTab(page, 'Ajustes');
      const dl = page.waitForEvent('download');
      await page.getByRole('button', { name: 'Exportar backup' }).click();
      await dl;
    });
    test.info().annotations.push({ type: 'tempos (ms)', description: JSON.stringify(timings) });
    console.log('QA desempenho 2.000 registros (ms):', JSON.stringify(timings));
    for (const [k, v] of Object.entries(timings)) expect(v, k).toBeLessThan(5000);
  });
});
