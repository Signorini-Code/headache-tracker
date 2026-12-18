/**
 * Utilidades dos testes E2E do QA. Dados sintéticos apenas.
 */
import { expect, type Page } from '@playwright/test';
import type { Episode } from '../../src/domain/types';
import { makeBackup } from '../fixtures/synthetic.mjs';

/** 17/12/2026 12:00 em São Paulo (UTC−3). */
export const FIXED_INSTANT = new Date('2026-12-17T15:00:00.000Z');
/** O mesmo "agora" como hora local do Node, usado pelo oráculo (só a data/hora de parede importa). */
export const NOW_LOCAL = new Date(2026, 11, 17, 12, 0);

export interface Guards {
  consoleErrors: string[];
  external: string[];
  failed: string[];
}

/** Registra erros de console, requisições externas e falhas de rede; remove navigator.share. */
export async function guard(page: Page, opts: { fixedTime?: Date | null } = {}): Promise<Guards> {
  const g: Guards = { consoleErrors: [], external: [], failed: [] };
  const origin = 'http://localhost:4173';
  page.on('console', (m) => m.type() === 'error' && g.consoleErrors.push(m.text()));
  page.on('pageerror', (e) => g.consoleErrors.push(String(e)));
  // SEC-12: no contexto, para incluir as requisições do service worker. Páginas internas do
  // navegador (edge://downloads-hub, aberta ao baixar um arquivo) não são do app e não contam.
  page.context().on('request', (r) => {
    const u = new URL(r.url());
    if (!['data:', 'blob:'].includes(u.protocol) && !/^(edge|chrome|devtools|chrome-extension):/.test(r.url()) && u.origin !== origin) g.external.push(`${r.serviceWorker() ? '[service worker] ' : ''}${r.url()}`);
  });
  // falhas de rede vistas pelas páginas do app (o teste offline exige zero)
  page.on('requestfailed', (r) => g.failed.push(`${r.url()} ${r.failure()?.errorText ?? ''}`));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
  });
  if (opts.fixedTime) await page.clock.setFixedTime(opts.fixedTime);
  return g;
}

export function assertClean(g: Guards, opts: { allowConsoleErrors?: RegExp } = {}): void {
  expect(g.external, 'nenhuma requisição para fora da origem').toEqual([]);
  const errs = opts.allowConsoleErrors ? g.consoleErrors.filter((e) => !opts.allowConsoleErrors!.test(e)) : g.consoleErrors;
  expect(errs, 'sem erros no console').toEqual([]);
}

export async function openApp(page: Page, hash = ''): Promise<void> {
  await page.goto(`./${hash}`);
  await expect(page.locator('main')).toBeVisible();
}

export function backupBuffer(content: unknown): Buffer {
  return Buffer.from(typeof content === 'string' ? content : JSON.stringify(content), 'utf8');
}

/** Abre Ajustes e escolhe o arquivo (string/objeto/Buffer) no campo de importação. */
export async function chooseBackup(page: Page, content: unknown, name = 'backup.json'): Promise<void> {
  if (!page.url().includes('#/ajustes')) await openApp(page, '#/ajustes');
  const buffer = Buffer.isBuffer(content) ? content : backupBuffer(content);
  await page.locator('input[type="file"]').setInputFiles({ name, mimeType: 'application/json', buffer });
}

/** Importa episódios com "Juntar" e espera a confirmação. */
export async function seed(page: Page, episodes: Episode[]): Promise<void> {
  await chooseBackup(page, makeBackup(episodes));
  await page.getByRole('button', { name: 'Juntar', exact: true }).click();
  await expect(page.getByRole('status').getByText(/Backup importado/)).toBeVisible({ timeout: 20_000 });
}

export async function settingsCount(page: Page): Promise<number> {
  if (!page.url().includes('#/ajustes')) await openApp(page, '#/ajustes');
  const t = await page.locator('.kv', { hasText: 'Crises registradas' }).locator('dd').textContent();
  return Number(t);
}

/** "Registrar crise" é o nome acessível (aria-label) da aba cujo rótulo visível é "Registrar" (UX-06). */
export async function goTab(page: Page, name: 'Início' | 'Histórico' | 'Registrar crise' | 'Análises' | 'Ajustes'): Promise<void> {
  await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', { name }).click();
}

/** Formatação de duração conforme a especificação de UI ("45min", "1h 05min", "2 dias 3h"). */
export function fmtDuration(min: number): string {
  if (min < 60) return `${min}min`;
  const d = Math.floor(min / 1440);
  const h = Math.floor((min % 1440) / 60);
  const m = min % 60;
  if (d > 0) return `${d === 1 ? '1 dia' : `${d} dias`}${h > 0 ? ` ${h}h` : ''}`;
  return m > 0 ? `${h}h ${String(m).padStart(2, '0')}min` : `${h}h`;
}

export const fmt1 = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
export const crisesTxt = (n: number) => (n === 1 ? '1 crise' : `${n} crises`);

export const WEEKDAYS_PT = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
export const DAY_PARTS_PT: Record<string, string> = {
  dawn: 'de madrugada (0h–6h)',
  morning: 'de manhã (6h–12h)',
  afternoon: 'à tarde (12h–18h)',
  night: 'à noite (18h–24h)',
};

/** Hora local de parede "YYYY-MM-DDTHH:mm" deslocada em minutos a partir de NOW_LOCAL. */
export function wallFromNow(minutes: number): string {
  const d = new Date(NOW_LOCAL.getTime() + minutes * 60_000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
