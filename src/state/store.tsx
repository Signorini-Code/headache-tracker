/**
 * Estado global do app. A memória apenas ESPELHA o IndexedDB: toda ação grava primeiro no
 * banco e só depois atualiza o estado. Ao voltar para o app (visibilitychange), recarrega do
 * banco para refletir alterações feitas em outra aba/janela.
 */
import { createContext, type ComponentChildren } from 'preact';
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { canEndNow, END_TOO_LATE_MESSAGE, sortByStartDesc } from '../domain/episode';
import type { Episode, Settings } from '../domain/types';
import { DEFAULT_SETTINGS } from '../domain/types';
import { toLocalDateTime } from '../domain/datetime';
import { requestPersistence } from '../storage/persist';
import type { ImportPlan, Repository } from '../storage/repo';

/** "A dor passou" numa crise que começou há mais de 14 dias: é preciso editar o término. */
export class EndTooLateError extends Error {
  constructor() {
    super(END_TOO_LATE_MESSAGE);
    this.name = 'EndTooLateError';
  }
}

export interface AppData {
  episodes: Episode[];
  skipped: number;
  settings: Settings;
}

export interface Store extends AppData {
  saveEpisode(e: Episode): Promise<Episode>;
  deleteEpisode(id: string): Promise<void>;
  endEpisodeNow(id: string, now?: Date): Promise<Episode>;
  updateSettings(patch: Partial<Settings>): Promise<void>;
  applyImport(plan: ImportPlan): Promise<void>;
  clearAll(): Promise<void>;
  reload(): Promise<void>;
}

const StoreContext = createContext<Store | null>(null);

export function useStore(): Store {
  const s = useContext(StoreContext);
  if (!s) throw new Error('useStore fora do StoreProvider');
  return s;
}

interface ProviderProps {
  repo: Repository;
  initial: AppData;
  children: ComponentChildren;
}

export function StoreProvider({ repo, initial, children }: ProviderProps) {
  const [data, setData] = useState<AppData>({ ...initial, episodes: sortByStartDesc(initial.episodes) });
  const persistAsked = useRef(false);

  const reload = useCallback(async () => {
    const [{ episodes, skipped }, settings] = await Promise.all([repo.loadEpisodes(), repo.getSettings()]);
    setData({ episodes: sortByStartDesc(episodes), skipped, settings });
  }, [repo]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void reload().catch(() => undefined);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [reload]);

  const askPersistence = useCallback(() => {
    if (persistAsked.current) return;
    persistAsked.current = true;
    void requestPersistence();
  }, []);

  const saveEpisode = useCallback(
    async (e: Episode) => {
      const saved = await repo.saveEpisode(e);
      setData((d) => ({
        ...d,
        episodes: sortByStartDesc([...d.episodes.filter((x) => x.id !== saved.id), saved]),
      }));
      askPersistence();
      return saved;
    },
    [repo, askPersistence],
  );

  const deleteEpisode = useCallback(
    async (id: string) => {
      await repo.deleteEpisode(id);
      setData((d) => ({ ...d, episodes: d.episodes.filter((x) => x.id !== id) }));
    },
    [repo],
  );

  const endEpisodeNow = useCallback(
    async (id: string, now: Date = new Date()) => {
      const current = await repo.getEpisode(id);
      if (!current) throw new Error('Registro não encontrado.');
      // Término "agora" passaria do limite de 14 dias: a pessoa precisa informar quando terminou.
      if (!canEndNow(current, now)) throw new EndTooLateError();
      let endAt = toLocalDateTime(now);
      if (endAt < current.startAt) endAt = current.startAt;
      return saveEpisode({ ...current, ongoing: false, endAt });
    },
    [repo, saveEpisode],
  );

  const updateSettings = useCallback(
    async (patch: Partial<Settings>) => {
      const next = await repo.saveSettings({ ...data.settings, ...patch });
      setData((d) => ({ ...d, settings: next }));
    },
    [repo, data.settings],
  );

  const applyImport = useCallback(
    async (plan: ImportPlan) => {
      await repo.applyImport(plan);
      await reload();
      askPersistence();
    },
    [repo, reload, askPersistence],
  );

  const clearAll = useCallback(async () => {
    await repo.clearAll();
    setData({ episodes: [], skipped: 0, settings: { ...DEFAULT_SETTINGS } });
  }, [repo]);

  const store = useMemo<Store>(
    () => ({
      ...data,
      saveEpisode,
      deleteEpisode,
      endEpisodeNow,
      updateSettings,
      applyImport,
      clearAll,
      reload,
    }),
    [data, saveEpisode, deleteEpisode, endEpisodeNow, updateSettings, applyImport, clearAll, reload],
  );

  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}
