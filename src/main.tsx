import '@fontsource-variable/atkinson-hyperlegible-next/wght.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import './styles/screens.css';

import { render } from 'preact';
import { App } from './app';
import { StoreProvider } from './state/store';
import { Repository, StorageError } from './storage/repo';
import { ToastProvider } from './ui/components/Toast';
import { applyTheme, cachedTheme } from './ui/theme';

applyTheme(cachedTheme());

function StorageErrorScreen({ error }: { error: unknown }) {
  const message =
    error instanceof StorageError ? error.message : 'Não foi possível abrir o armazenamento local deste navegador.';
  return (
    <div class="app">
      <div class="screen">
        <h1 class="title">Não foi possível abrir seus dados</h1>
        <div class="prose section">
          <p>{message}</p>
          <p class="muted">
            O app guarda tudo no armazenamento do navegador. Ele pode estar bloqueado (por exemplo, em navegação privada
            ou por falta de espaço). Seus registros não foram apagados.
          </p>
          <p>
            <button type="button" class="btn btn-lamp" onClick={() => window.location.reload()}>
              Tentar de novo
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}

/**
 * SEC-04: o app não funciona dentro de um iframe de outra página (proteção contra clickjacking,
 * já que frame-ancestors não vale em <meta> e o GitHub Pages não envia cabeçalhos). Nesse caso
 * o banco nem é aberto.
 */
function isFramed(win: Window = window): boolean {
  try {
    return win.top !== win.self;
  } catch {
    return true;
  }
}

function FramedScreen() {
  return (
    <div class="app">
      <div class="screen">
        <h1 class="title">Abra o app numa aba própria</h1>
        <div class="prose section">
          <p>Por segurança, o Headache Tracker não funciona dentro de outra página. Seus dados não foram abertos aqui.</p>
          <p>
            <a class="btn btn-lamp" href={window.location.href} target="_blank" rel="noopener noreferrer">
              Abrir o app
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}

async function boot(): Promise<void> {
  const root = document.getElementById('app')!;
  if (isFramed()) {
    render(<FramedScreen />, root);
    return;
  }
  try {
    const repo = await Repository.open();
    const [loaded, settings] = await Promise.all([repo.loadEpisodes(), repo.getSettings()]);
    applyTheme(settings.theme);
    render(
      <StoreProvider repo={repo} initial={{ episodes: loaded.episodes, skipped: loaded.skipped, settings }}>
        <ToastProvider>
          <App />
        </ToastProvider>
      </StoreProvider>,
      root,
    );
  } catch (err) {
    render(<StorageErrorScreen error={err} />, root);
  }
}

void boot();
