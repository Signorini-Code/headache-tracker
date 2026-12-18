/**
 * Roteador por hash (#/historico). Funciona em qualquer subcaminho do GitHub Pages sem
 * configuração de servidor.
 */
import { useEffect, useState } from 'preact/hooks';

export type Route =
  | { name: 'home' }
  | { name: 'history' }
  | { name: 'new' }
  | { name: 'detail'; id: string }
  | { name: 'edit'; id: string; finish?: boolean }
  | { name: 'analysis' }
  | { name: 'settings' }
  | { name: 'notFound' };

export const PATHS = {
  home: '/',
  history: '/historico',
  new: '/registrar',
  analysis: '/analises',
  settings: '/ajustes',
  detail: (id: string) => `/crise/${encodeURIComponent(id)}`,
  edit: (id: string) => `/crise/${encodeURIComponent(id)}/editar`,
  /** Edição já com "A dor já passou" marcado (crise em andamento há mais de 14 dias). */
  finish: (id: string) => `/crise/${encodeURIComponent(id)}/encerrar`,
} as const;

export function parseHash(hash: string): Route {
  const path = hash.replace(/^#/, '') || '/';
  if (path === '/' || path === '') return { name: 'home' };
  if (path === PATHS.history) return { name: 'history' };
  if (path === PATHS.new) return { name: 'new' };
  if (path === PATHS.analysis) return { name: 'analysis' };
  if (path === PATHS.settings) return { name: 'settings' };
  const edit = /^\/crise\/([^/]+)\/editar$/.exec(path);
  if (edit) return { name: 'edit', id: safeDecode(edit[1]!) };
  const finish = /^\/crise\/([^/]+)\/encerrar$/.exec(path);
  if (finish) return { name: 'edit', id: safeDecode(finish[1]!), finish: true };
  const detail = /^\/crise\/([^/]+)$/.exec(path);
  if (detail) return { name: 'detail', id: safeDecode(detail[1]!) };
  return { name: 'notFound' };
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** Quantas navegações internas aconteceram (para saber se "voltar" fica dentro do app). */
let depth = 0;

export function navigate(path: string, opts: { replace?: boolean } = {}): void {
  const hash = `#${path}`;
  if (opts.replace) {
    history.replaceState(null, '', hash);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else if (location.hash !== hash) {
    depth++;
    location.hash = path;
  }
}

/** Abas são raízes: a partir delas, "voltar" não retorna para outra aba. */
export function navigateRoot(path: string): void {
  navigate(path);
  depth = 0;
}

/** Volta para a tela anterior do app, ou vai para `fallback` se não houver. */
export function goBack(fallback: string = PATHS.home): void {
  if (depth > 0) {
    depth--;
    history.back();
  } else {
    navigate(fallback, { replace: true });
  }
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(location.hash));
  useEffect(() => {
    const onChange = () => {
      setRoute(parseHash(location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
