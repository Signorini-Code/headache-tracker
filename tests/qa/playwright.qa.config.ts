import { defineConfig } from '@playwright/test';

/**
 * Configuração do QA (Agente 3): usa o servidor de produção JÁ EM EXECUÇÃO em
 * http://localhost:4173/ (sem webServer) e o Edge instalado no Windows.
 *
 *   npx playwright test -c tests/qa/playwright.qa.config.ts
 *
 * `testDir` é relativo a ESTE arquivo (tests/qa). Cada teste roda em um contexto novo
 * (IndexedDB, service worker e localStorage próprios).
 */
export default defineConfig({
  testDir: '.',
  testMatch: '**/*.spec.ts',
  outputDir: '../../test-results/qa',
  fullyParallel: true,
  workers: 2,
  retries: 0,
  reporter: [['list']],
  timeout: 60_000,
  expect: { timeout: 7_000 },
  use: {
    baseURL: 'http://localhost:4173/',
    browserName: 'chromium',
    channel: process.env.PW_CHANNEL ?? 'msedge',
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    colorScheme: 'dark',
    serviceWorkers: 'allow',
    acceptDownloads: true,
    trace: 'off',
  },
});
