/**
 * Testes ponta a ponta no build de produção (com CSP e service worker), em viewport de iPhone.
 * Todos os dados são sintéticos.
 */
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { makeBackup, makeEpisodes } from '../fixtures/synthetic.mjs';

const consoleErrors: string[] = [];
const externalRequests: string[] = [];

let appOrigin = '';

/** Páginas internas do navegador (edge://, chrome://) não são requisições do app. */
const isBrowserInternal = (url: string) => /^(edge|chrome|devtools|chrome-extension):/.test(url);

/**
 * SEC-12: monitora requisições no CONTEXTO (inclui as do service worker, que não aparecem em
 * page.on('request')) e erros de console de todas as páginas do contexto. O Edge abre a página
 * interna de downloads (edge://downloads-hub) no mesmo contexto; ela não é do app e é ignorada.
 */
function watchContext(context: BrowserContext) {
  context.on('request', (r) => {
    const u = new URL(r.url());
    if (!['data:', 'blob:'].includes(u.protocol) && !isBrowserInternal(r.url()) && u.origin !== appOrigin) {
      externalRequests.push(`${r.serviceWorker() ? '[service worker] ' : ''}${r.url()}`);
    }
  });
  context.on('page', (p) => watchPage(p));
}

function watchPage(page: Page) {
  page.on('console', (m) => m.type() === 'error' && !isBrowserInternal(page.url()) && consoleErrors.push(m.text()));
  page.on('pageerror', (e) => !isBrowserInternal(page.url()) && consoleErrors.push(String(e)));
}

test.beforeEach(async ({ page, context, baseURL }) => {
  consoleErrors.length = 0;
  externalRequests.length = 0;
  appOrigin = new URL(baseURL!).origin;
  watchContext(context);
  watchPage(page);
  // Força o caminho de download (no Windows o Edge também oferece navigator.share).
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
  });
});

test.afterEach(() => {
  expect(externalRequests, 'nenhuma requisição para fora da origem').toEqual([]);
  expect(consoleErrors.filter((e) => /Content Security Policy|Refused|Trusted(Script|HTML)/.test(e)), 'sem violações de CSP nem de Trusted Types').toEqual([]);
  expect(consoleErrors, 'sem erros no console').toEqual([]);
});

async function openApp(page: Page, hash = '') {
  await page.goto(`./${hash}`);
  await expect(page.locator('main')).toBeVisible();
}

async function writeSynthetic(path: string, count: number, seed = 11) {
  writeFileSync(path, JSON.stringify(makeBackup(makeEpisodes(count, { seed }))));
}

async function importFile(page: Page, path: string) {
  await page.goto('./#/ajustes');
  await page.locator('input[type="file"]').setInputFiles(path);
}

test('registro rápido: intensidade + salvar, depois "a dor passou"', async ({ page }) => {
  await openApp(page);
  await expect(page.getByRole('heading', { name: 'Nenhuma crise registrada' })).toBeVisible();

  await page.getByRole('link', { name: 'Registrar crise' }).click();
  await expect(page.getByRole('heading', { name: 'Nova crise' })).toBeVisible();

  // Sem intensidade: não salva e explica.
  await page.getByRole('button', { name: 'Salvar crise' }).click();
  await expect(page.getByText('Escolha a intensidade de 0 a 10.')).toBeVisible();

  // Teclado no slider (acessibilidade): End = 10, duas setas para a esquerda = 8.
  const slider = page.getByRole('slider', { name: /Intensidade da dor/ });
  await slider.focus();
  await page.keyboard.press('End');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(slider).toHaveAttribute('aria-valuenow', '8');

  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByRole('status').getByText(/Crise registrada/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Crise em andamento' })).toBeVisible();

  await page.getByRole('button', { name: 'A dor passou' }).click();
  await expect(page.getByText(/Término registrado/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Teve crise hoje' })).toBeVisible();

  // Persistência: recarregar mantém o registro.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Teve crise hoje' })).toBeVisible();
  await page.getByRole('link', { name: 'Histórico' }).click();
  await expect(page.locator('.result-line')).toContainText('1 crise');
});

test('registro completo, edição e exclusão com confirmação', async ({ page }) => {
  await openApp(page, '#/registrar');
  await page.locator('.scale-seg[data-i="6"]').click();
  await page.getByRole('button', { name: 'Outro horário' }).click();
  await page.locator('#start-date').fill('2026-12-01');
  await page.locator('#start-time').fill('14:30');
  await page.getByRole('button', { name: 'Já passou' }).click();
  await page.getByRole('button', { name: 'Outro horário' }).nth(1).click();
  await page.locator('#end-date').fill('2026-12-01');
  await page.locator('#end-time').fill('16:00');
  await page.getByRole('button', { name: 'Têmpora direita' }).click();
  await page.getByRole('button', { name: 'Pulsante' }).click();

  await page.getByRole('button', { name: /Café e cafeína/ }).click();
  await page.getByRole('group', { name: 'Tomou café?' }).getByRole('button', { name: 'Sim' }).click();
  await page.getByRole('button', { name: 'Aumentar xícaras de café' }).click();
  await page.getByRole('button', { name: 'Aumentar xícaras de café' }).click();

  await page.getByRole('button', { name: /Observações/ }).click();
  const xss = '<img src=x onerror="window.__xss=1">';
  await page.locator('#notes').fill(xss);

  await page.getByRole('button', { name: 'Salvar crise' }).click();
  await expect(page.getByRole('status').getByText('Crise registrada')).toBeVisible();

  await page.getByRole('link', { name: 'Histórico' }).click();
  await page.getByRole('link', { name: /ter, 1 dez/ }).click();
  await expect(page.getByText('14:30 até 16:00')).toBeVisible();
  await expect(page.getByText('durou 1h 30min', { exact: false })).toBeVisible();
  await expect(page.getByText('Têmpora direita')).toBeVisible();
  await expect(page.getByText('Sim, 1,5 xícaras')).toBeVisible();
  // Texto do usuário aparece como texto, sem executar.
  await expect(page.getByText(xss)).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();

  // Editar
  await page.getByRole('button', { name: 'Editar' }).click();
  await page.locator('.scale-seg[data-i="9"]').click();
  await page.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(page.getByText('Alterações salvas')).toBeVisible();
  await expect(page.getByText('Forte, durou 1h 30min')).toBeVisible();

  // Excluir: cancelar mantém, confirmar remove.
  await page.getByRole('button', { name: 'Excluir crise' }).click();
  await expect(page.getByRole('dialog', { name: 'Excluir esta crise?' })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.getByRole('button', { name: 'Excluir crise' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Excluir' }).click();
  await expect(page.getByText('Crise excluída')).toBeVisible();
  await expect(page.getByText('Ainda não há crises registradas.')).toBeVisible();
});

test('descartar formulário preenchido pede confirmação', async ({ page }) => {
  await openApp(page, '#/registrar');
  await page.locator('.scale-seg[data-i="3"]').click();
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByRole('dialog', { name: 'Descartar este registro?' })).toBeVisible();
  await page.getByRole('button', { name: 'Continuar editando' }).click();
  await expect(page.locator('.scale')).toHaveAttribute('data-i', '3');
});

test('início no futuro é rejeitado', async ({ page }) => {
  await openApp(page, '#/registrar');
  await page.locator('.scale-seg[data-i="5"]').click();
  await page.getByRole('button', { name: 'Outro horário' }).click();
  await page.locator('#start-date').evaluate((el: HTMLInputElement) => el.removeAttribute('max'));
  await page.locator('#start-date').fill('2099-01-01');
  await page.getByRole('button', { name: 'Salvar crise' }).click();
  await expect(page.getByText('O início não pode estar no futuro.')).toBeVisible();
});

test('importar backup, filtrar e ver análises', async ({ page }, info) => {
  const file = info.outputPath('synthetic.json');
  await writeSynthetic(file, 40, 21);
  const episodes = JSON.parse(readFileSync(file, 'utf8')).episodes as { intensity: number }[];
  const severe = episodes.filter((e) => e.intensity >= 7).length;

  await importFile(page, file);
  await expect(page.getByText(/com 40 crises/)).toBeVisible();
  await page.getByRole('button', { name: 'Juntar', exact: true }).click();
  await expect(page.getByText(/Backup importado: 40 novas/)).toBeVisible();

  await page.getByRole('link', { name: 'Histórico' }).click();
  await expect(page.locator('.result-line')).toContainText('40 crises');
  await page.getByRole('combobox', { name: 'Intensidade' }).selectOption('severe');
  await expect(page.locator('.result-line')).toContainText(severe === 1 ? '1 crise' : `${severe} crises`);
  await expect(page.locator('.ep-row .ibadge')).toHaveCount(severe);
  for (const t of await page.locator('.ep-row .ibadge [aria-hidden="true"]').allTextContents()) {
    expect(Number(t)).toBeGreaterThanOrEqual(7);
  }
  await page.getByRole('button', { name: 'Limpar filtros' }).click();
  await expect(page.locator('.result-line')).toContainText('40 crises');

  await page.getByRole('link', { name: 'Análises' }).click();
  await page.getByRole('radio', { name: 'Tudo' }).click();
  await expect(page.locator('.summary .kv').first()).toContainText('40');
  // UX-18: a seção de frases geradas passou a se chamar "Nos seus registros" ("Observações" é o campo livre).
  await expect(page.getByRole('heading', { name: 'Nos seus registros' })).toBeVisible();
  await expect(page.locator('.insights li').first()).toBeVisible();
});

test('exportar e reimportar: substituir e mesclar sem duplicar', async ({ page, browser }, info) => {
  const file = info.outputPath('seed.json');
  await writeSynthetic(file, 12, 33);
  await importFile(page, file);
  await page.getByRole('button', { name: 'Juntar', exact: true }).click();
  await expect(page.getByText(/Backup importado/)).toBeVisible();

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar backup' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^headache-tracker-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const exported = info.outputPath('exported.json');
  await download.saveAs(exported);
  const data = JSON.parse(readFileSync(exported, 'utf8'));
  expect(data.format).toBe('headache-tracker-backup');
  expect(data.schemaVersion).toBe(1);
  expect(data.episodes).toHaveLength(12);
  await expect(page.getByText('Último backup')).toBeVisible();
  await expect(page.locator('.kv', { hasText: 'Último backup' })).not.toContainText('Nunca');

  // Reimportar o mesmo arquivo: nada muda.
  await importFile(page, exported);
  await expect(page.getByText('Todos os registros do arquivo já estão neste aparelho. Nada mudaria.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Juntar', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Cancelar importação' }).click();

  // Novo aparelho (contexto limpo): substituir.
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  watchContext(ctx2);
  const p2 = await ctx2.newPage();
  await p2.goto('./#/registrar');
  await p2.locator('.scale-seg[data-i="2"]').click();
  await p2.getByRole('button', { name: 'Salvar crise' }).click();
  await expect(p2.getByRole('status').getByText(/Crise registrada/)).toBeVisible();
  await importFile(p2, exported);
  await p2.getByRole('button', { name: 'Substituir', exact: true }).click();
  await expect(p2.getByRole('dialog', { name: 'Substituir todos os dados?' })).toBeVisible();
  await p2.getByRole('dialog').getByRole('button', { name: 'Substituir' }).click();
  await expect(p2.getByText(/Dados substituídos: 12 crises importadas/)).toBeVisible();
  await expect(p2.locator('.kv', { hasText: 'Crises registradas' })).toContainText('12');

  // Mesclar outro backup com parte repetida.
  const partial = info.outputPath('partial.json');
  const more = makeEpisodes(5, { seed: 77 });
  writeFileSync(partial, JSON.stringify(makeBackup([...data.episodes.slice(0, 4), ...more])));
  await importFile(p2, partial);
  await expect(p2.getByText(/5 crises novas.*4 já existentes/)).toBeVisible();
  await p2.getByRole('button', { name: 'Juntar', exact: true }).click();
  await expect(p2.locator('.kv', { hasText: 'Crises registradas' })).toContainText('17');
  await ctx2.close();
});

test('arquivos inválidos são rejeitados com mensagem clara e sem alterar dados', async ({ page }, info) => {
  await openApp(page, '#/registrar');
  await page.locator('.scale-seg[data-i="4"]').click();
  await page.getByRole('button', { name: 'Salvar crise' }).click();
  await expect(page.getByRole('status').getByText(/Crise registrada/)).toBeVisible();

  const cases: [string, string, RegExp][] = [
    ['corrupt.json', '{"format":"headache-tracker-backup","episodes":[{', /não é um JSON válido/],
    ['other.json', '{"foo": 1}', /não é um backup do Headache Tracker/],
    ['newer.json', JSON.stringify({ ...makeBackup([]), schemaVersion: 99 }), /versão mais nova/],
    [
      'bad-record.json',
      JSON.stringify(makeBackup(makeEpisodes(3).map((e, i) => (i === 1 ? ({ ...e, intensity: 'alta' } as unknown as typeof e) : e)))),
      /registros inválidos/,
    ],
  ];
  for (const [name, content, msg] of cases) {
    const p = info.outputPath(name);
    writeFileSync(p, content);
    await importFile(page, p);
    await expect(page.getByRole('alert')).toContainText(msg);
    await expect(page.getByRole('alert')).toContainText('Seus dados atuais não foram alterados.');
    await expect(page.locator('.kv', { hasText: 'Crises registradas' })).toContainText('1');
  }
});

test('funciona offline depois do primeiro carregamento', async ({ page, context }) => {
  await openApp(page);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // Garante que a página está sob controle do service worker.
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Nenhuma crise registrada' })).toBeVisible();
  await page.getByRole('link', { name: 'Registrar crise' }).click();
  await page.locator('.scale-seg[data-i="5"]').click();
  await page.getByRole('button', { name: 'Salvar crise' }).click();
  await expect(page.getByRole('status').getByText(/Crise registrada/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Crise em andamento' })).toBeVisible();
  await context.setOffline(false);
});

test('sem rolagem horizontal em larguras de iPhone', async ({ page }, info) => {
  const file = info.outputPath('wide.json');
  await writeSynthetic(file, 30, 5);
  await importFile(page, file);
  await page.getByRole('button', { name: 'Juntar', exact: true }).click();
  await expect(page.getByText(/Backup importado/)).toBeVisible();

  for (const width of [320, 375, 430]) {
    await page.setViewportSize({ width, height: 800 });
    for (const hash of ['#/', '#/historico', '#/registrar', '#/analises', '#/ajustes']) {
      await page.goto(`./${hash}`);
      await expect(page.locator('main')).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${hash} em ${width}px`).toBeLessThanOrEqual(0);
      // Texto cortado por um contêiner com overflow oculto não gera rolagem, mas some da tela:
      // nenhum texto visível pode passar da borda da tela.
      const clipped = await page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const out: string[] = [];
        for (const el of document.querySelectorAll<HTMLElement>('main *')) {
          if (el.closest('.sr-only, svg, [aria-hidden="true"]')) continue;
          const hasText = [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim() !== '');
          if (!hasText) continue;
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          if (r.right > vw + 1 || r.left < -1) out.push(`${el.className || el.tagName}: "${el.textContent!.trim().slice(0, 40)}"`);
        }
        return out;
      });
      expect(clipped, `texto fora da tela em ${hash} a ${width}px`).toEqual([]);
    }
  }
});

test('manifest e ícones para instalação no iPhone', async ({ page, request }) => {
  await openApp(page);
  const manifestHref = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(manifestHref).toBe('./manifest.webmanifest');
  const manifest = await (await request.get(manifestHref!)).json();
  expect(manifest.display).toBe('standalone');
  expect(manifest.start_url).toBe('./');
  expect(manifest.scope).toBe('./');
  for (const icon of manifest.icons) expect((await request.get(icon.src)).status()).toBe(200);
  const touch = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
  const res = await request.get(touch!);
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toContain('image/png');
  await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute('content', 'yes');
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /viewport-fit=cover/);
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveCount(1);
});
