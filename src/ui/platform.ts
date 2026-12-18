/** Detecção de plataforma para dicas de instalação e comportamento de arquivos. */

export function isIos(): boolean {
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || (globalThis.matchMedia?.('(display-mode: standalone)').matches ?? false);
}

const HINT_KEY = 'ht-install-hint-dismissed';

export function installHintDismissed(): boolean {
  try {
    return localStorage.getItem(HINT_KEY) === '1';
  } catch {
    return false;
  }
}

export function dismissInstallHint(): void {
  try {
    localStorage.setItem(HINT_KEY, '1');
  } catch {
    /* modo privado: ignora */
  }
}

/** A pessoa pediu menos animação no sistema? */
export function prefersReducedMotion(): boolean {
  return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/** Rolagem suave, exceto com "reduzir movimento" ativado. */
export function scrollBehavior(): ScrollBehavior {
  return prefersReducedMotion() ? 'auto' : 'smooth';
}

/**
 * Remove as preferências deste app guardadas no navegador (chaves `ht-*`: tema, dica de
 * instalação). Usado ao apagar todos os dados.
 */
export function clearLocalPreferences(storage: Storage | undefined = globalThis.localStorage): void {
  try {
    if (!storage) return;
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (k?.startsWith('ht-')) keys.push(k);
    }
    for (const k of keys) storage.removeItem(k);
  } catch {
    /* modo privado ou armazenamento bloqueado: nada a remover */
  }
}
