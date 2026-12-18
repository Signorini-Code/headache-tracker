import { Icon, type IconName } from './Icon';
import { navigateRoot, PATHS, type Route } from '../router';

interface Tab {
  path: string;
  label: string;
  icon: IconName;
  match: Route['name'][];
}

const TABS: Tab[] = [
  { path: PATHS.home, label: 'Início', icon: 'home', match: ['home'] },
  { path: PATHS.history, label: 'Histórico', icon: 'history', match: ['history', 'detail', 'edit'] },
  { path: PATHS.new, label: 'Registrar', icon: 'plus', match: ['new'] },
  { path: PATHS.analysis, label: 'Análises', icon: 'chart', match: ['analysis'] },
  { path: PATHS.settings, label: 'Ajustes', icon: 'settings', match: ['settings'] },
];

export function TabBar({ route }: { route: Route }) {
  return (
    <nav class="tabbar" aria-label="Navegação principal">
      <div class="tabbar-inner">
        {TABS.map((t) => {
          const current = t.match.includes(route.name);
          const isRecord = t.path === PATHS.new;
          return (
            <a
              key={t.path}
              href={`#${t.path}`}
              class={isRecord ? 'tab tab-record' : 'tab'}
              aria-current={current ? 'page' : undefined}
              aria-label={isRecord ? 'Registrar crise' : undefined}
              onClick={(ev) => {
                ev.preventDefault();
                navigateRoot(t.path);
              }}
            >
              {isRecord ? (
                <span class="lamp-button">
                  <Icon name="plus" />
                </span>
              ) : (
                <Icon name={t.icon} />
              )}
              <span>{t.label}</span>
            </a>
          );
        })}
      </div>
    </nav>
  );
}
