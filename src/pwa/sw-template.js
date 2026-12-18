/* Service worker do Headache Tracker.
 * Gerado no build a partir de src/pwa/sw-template.js (não edite dist/sw.js).
 *
 * - Precache de todos os arquivos do app na instalação → funciona offline.
 * - Navegação servida do cache (app shell); assets cache-first.
 * - Só intercepta GET da mesma origem; nunca armazena ou envia dados do usuário.
 * - Nova versão espera até o usuário tocar em "Atualizar" (mensagem SKIP_WAITING).
 */
const VERSION = __SW_VERSION__;
const CACHE = `headache-tracker-${VERSION}`;
const CACHE_PREFIX = 'headache-tracker-';
const FILES = __PRECACHE_FILES__;

const scopeUrl = (path) => new URL(path, self.registration.scope).href;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // `cache: 'reload'` ignora o cache HTTP para não precachear arquivos antigos.
      await cache.addAll(FILES.map((f) => new Request(scopeUrl(f), { cache: 'reload' })));
      // Primeira instalação: ativa já (não há versão anterior para preservar).
      if (!self.registration.active) await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE).map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
  if (event.data && event.data.type === 'GET_VERSION' && event.ports && event.ports[0]) {
    event.ports[0].postMessage({ version: VERSION });
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (!url.href.startsWith(self.registration.scope)) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        const opts = { ignoreVary: true, ignoreSearch: true };
        const cached = (await cache.match(scopeUrl('./index.html'), opts)) || (await cache.match(scopeUrl('./'), opts));
        if (cached) return cached;
        return fetch(req);
      })(),
    );
    return;
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      // ignoreVary: servidores como o GitHub Pages podem enviar "Vary", o que faria o cache falhar offline.
      const cached = await cache.match(req, { ignoreSearch: true, ignoreVary: true });
      if (cached) return cached;
      return fetch(req);
    })(),
  );
});
