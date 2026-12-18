/**
 * Registro do service worker e fluxo de atualização.
 * A nova versão é baixada em segundo plano e fica esperando; o app avisa o usuário, que
 * decide quando atualizar (nada é recarregado no meio de um registro).
 */
const CHECK_INTERVAL_MS = 30 * 60 * 1000;

/** Endereço do service worker (relativo ao app). */
export const SW_URL = './sw.js';
/** Nome da única política de Trusted Types do app (listada em `trusted-types` na CSP). */
export const SW_POLICY = 'ht-sw';

interface ScriptUrlPolicy {
  createScriptURL(input: string): unknown;
}
interface TrustedTypesFactory {
  createPolicy(name: string, rules: { createScriptURL(input: string): string }): ScriptUrlPolicy;
}

let swPolicy: ScriptUrlPolicy | null = null;

/**
 * SEC-08: a CSP exige Trusted Types para URLs de script (`require-trusted-types-for 'script'`), e
 * `serviceWorker.register` é um desses pontos. Sem uma política o navegador bloqueia o registro
 * e o app perde o modo offline. A política `ht-sw` aceita exatamente SW_URL e recusa qualquer
 * outro endereço. Navegadores sem Trusted Types recebem o texto como antes.
 */
export function swScriptUrl(win: { trustedTypes?: TrustedTypesFactory } = window as never): string {
  const tt = win.trustedTypes;
  if (!tt) return SW_URL;
  swPolicy ??= tt.createPolicy(SW_POLICY, {
    createScriptURL: (input) => {
      if (input !== SW_URL) throw new TypeError(`Endereço de script não permitido: ${input}`);
      return input;
    },
  });
  // O tipo do DOM aceita string | URL; em tempo de execução o objeto TrustedScriptURL é aceito.
  return swPolicy.createScriptURL(SW_URL) as string;
}

export function registerServiceWorker(onUpdateReady: (apply: () => void) => void): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;

  const sw = navigator.serviceWorker;
  let reloading = false;
  let lastCheck = Date.now();

  sw.addEventListener('controllerchange', () => {
    if (reloading) return;
    reloading = true;
    window.location.reload();
  });

  const start = async () => {
    let reg: ServiceWorkerRegistration;
    try {
      reg = await sw.register(swScriptUrl(), { scope: './', updateViaCache: 'none' });
    } catch {
      return; // sem SW o app continua funcionando online
    }

    // Só existe "atualização" se já havia um service worker controlando a página.
    const hadController = Boolean(sw.controller);
    if (!hadController) reloading = true; // primeira instalação: não recarregar

    const notify = (worker: ServiceWorker) =>
      onUpdateReady(() => {
        reloading = false;
        worker.postMessage({ type: 'SKIP_WAITING' });
      });

    if (reg.waiting && hadController) notify(reg.waiting);

    reg.addEventListener('updatefound', () => {
      const installing = reg.installing;
      if (!installing) return;
      installing.addEventListener('statechange', () => {
        if (installing.state === 'installed' && sw.controller) notify(installing);
      });
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastCheck < CHECK_INTERVAL_MS) return;
      lastCheck = Date.now();
      void reg.update().catch(() => undefined);
    });
  };

  // O app monta depois de abrir o IndexedDB, normalmente após o evento `load`: registra já.
  if (document.readyState === 'complete') void start();
  else window.addEventListener('load', () => void start(), { once: true });
}
