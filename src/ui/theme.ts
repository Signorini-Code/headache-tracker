import type { Theme } from '../domain/types';

const KEY = 'ht-theme';
const COLORS = { dark: '#14261F', light: '#E6EDE8' } as const;

/** Aplica o tema e espelha a escolha no localStorage para evitar "piscar" na abertura. */
export function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  if (theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = theme;

  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    const media = meta.getAttribute('data-media') ?? meta.getAttribute('media');
    if (!meta.hasAttribute('data-media') && media) meta.setAttribute('data-media', media);
    if (theme === 'system') {
      meta.setAttribute('media', meta.getAttribute('data-media') ?? '');
      meta.content = (meta.getAttribute('data-media') ?? '').includes('light') ? COLORS.light : COLORS.dark;
    } else {
      meta.removeAttribute('media');
      meta.content = COLORS[theme];
    }
  }
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    /* ignora */
  }
}

export function cachedTheme(): Theme {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}
