import { useEffect, useRef, useState } from 'preact/hooks';
import { registerServiceWorker } from './pwa/register';
import { useStore } from './state/store';
import { Icon } from './ui/components/Icon';
import { TabBar } from './ui/components/TabBar';
import { navigateRoot, PATHS, useRoute } from './ui/router';
import { Analysis } from './ui/screens/Analysis';
import { EpisodeDetail } from './ui/screens/EpisodeDetail';
import { EpisodeForm } from './ui/screens/EpisodeForm';
import { History } from './ui/screens/History';
import { Home } from './ui/screens/Home';
import { Settings } from './ui/screens/Settings';

const TITLES: Record<string, string> = {
  home: 'Início',
  history: 'Histórico',
  new: 'Nova crise',
  edit: 'Editar crise',
  detail: 'Crise',
  analysis: 'Análises',
  settings: 'Ajustes',
};

function NotFound({ text }: { text: string }) {
  return (
    <div class="screen">
      <h1 class="title">{text}</h1>
      <p class="section">
        <button type="button" class="btn btn-quiet" onClick={() => navigateRoot(PATHS.history)}>
          Ir para o histórico
        </button>
      </p>
    </div>
  );
}

function UpdateBanner({ apply, onDismiss }: { apply: () => void; onDismiss: () => void }) {
  return (
    <div class="update-banner" role="status">
      <span>Nova versão disponível.</span>
      <button type="button" class="btn btn-lamp btn-small" onClick={apply}>
        Atualizar
      </button>
      <button type="button" class="icon-btn" aria-label="Agora não" onClick={onDismiss}>
        <Icon name="close" size={20} />
      </button>
    </div>
  );
}

export function App() {
  const route = useRoute();
  const { episodes } = useStore();
  const [update, setUpdate] = useState<(() => void) | null>(null);

  useEffect(() => {
    registerServiceWorker((apply) => setUpdate(() => apply));
  }, []);

  // UX-25: ao trocar de tela, o título da aba muda e o foco vai para o título da nova tela,
  // para que leitores de tela anunciem a troca. Na primeira abertura o foco fica onde está.
  const routeKey = JSON.stringify(route);
  const firstRender = useRef(true);
  useEffect(() => {
    document.title = `${TITLES[route.name] ?? 'Headache Tracker'} · Headache Tracker`;
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const h1 = document.querySelector<HTMLElement>('#main h1');
    if (h1) {
      if (!h1.hasAttribute('tabindex')) h1.setAttribute('tabindex', '-1');
      h1.focus({ preventScroll: true });
    }
  }, [routeKey]);

  const find = (id: string) => episodes.find((e) => e.id === id) ?? null;
  const isForm = route.name === 'new' || route.name === 'edit';

  let screen;
  switch (route.name) {
    case 'home':
      screen = <Home />;
      break;
    case 'history':
      screen = <History />;
      break;
    case 'new':
      screen = <EpisodeForm key="new" existing={null} />;
      break;
    case 'edit': {
      const e = find(route.id);
      screen = e ? (
        <EpisodeForm key={`edit-${e.id}${route.finish ? '-fim' : ''}`} existing={e} finishing={route.finish === true} />
      ) : (
        <NotFound text="Esta crise não existe mais." />
      );
      break;
    }
    case 'detail': {
      const e = find(route.id);
      screen = e ? <EpisodeDetail episode={e} /> : <NotFound text="Esta crise não existe mais." />;
      break;
    }
    case 'analysis':
      screen = <Analysis />;
      break;
    case 'settings':
      screen = <Settings />;
      break;
    default:
      screen = <NotFound text="Página não encontrada." />;
  }

  return (
    <div class={`app${isForm ? ' app-form' : ''}`}>
      <main
        id="main"
        key={route.name === 'detail' || route.name === 'edit' ? `${route.name}-${route.id}${route.name === 'edit' && route.finish ? '-fim' : ''}` : route.name}
      >
        {screen}
      </main>
      {isForm ? null : <TabBar route={route} />}
      {update ? (
        <UpdateBanner
          apply={() => {
            update();
            setUpdate(null);
          }}
          onDismiss={() => setUpdate(null)}
        />
      ) : null}
    </div>
  );
}
