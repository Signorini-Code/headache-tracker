/**
 * QA E2E — cadastro, edição, exclusão, datas incorretas, dados ausentes, entradas maliciosas e
 * crises "em andamento". Relógio fixo em 17/12/2026 12:00 (São Paulo) salvo indicação.
 */
import { expect, test, type Page } from '@playwright/test';
import { makeBackup } from '../fixtures/synthetic.mjs';
import { assertClean, chooseBackup, FIXED_INSTANT, goTab, guard, type Guards, openApp, seed } from './e2e-helpers';
import { qaEp } from './qa-helpers';

let g: Guards;
const dialogs: string[] = [];
test.beforeEach(async ({ page }) => {
  dialogs.length = 0;
  page.on('dialog', (d) => {
    dialogs.push(d.message());
    void d.dismiss();
  });
  g = await guard(page, { fixedTime: FIXED_INSTANT });
});
test.afterEach(() => {
  assertClean(g);
  expect(dialogs, 'nenhum alert/confirm disparado por conteúdo do usuário').toEqual([]);
});

const save = (page: Page) => page.getByRole('button', { name: 'Salvar crise' }).click();
const fieldError = (page: Page) => page.locator('.field-error');
const startChips = (page: Page) => page.getByRole('group', { name: 'Quando a dor começou' });

async function setDateRaw(page: Page, sel: string, value: string) {
  await page.locator(sel).evaluate((el: HTMLInputElement, v) => {
    el.removeAttribute('max');
    el.value = v; // o navegador descarta datas impossíveis (vira "")
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
}

test('registro mínimo: só a intensidade; dados ausentes aparecem como "não informado"', async ({ page }) => {
  await openApp(page);
  await goTab(page, 'Registrar crise');
  await page.locator('.scale-seg[data-i="0"]').click();
  await expect(page.locator('.scale-word')).toHaveText('Sem dor');
  await save(page);
  await expect(page.getByRole('status').getByText('Crise registrada. Marque quando a dor passar.')).toBeVisible();
  await expect(page.locator('h1.title')).toHaveText('Crise em andamento');
  // UX-23: linha principal "Agora mesmo" e secundária "Desde HH:mm" (antes repetia "Começou").
  await expect(page.locator('.ongoing-elapsed')).toHaveText('Agora mesmo');
  await expect(page.locator('.ongoing .muted.small')).toHaveText('Desde 12:00');
  await goTab(page, 'Histórico');
  await page.locator('.ep-row').first().click();
  await expect(page.getByText(/Nenhum detalhe adicional/)).toBeVisible();
  // UX-23: "menos de 1 min" no lugar de "0min".
  await expect(page.locator('.detail-sub')).toHaveText('Sem dor, em andamento há menos de 1 min');
  await goTab(page, 'Análises');
  await page.getByRole('radio', { name: 'Tudo' }).click();
  await expect(page.getByText('Aparece com 2 ou mais crises com término')).toBeVisible();
  await expect(page.getByText('Ainda sem padrão claro')).toHaveCount(2);
  await expect(page.getByText(/Ainda não há dados suficientes/)).toBeVisible();
});

test('atalhos de horário (Há 30 min / 1 h / 2 h) e "Outro horário" pré-preenchido', async ({ page }) => {
  await openApp(page, '#/registrar');
  await startChips(page).getByRole('button', { name: 'Há 30 min' }).click();
  await expect(page.locator('.resolved')).toHaveText('Hoje, 11:30');
  await startChips(page).getByRole('button', { name: 'Há 2 horas' }).click();
  await expect(page.locator('.resolved')).toHaveText('Hoje, 10:00');
  await startChips(page).getByRole('button', { name: 'Outro horário' }).click();
  await expect(page.locator('#start-date')).toHaveValue('2026-12-17');
  await expect(page.locator('#start-time')).toHaveValue('10:00');
  await page.locator('.scale-seg[data-i="4"]').click();
  await save(page);
  await page.locator('.ongoing').getByRole('button', { name: 'Editar' }).click();
  await expect(page.locator('#start-time')).toHaveValue('10:00');
});

test('atalho "Há 30 min" logo após a meia-noite vai para ontem', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-17T03:10:00.000Z')); // 00:10 local
  await openApp(page, '#/registrar');
  await startChips(page).getByRole('button', { name: 'Há 30 min' }).click();
  await expect(page.locator('.resolved')).toHaveText('Ontem, 23:40');
  await page.locator('.scale-seg[data-i="6"]').click();
  await save(page);
  await expect(page.locator('.ongoing .muted.small')).toHaveText('Desde ontem, 23:40'); // UX-23 (antes "Começou ontem às 23:40")
});

test('datas incorretas no formulário são bloqueadas com mensagens claras', async ({ page }) => {
  await openApp(page, '#/registrar');
  // sem intensidade
  await save(page);
  await expect(fieldError(page)).toHaveText(['Escolha a intensidade de 0 a 10.']);
  await page.locator('.scale-seg[data-i="5"]').click();
  await startChips(page).getByRole('button', { name: 'Outro horário' }).click();

  // 31/02 (o campo de data descarta e o app pede a data)
  await setDateRaw(page, '#start-date', '2026-02-31');
  await expect(page.locator('#start-date')).toHaveValue('');
  await save(page);
  await expect(fieldError(page)).toHaveText(['Informe a data e a hora em que a dor começou.']);

  // hora apagada
  await page.locator('#start-date').fill('2026-12-10');
  await page.locator('#start-time').fill('');
  await save(page);
  await expect(fieldError(page)).toHaveText(['Informe a data e a hora em que a dor começou.']);

  // início no futuro
  await setDateRaw(page, '#start-date', '2026-12-18');
  await page.locator('#start-time').fill('08:00');
  await save(page);
  await expect(fieldError(page)).toHaveText(['O início não pode estar no futuro.']);

  // término antes do início
  await page.locator('#start-date').fill('2026-12-10');
  await page.locator('#start-time').fill('10:00');
  await page.getByRole('button', { name: 'Já passou' }).click();
  await page.getByRole('group', { name: 'Quando a dor passou' }).getByRole('button', { name: 'Outro horário' }).click();
  await page.locator('#end-date').fill('2026-12-10');
  await page.locator('#end-time').fill('09:59');
  await save(page);
  await expect(fieldError(page)).toHaveText(['O término precisa ser depois do início.']);

  // término no futuro
  await page.locator('#end-date').fill('2026-12-17');
  await page.locator('#end-time').fill('12:30');
  await save(page);
  await expect(fieldError(page)).toHaveText(['O término não pode estar no futuro.']);

  // mais de 14 dias
  await page.locator('#start-date').fill('2026-11-01');
  await page.locator('#end-date').fill('2026-11-20');
  await page.locator('#end-time').fill('10:00');
  await save(page);
  await expect(fieldError(page)).toHaveText(['A crise não pode durar mais de 14 dias. Confira as datas.']);

  // nada foi salvo
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await page.getByRole('button', { name: 'Descartar' }).click();
  await expect(page.locator('h1.title')).toHaveText('Nenhuma crise registrada');
});

test('crise cruzando a meia-noite e a virada de ano', async ({ page }) => {
  await openApp(page, '#/registrar');
  await page.locator('.scale-seg[data-i="6"]').click();
  await startChips(page).getByRole('button', { name: 'Outro horário' }).click();
  await page.locator('#start-date').fill('2025-12-31');
  await page.locator('#start-time').fill('23:30');
  await page.getByRole('button', { name: 'Já passou' }).click();
  await page.getByRole('group', { name: 'Quando a dor passou' }).getByRole('button', { name: 'Outro horário' }).click();
  await page.locator('#end-date').fill('2026-01-01');
  await page.locator('#end-time').fill('01:15');
  await save(page);
  await expect(page.getByRole('status').getByText('Crise registrada')).toBeVisible();
  await goTab(page, 'Histórico');
  await expect(page.locator('.month-title')).toHaveText(['dezembro de 2025']);
  await expect(page.locator('.ep-row')).toContainText('qua, 31 dez 2025 23:30–01:15 (+1 dia)');
  await page.locator('.ep-row').click();
  await expect(page.locator('h1.title')).toHaveText('quarta-feira, 31 de dezembro de 2025');
  await expect(page.getByText('23:30 até 01:15 de quinta-feira, 1 de janeiro')).toBeVisible();
  await expect(page.locator('.detail-sub')).toHaveText('Moderada, durou 1h 45min');
});

test('edição completa e exclusão (cancelar, Esc, toque fora, confirmar) e link antigo', async ({ page }) => {
  await openApp(page, '#/ajustes');
  await seed(page, [qaEp({ id: 'edit-me', startAt: '2026-12-15T08:00', endAt: '2026-12-15T09:30', intensity: 3 })]);
  await openApp(page, '#/crise/edit-me');
  await expect(page.locator('.detail-sub')).toHaveText('Leve, durou 1h 30min');
  await page.getByRole('button', { name: 'Editar' }).click();
  await page.locator('.scale-seg[data-i="8"]').click();
  await page.getByRole('button', { name: 'Nuca' }).click();
  await page.getByRole('button', { name: /Observações/ }).click();
  await page.locator('#notes').fill('  editado com acentuação — ok  ');
  await page.locator('#end-time').fill('10:00');
  await page.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(page.getByRole('status').getByText('Alterações salvas')).toBeVisible();
  await expect(page.locator('.detail-sub')).toHaveText('Forte, durou 2h');
  await expect(page.getByText('Nuca')).toBeVisible();
  await expect(page.locator('.kv', { hasText: 'Anotação' }).locator('dd')).toHaveText('editado com acentuação — ok');
  await expect(page.getByText(/Última alteração hoje, 12:00/)).toBeVisible();

  const del = page.getByRole('button', { name: 'Excluir crise' });
  const dialog = page.getByRole('dialog', { name: 'Excluir esta crise?' });
  await del.click();
  await expect(dialog).toContainText('O registro de terça-feira, 15 de dezembro, às 08:00, será apagado');
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(dialog).toBeHidden();
  await del.click();
  await expect(dialog).toBeVisible(); // o diálogo abre no quadro seguinte (useEffect)
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await del.click();
  await expect(dialog).toBeVisible();
  await page.mouse.click(5, 5); // fora do conteúdo (backdrop)
  await expect(dialog).toBeHidden();
  await del.click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Excluir' }).click();
  await expect(page.getByRole('status').getByText('Crise excluída')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Ainda não há crises registradas.')).toBeVisible();
  await openApp(page, '#/crise/edit-me');
  await expect(page.locator('h1.title')).toHaveText('Esta crise não existe mais.');
  await openApp(page, '#/crise/edit-me/editar');
  await expect(page.locator('h1.title')).toHaveText('Esta crise não existe mais.');
});

test('várias crises em andamento (vindas de mesclagem) e encerramento de uma delas', async ({ page }) => {
  await openApp(page, '#/ajustes');
  await seed(page, [
    qaEp({ id: 'on-1', startAt: '2026-12-17T09:00', ongoing: true, intensity: 4 }),
    qaEp({ id: 'on-2', startAt: '2026-12-17T11:00', ongoing: true, intensity: 7 }),
  ]);
  await goTab(page, 'Início');
  await expect(page.locator('h1.title')).toHaveText('2 crises em andamento');
  await expect(page.getByRole('button', { name: 'A dor passou' })).toHaveCount(2);
  await page.getByRole('button', { name: 'A dor passou' }).first().click();
  await expect(page.getByRole('status').getByText('Término registrado. Duração: 1h')).toBeVisible();
  await expect(page.locator('h1.title')).toHaveText('Crise em andamento');
});

test('HTML/script em todos os campos de texto aparece como texto e não executa', async ({ page }) => {
  const evil = '<img src=x onerror="window.__xss=1;alert(1)">';
  const med = '"><svg onload=alert(2)>';
  const list = Array.from({ length: 5 }, (_, i) =>
    qaEp({
      id: `xss-${i}`,
      startAt: `2026-12-1${i}T10:00`,
      endAt: `2026-12-1${i}T11:00`,
      notes: `${evil} ${i}`,
      locations: ['other'],
      locationOther: '<b>negrito</b>',
      painTypes: ['other'],
      painTypeOther: '<script>alert(3)</script>',
      food: { ate: true, lastMealTime: null, description: '<iframe src="javascript:alert(4)">', categories: [] },
      medication: { taken: true, items: [{ name: med, time: '10:30' }] },
    }),
  );
  await openApp(page, '#/ajustes');
  await seed(page, list);
  await openApp(page, '#/crise/xss-0');
  await expect(page.getByText(`${evil} 0`)).toBeVisible();
  await expect(page.getByText('<b>negrito</b>')).toBeVisible();
  await expect(page.getByText('<script>alert(3)</script>')).toBeVisible();
  await expect(page.getByText('<iframe src="javascript:alert(4)">')).toBeVisible();
  await expect(page.getByText(`${med} às 10:30`)).toBeVisible();
  await goTab(page, 'Análises');
  await page.getByRole('radio', { name: 'Tudo' }).click();
  // UX-18: vocabulário "remédio"; o nome aparece com a grafia registrada, como texto.
  await expect(page.locator('.insights li', { hasText: 'remédio mais registrado' })).toHaveText(
    `O remédio mais registrado foi "${med}": 5 de 5 crises com nome do remédio.`,
  );
  await page.locator('.ep-row').count();
  await openApp(page, '#/crise/xss-1/editar');
  await page.getByRole('button', { name: /Remédios/ }).click();
  await expect(page.locator('#med-name-0')).toHaveValue(med);
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  expect(await page.locator('img[src="x"], iframe, svg[onload]').count()).toBe(0);
});

// ------------------------------------------------------------------ bugs corrigidos (regressão)

/*
 * QA-02 (decisão registrada no relatório de correções): o limite de 14 dias continua valendo, então
 * "A dor passou" numa crise antiga não grava "agora" como término. O botão leva à tela de
 * encerramento, onde a pessoa informa quando a dor passou (ou "Não sei"), sem mensagem técnica.
 * A expectativa original (toast "Término registrado") contrariava essa decisão e foi ajustada.
 */
test('QA-02: "A dor passou" em crise com mais de 14 dias leva à tela de encerramento e salva o término', async ({ page }) => {
  await openApp(page, '#/ajustes');
  await seed(page, [qaEp({ id: 'old-on', startAt: '2026-11-20T08:00', ongoing: true, intensity: 6 })]);
  await goTab(page, 'Início');
  await expect(page.locator('h1.title')).toHaveText('Crise em andamento');
  await expect(page.locator('.ongoing-elapsed')).toHaveText('Há 27 dias 4h');
  await expect(page.locator('.ongoing-note')).toContainText('mais de 14 dias');
  await page.getByRole('button', { name: 'A dor passou' }).click();
  await expect(page).toHaveURL(/#\/crise\/old-on\/encerrar$/);
  await expect(page.getByRole('status')).not.toContainText('Não foi possível salvar');
  await expect(page.getByRole('group', { name: 'A dor já passou?' }).getByRole('button', { name: 'Já passou' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('group', { name: 'Quando a dor passou' }).getByRole('button', { name: 'Não sei' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('group', { name: 'Quando a dor passou' }).getByRole('button', { name: 'Outro horário' }).click();
  await page.locator('#end-date').fill('2026-11-21');
  await page.locator('#end-time').fill('09:30');
  await expect(page.locator('#end-preview')).toHaveText('Duração: 1 dia 1h Confira se a data do término está certa.');
  await page.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(page.getByRole('status').getByText('Alterações salvas')).toBeVisible();
  // volta para onde a pessoa estava (Início), já sem crise em andamento
  await expect(page).toHaveURL(/#\/$/);
  await expect(page.getByRole('button', { name: 'A dor passou' })).toHaveCount(0);
  await openApp(page, '#/crise/old-on');
  await expect(page.locator('.detail-sub')).toHaveText('Moderada, durou 1 dia 1h');
});

test('QA-01: editar crise importada sem término não deve inventar término = agora', async ({ page }) => {
  await openApp(page, '#/ajustes');
  await seed(page, [qaEp({ id: 'no-end', startAt: '2026-12-14T08:00', endAt: null, ongoing: false, intensity: 5 })]);
  await openApp(page, '#/crise/no-end');
  await expect(page.locator('.detail-sub')).toHaveText('Moderada, término não informado');
  await page.getByRole('button', { name: 'Editar' }).click();
  await page.locator('.scale-seg[data-i="6"]').click(); // só muda a intensidade
  await page.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(page.getByRole('status').getByText('Alterações salvas')).toBeVisible();
  await expect(page.locator('.detail-sub')).toHaveText('Moderada, término não informado', { timeout: 3000 });
});

test('QA-01b: editar só a observação de crise antiga sem término não deve ser bloqueado', async ({ page }) => {
  await openApp(page, '#/ajustes');
  await seed(page, [qaEp({ id: 'no-end-old', startAt: '2026-10-01T08:00', endAt: null, ongoing: false })]);
  await openApp(page, '#/crise/no-end-old/editar');
  await page.getByRole('button', { name: /Observações/ }).click();
  await page.locator('#notes').fill('só uma anotação');
  await page.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(page.locator('.field-error')).toHaveCount(0, { timeout: 3000 });
  await expect(page.getByRole('status').getByText('Alterações salvas')).toBeVisible({ timeout: 3000 });
});

test('QA-04: crise com início no futuro vinda de importação é recusada com mensagem clara', async ({ page }) => {
  await openApp(page, '#/ajustes');
  await chooseBackup(page, makeBackup([qaEp({ id: 'future', startAt: '2027-03-01T10:00', endAt: '2027-03-01T11:00' })]));
  const err = page.locator('.import-error');
  await expect(err).toBeVisible();
  await expect(err).toContainText('Registro 1: o campo "startAt" está no futuro (2027-03-01T10:00). Confira a data e o relógio do aparelho.');
  await expect(page.getByRole('button', { name: 'Juntar', exact: true })).toHaveCount(0);
  await goTab(page, 'Início');
  await expect(page.locator('h1.title')).not.toHaveText('Teve crise hoje');
});

test.describe('fuso com horário de verão (America/New_York)', () => {
  test.use({ timezoneId: 'America/New_York' });

  test('QA-09: "Há 1 hora" às 03:10 do dia em que começa o horário de verão mostra 01:10', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-03-08T07:10:00.000Z')); // 03:10 EDT
    await openApp(page, '#/registrar');
    await startChips(page).getByRole('button', { name: 'Há 1 hora' }).click();
    await expect(page.locator('.resolved')).toHaveText('Hoje, 01:10', { timeout: 3000 });
  });
});
