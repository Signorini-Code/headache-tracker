/**
 * QA E2E — exportação, importação (substituir/mesclar), backups duplicados, arquivos ruins,
 * falhas de armazenamento simuladas no navegador, persistência e isolamento entre contextos.
 */
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { parseEpisode } from '../../src/domain/validation';
import type { Episode } from '../../src/domain/types';
import { makeBackup, makeEpisodes } from '../fixtures/synthetic.mjs';
import {
  assertClean,
  chooseBackup,
  FIXED_INSTANT,
  goTab,
  guard,
  type Guards,
  NOW_LOCAL,
  openApp,
  seed,
  settingsCount,
} from './e2e-helpers';
import { qaEp } from './qa-helpers';

let g: Guards;
test.beforeEach(async ({ page }) => {
  g = await guard(page, { fixedTime: FIXED_INSTANT });
});
test.afterEach(() => assertClean(g));

const alertPanel = (page: Page) => page.locator('.import-error');
const synth = (n: number, seed: number) => makeEpisodes(n, { seed, now: NOW_LOCAL }) as Episode[];

async function exportFile(page: Page, outPath: string) {
  if (!page.url().includes('#/ajustes')) await openApp(page, '#/ajustes');
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar backup' }).click();
  const d = await dl;
  await d.saveAs(outPath);
  return { name: d.suggestedFilename(), json: JSON.parse(readFileSync(outPath, 'utf8')) };
}

test('exportação: arquivo completo, nome com data local, lembrete some e "Último backup" atualiza', async ({ page }, info) => {
  const data = synth(25, 101);
  await openApp(page, '#/ajustes');
  await expect(page.getByRole('button', { name: 'Exportar backup' })).toBeDisabled(); // sem dados
  await seed(page, data);
  await goTab(page, 'Início');
  await expect(page.getByText('Você ainda não fez nenhum backup.')).toBeVisible();
  const { name, json } = await exportFile(page, info.outputPath('export.json'));
  expect(name).toBe('headache-tracker-backup-2026-12-17.json');
  expect(json.format).toBe('headache-tracker-backup');
  expect(json.schemaVersion).toBe(1);
  expect(json.exportedAt).toBe(FIXED_INSTANT.toISOString());
  expect(json.episodeCount).toBe(25);
  expect(json.settings).toEqual({ theme: 'system' });
  // conteúdo idêntico ao que foi importado (após normalização) e em ordem cronológica
  const expected = data.map((e) => {
    const r = parseEpisode(e);
    if (!r.ok) throw new Error('fixture inválida');
    return r.value;
  });
  const byId = new Map(expected.map((e) => [e.id, e]));
  for (const e of json.episodes as Episode[]) expect(e).toEqual(byId.get(e.id));
  const starts = (json.episodes as Episode[]).map((e) => e.startAt);
  expect(starts).toEqual([...starts].sort());
  await expect(page.locator('.kv', { hasText: 'Último backup' }).locator('dd')).toHaveText('quinta-feira, 17 de dezembro');
  await goTab(page, 'Início');
  await expect(page.getByText('Você ainda não fez nenhum backup.')).toHaveCount(0);
});

test('mesclar: reimportar o mesmo arquivo, backup duplicado e backup com parte repetida', async ({ page }, info) => {
  const a = synth(30, 102);
  await openApp(page, '#/ajustes');
  await seed(page, a);
  const { json } = await exportFile(page, info.outputPath('a.json'));

  // 1) o mesmo arquivo de novo (2 vezes): nada muda e o botão fica desativado
  for (let i = 0; i < 2; i++) {
    await chooseBackup(page, json);
    await expect(page.getByText('Todos os registros do arquivo já estão neste aparelho. Nada mudaria.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Juntar', exact: true })).toBeDisabled();
    await page.getByRole('button', { name: 'Cancelar importação' }).click();
  }
  expect(await settingsCount(page)).toBe(30);

  // 2) "outro aparelho": mesmas crises com outros ids + 5 novas + 3 repetidas dentro do arquivo
  const other = [
    ...a.slice(0, 10).map((e, i) => ({ ...e, id: `outro-${i}`, createdAt: '2026-12-16T10:00:00.000Z', updatedAt: '2026-12-16T10:00:00.000Z' })),
    ...synth(5, 103),
  ];
  const withDup = [...other, ...other.slice(10, 13).map((e) => ({ ...e, id: `${e.id}-dup` }))];
  await chooseBackup(page, makeBackup(withDup));
  // (texto exato com "serão" é verificado no teste do bug QA-06)
  await expect(page.locator('.import-option').first()).toContainText(/5 crises novas\. 13 já existentes \S+ ignoradas\. Nenhum registro atual é apagado\./);
  await page.getByRole('button', { name: 'Juntar', exact: true }).click();
  await expect(page.getByRole('status').getByText('Backup importado: 5 novas, 0 atualizadas')).toBeVisible();
  expect(await settingsCount(page)).toBe(35);

  // 3) versão editada mais recente de um registro (mesmo id) atualiza; mais antiga é ignorada
  const edited = { ...a[0]!, intensity: a[0]!.intensity === 10 ? 9 : 10, updatedAt: '2026-12-17T14:00:00.000Z' };
  const stale = { ...a[1]!, intensity: a[1]!.intensity === 0 ? 1 : 0, updatedAt: '2020-01-01T00:00:00.000Z' };
  await chooseBackup(page, makeBackup([edited, stale]));
  await expect(page.locator('.import-option').first()).toContainText('0 crises novas, 1 atualizada. 1 já existente será ignorada.');
  await page.getByRole('button', { name: 'Juntar', exact: true }).click();
  await expect(page.getByRole('status').getByText('Backup importado: 0 novas, 1 atualizada')).toBeVisible();
  expect(await settingsCount(page)).toBe(35);
  await openApp(page, `#/crise/${a[0]!.id}`);
  await expect(page.locator('.detail-head .ibadge').first()).toContainText(String(edited.intensity));

  // 4) persistência após recarregar
  await page.reload();
  expect(await settingsCount(page)).toBe(35);
});

test('substituir: confirma, troca tudo, aplica tema do backup e preserva "Último backup"', async ({ page }) => {
  await openApp(page, '#/ajustes');
  await seed(page, synth(8, 104));
  const incoming = synth(3, 105);
  await chooseBackup(page, { ...makeBackup(incoming), settings: { theme: 'light' } });
  await page.getByRole('button', { name: 'Substituir', exact: true }).click();
  const dlg = page.getByRole('dialog', { name: 'Substituir todos os dados?' });
  await expect(dlg).toContainText('As 8 crises registradas neste aparelho serão apagadas e substituídas por 3 crises do arquivo.');
  await dlg.getByRole('button', { name: 'Cancelar' }).click();
  await expect(dlg).toBeHidden(); // fecha no quadro seguinte
  expect(await settingsCount(page)).toBe(8);
  await page.getByRole('region', { name: 'Revisar importação' }).getByRole('button', { name: 'Substituir' }).click();
  await expect(dlg).toBeVisible();
  await dlg.getByRole('button', { name: 'Substituir' }).click();
  await expect(page.getByRole('status').getByText('Dados substituídos: 3 crises importadas')).toBeVisible();
  expect(await settingsCount(page)).toBe(3);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.getByRole('group', { name: 'Tema' }).getByRole('button', { name: 'Claro' })).toHaveAttribute('aria-pressed', 'true');
});

test('arquivos inválidos: mensagens claras e nenhum dado alterado', async ({ page }) => {
  await openApp(page, '#/ajustes');
  await seed(page, synth(4, 106));
  const valid = JSON.stringify(makeBackup(synth(3, 107)));
  const cases: [string, Buffer, RegExp][] = [
    ['vazio.json', Buffer.alloc(0), /O arquivo está vazio\./],
    ['espacos.json', Buffer.from('   \n'), /não é um JSON válido/],
    ['truncado.json', Buffer.from(valid.slice(0, valid.length / 2)), /não é um JSON válido/],
    ['imagem.json', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]), /não é um JSON válido/],
    ['lista.json', Buffer.from('[1,2,3]'), /não é um backup do Headache Tracker/],
    ['outro-app.json', Buffer.from('{"version":1,"entries":[]}'), /não é um backup do Headache Tracker/],
    ['novo.json', Buffer.from(JSON.stringify({ ...makeBackup([]), schemaVersion: 2 })), /versão mais nova do app/],
    ['antigo.json', Buffer.from(JSON.stringify({ ...makeBackup([]), schemaVersion: 0 })), /não é mais suportada/],
    ['sem-lista.json', Buffer.from(JSON.stringify({ ...makeBackup([]), episodes: null })), /O backup está incompleto/],
    ['registro-ruim.json', Buffer.from(JSON.stringify(makeBackup([qaEp({ startAt: '2026-02-31T10:00' })]))), /Registro 1: o campo "startAt"/],
    ['ids-repetidos.json', Buffer.from(JSON.stringify(makeBackup([qaEp({ id: 'x', startAt: '2026-12-01T10:00' }), qaEp({ id: 'x', startAt: '2026-12-02T10:00' })]))), /id se repete/],
    // QA-05: o limite de importação passou de 10 MB para 30 MB (cabe o que o app exporta); acima dele, recusa.
    ['gigante.json', Buffer.concat([Buffer.from('{"format":"headache-tracker-backup","x":"'), Buffer.alloc(31 * 1024 * 1024, 0x61), Buffer.from('"}')]), /grande demais para ser um backup deste app \(limite de 30 MB\)/],
  ];
  for (const [name, buf, msg] of cases) {
    await chooseBackup(page, buf, name);
    await expect(alertPanel(page), name).toContainText(msg);
    await expect(alertPanel(page)).toContainText('Seus dados atuais não foram alterados.');
    await page.getByRole('button', { name: 'Fechar' }).click();
  }
  // BOM UTF-8 é aceito; UTF-16 com BOM também (o Chromium detecta o BOM em Blob.text())
  for (const [name, buf] of [
    ['bom.json', Buffer.from(`﻿${valid}`)],
    ['utf16.json', Buffer.from(`﻿${valid}`, 'utf16le')],
  ] as const) {
    await chooseBackup(page, buf, name);
    await expect(page.getByText(/com 3 crises\./), name).toBeVisible();
    await page.getByRole('button', { name: 'Cancelar importação' }).click();
  }
  expect(await settingsCount(page)).toBe(4);
});

test('QA-06: texto da prévia de mesclagem com vários ignorados diz "serão ignoradas"', async ({ page }) => {
  const a = synth(3, 110);
  await openApp(page, '#/ajustes');
  await seed(page, a);
  await chooseBackup(page, makeBackup(a));
  await expect(page.getByText('Todos os registros do arquivo já estão neste aparelho. Nada mudaria.')).toBeVisible();
  await page.getByRole('button', { name: 'Cancelar importação' }).click();
  await chooseBackup(page, makeBackup([...a, ...synth(1, 111)]));
  await expect(page.locator('.import-option').first()).toContainText('1 crise nova. 3 já existentes serão ignoradas.');
  await page.getByRole('button', { name: 'Cancelar importação' }).click();
  // singular
  await chooseBackup(page, makeBackup([a[0]!, ...synth(2, 112)]));
  await expect(page.locator('.import-option').first()).toContainText('2 crises novas. 1 já existente será ignorada.');
});

test('JSON com __proto__/constructor não polui a página e não vira dado', async ({ page }) => {
  await openApp(page, '#/ajustes');
  const ep = JSON.stringify(qaEp({ id: 'p1', startAt: '2026-12-10T10:00' })).replace(
    /^\{/,
    '{"__proto__":{"polluted":"sim","intensity":10},"constructor":{"prototype":{"polluted2":1}},',
  );
  const text = `{"format":"headache-tracker-backup","schemaVersion":1,"exportedAt":"2026-12-17T10:00:00Z","__proto__":{"isAdmin":true},"settings":{"__proto__":{"theme":"dark"}},"episodes":[${ep}]}`;
  await chooseBackup(page, Buffer.from(text), 'proto.json');
  await page.getByRole('button', { name: 'Juntar', exact: true }).click();
  await expect(page.getByRole('status').getByText(/Backup importado: 1 nova/)).toBeVisible();
  const leaked = await page.evaluate(() => {
    const o = {} as Record<string, unknown>;
    return [o.polluted, o.polluted2, o.isAdmin, o.theme, o.intensity];
  });
  expect(leaked).toEqual([undefined, undefined, undefined, undefined, undefined]);
  await openApp(page, '#/crise/p1');
  await expect(page.locator('.detail-sub')).toHaveText(/^Moderada/); // intensidade 5, não 10
});

test('falha de armazenamento ao salvar (cota cheia): mensagem clara e nada gravado', async ({ page }) => {
  await page.addInitScript(() => {
    const realPut = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args: Parameters<IDBObjectStore['put']>) {
      if ((window as unknown as { __quota?: boolean }).__quota) throw new DOMException('cheio', 'QuotaExceededError');
      return realPut.apply(this, args);
    };
  });
  await openApp(page, '#/registrar');
  await page.evaluate(() => ((window as unknown as { __quota?: boolean }).__quota = true));
  await page.locator('.scale-seg[data-i="5"]').click();
  await page.getByRole('button', { name: 'Salvar crise' }).click();
  await expect(page.getByRole('status')).toContainText('Não foi possível salvar. Sem espaço de armazenamento no aparelho.');
  await expect(page.getByRole('heading', { name: 'Nova crise' })).toBeVisible(); // continua no formulário
  await page.evaluate(() => ((window as unknown as { __quota?: boolean }).__quota = false));
  await page.getByRole('button', { name: 'Salvar crise' }).click();
  await expect(page.getByRole('status').getByText(/Crise registrada/)).toBeVisible();
  expect(await settingsCount(page)).toBe(1);
});

test('transação abortada no meio da importação: "nada foi alterado" é verdade', async ({ page }) => {
  await page.addInitScript(() => {
    const realPut = IDBObjectStore.prototype.put;
    let n = 0;
    IDBObjectStore.prototype.put = function (...args: Parameters<IDBObjectStore['put']>) {
      const w = window as unknown as { __failAt?: number };
      if (w.__failAt && ++n === w.__failAt) this.transaction.abort();
      return realPut.apply(this, args);
    };
  });
  await openApp(page, '#/ajustes');
  await seed(page, synth(6, 108));
  await page.evaluate(() => ((window as unknown as { __failAt?: number }).__failAt = 20));
  // substituir (clear + puts) abortado no 20º put
  await chooseBackup(page, makeBackup(synth(40, 109)));
  await page.getByRole('button', { name: 'Substituir', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Substituir' }).click();
  await expect(page.getByRole('status')).toContainText('A importação falhou e nada foi alterado.');
  await page.reload();
  expect(await settingsCount(page)).toBe(6);
});

test('IndexedDB indisponível: tela de erro explicativa (sem cair para memória)', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', { value: undefined, configurable: true });
  });
  await page.goto('./'); // a tela de erro não tem <main>
  await expect(page.getByRole('heading', { name: 'Não foi possível abrir seus dados' })).toBeVisible();
  await expect(page.getByText('Este navegador não oferece armazenamento local (IndexedDB).')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
});

test('IndexedDB bloqueado (open lança SecurityError): tela de erro', async ({ page }) => {
  await page.addInitScript(() => {
    IDBFactory.prototype.open = function () {
      throw new DOMException('bloqueado', 'SecurityError');
    };
  });
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Não foi possível abrir seus dados' })).toBeVisible();
  await expect(page.getByText('Não foi possível abrir o armazenamento local.')).toBeVisible();
});

test('persistência ao recarregar/fechar e isolamento entre contextos (aparelhos)', async ({ page, browser, context }) => {
  await openApp(page, '#/registrar');
  await page.locator('.scale-seg[data-i="7"]').click();
  await page.getByRole('button', { name: 'Salvar crise' }).click();
  await expect(page.getByRole('status').getByText(/Crise registrada/)).toBeVisible();
  await page.close();
  const p2 = await context.newPage(); // mesma "instalação", nova aba
  await p2.goto('./');
  await expect(p2.locator('h1.title')).toHaveText('Crise em andamento');

  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  const other = await ctx.newPage();
  await other.goto('http://localhost:4173/');
  await expect(other.locator('h1.title')).toHaveText('Nenhuma crise registrada');
  await ctx.close();
});

test('duas abas: alteração em uma aparece na outra ao voltar (visibilitychange)', async ({ page, context }) => {
  await openApp(page);
  const p2 = await context.newPage();
  await p2.goto('./#/registrar');
  await p2.locator('.scale-seg[data-i="3"]').click();
  await p2.getByRole('button', { name: 'Salvar crise' }).click();
  await expect(p2.getByRole('status').getByText(/Crise registrada/)).toBeVisible();
  await expect(page.locator('h1.title')).toHaveText('Nenhuma crise registrada');
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.locator('h1.title')).toHaveText('Crise em andamento');
});

test('registro corrompido no banco: app abre, avisa e não exporta o registro ilegível', async ({ page }, info) => {
  await openApp(page, '#/ajustes');
  await seed(page, synth(3, 112));
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('headache-tracker');
        req.onsuccess = () => {
          const tx = req.result.transaction('episodes', 'readwrite');
          tx.objectStore('episodes').put({ id: 'quebrado', startAt: '2026-02-31T10:00', intensity: 'alta' });
          tx.oncomplete = () => {
            req.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
  await page.reload();
  await expect(page.locator('.kv', { hasText: 'Crises registradas' }).locator('dd')).toHaveText('3');
  // Ajustes agora tem outra nota (role=note) para quem usa o Safari fora do app instalado (UX-16);
  // por isso o aviso é localizado pelo texto.
  await expect(page.getByRole('note').filter({ hasText: 'não pôde ser lido' })).toHaveText(/1 registro salvo neste aparelho não pôde ser lido e não aparece no app\./);
  const { json } = await exportFile(page, info.outputPath('sem-quebrado.json'));
  expect((json.episodes as Episode[]).map((e) => e.id)).not.toContain('quebrado');
});

test('apagar todos os dados: exige digitar "apagar", limpa tudo e volta ao tema automático', async ({ page }) => {
  await openApp(page, '#/ajustes');
  await expect(page.getByRole('button', { name: 'Apagar todos os dados' })).toBeDisabled(); // nada para apagar
  await seed(page, synth(5, 113));
  await page.getByRole('group', { name: 'Tema' }).getByRole('button', { name: 'Escuro' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: 'Apagar todos os dados' }).click();
  const dlg = page.getByRole('dialog', { name: 'Apagar todos os dados?' }); // QA-03 corrigido
  await expect(dlg).toContainText('5 crises e os ajustes serão removidos deste aparelho.');
  const confirm = dlg.getByRole('button', { name: 'Apagar tudo' });
  await expect(confirm).toBeDisabled();
  await dlg.getByLabel('Digite apagar para confirmar').fill('apaga');
  await expect(confirm).toBeDisabled();
  await dlg.getByLabel('Digite apagar para confirmar').fill('  APAGAR ');
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(page.getByRole('status').getByText('Todos os dados foram apagados deste aparelho')).toBeVisible();
  expect(await settingsCount(page)).toBe(0);
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.+/);
  await page.reload();
  expect(await settingsCount(page)).toBe(0);
  await expect(page.getByRole('group', { name: 'Tema' }).getByRole('button', { name: 'Automático' })).toHaveAttribute('aria-pressed', 'true');
});

test('QA-03: diálogo "Apagar todos os dados?" deve ter esse nome acessível (não o de "Substituir")', async ({ page }) => {
  await openApp(page, '#/ajustes');
  await seed(page, synth(2, 114));
  await page.getByRole('button', { name: 'Apagar todos os dados' }).click();
  await expect(page.getByRole('dialog', { name: 'Apagar todos os dados?' })).toBeVisible();
  const ids = await page.locator('dialog h2[id]').evaluateAll((els) => els.map((e) => e.id));
  expect(new Set(ids).size, 'ids de título únicos').toBe(ids.length);
});
