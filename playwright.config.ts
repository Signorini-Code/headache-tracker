import { defineConfig, devices } from '@playwright/test';

/**
 * E2E com o navegador já instalado no sistema (Edge por padrão; defina PW_CHANNEL=chrome
 * para usar o Chrome). Para testar no motor do Safari: `npx playwright install webkit` e
 * rode com PW_WEBKIT=1.
 */
const iphone = devices['iPhone 13'];
const useWebkit = process.env.PW_WEBKIT === '1';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  timeout: 30_000,
  use: {
    baseURL: 'http://localhost:4174/',
    viewport: iphone.viewport,
    deviceScaleFactor: iphone.deviceScaleFactor,
    isMobile: !useWebkit,
    hasTouch: true,
    userAgent: iphone.userAgent,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    colorScheme: 'dark',
    serviceWorkers: 'allow',
    trace: 'off',
  },
  projects: [
    useWebkit
      ? { name: 'webkit-iphone', use: { browserName: 'webkit' } }
      : { name: 'edge-iphone', use: { browserName: 'chromium', channel: process.env.PW_CHANNEL ?? 'msedge' } },
  ],
  webServer: {
    command: 'npx vite build && npx vite preview --port 4174 --strictPort',
    url: 'http://localhost:4174/',
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
