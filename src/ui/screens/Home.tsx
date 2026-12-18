import { useEffect, useMemo, useState } from 'preact/hooks';
import {
  datePart,
  formatDuration,
  formatElapsed,
  formatLongDate,
  formatNumber,
  formatRelativeDay,
  timePart,
  toLocalDate,
} from '../../domain/datetime';
import { canEndNow, durationMinutes, elapsedMinutes } from '../../domain/episode';
import { inPeriod } from '../../domain/filters';
import { averageIntensity, daysSinceLast, recentDays } from '../../domain/stats';
import { useStore } from '../../state/store';
import { DayStrip } from '../components/charts';
import { Icon } from '../components/Icon';
import { InstallHint } from '../components/InstallHint';
import { IntensityBadge } from '../components/IntensityBadge';
import { useToast } from '../components/Toast';
import { saveErrorMessage } from '../errors';
import { navigate, PATHS } from '../router';

const BACKUP_REMINDER_DAYS = 30;
const BACKUP_REMINDER_MIN_EPISODES = 5;

function useNow(intervalMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), intervalMs);
    const onVis = () => document.visibilityState === 'visible' && setNow(new Date());
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [intervalMs]);
  return now;
}

export function Home() {
  const { episodes, settings, endEpisodeNow } = useStore();
  const toast = useToast();
  const now = useNow();
  const [ending, setEnding] = useState<string | null>(null);

  const ongoing = episodes.filter((e) => e.ongoing);
  const last30 = useMemo(() => episodes.filter((e) => inPeriod(e, { kind: 'last', days: 30 }, now)), [episodes, now]);
  const last7 = useMemo(() => last30.filter((e) => inPeriod(e, { kind: 'last', days: 7 }, now)).length, [last30, now]);
  const strip = useMemo(() => recentDays(episodes, 30, now), [episodes, now]);
  const since = daysSinceLast(episodes, now);
  const latest = episodes.find((e) => !e.ongoing) ?? null;
  const avg30 = averageIntensity(last30);

  let title: string;
  if (ongoing.length > 0) title = ongoing.length > 1 ? `${ongoing.length} crises em andamento` : 'Crise em andamento';
  else if (since === null) title = 'Nenhuma crise registrada';
  else if (since === 0) title = 'Teve crise hoje';
  else if (since === 1) title = 'Última crise foi ontem';
  else title = `${since} dias sem crise`;

  const backupDue =
    episodes.length >= BACKUP_REMINDER_MIN_EPISODES &&
    (!settings.lastBackupAt || now.getTime() - Date.parse(settings.lastBackupAt) > BACKUP_REMINDER_DAYS * 86400000);

  const endNow = async (id: string) => {
    const target = episodes.find((x) => x.id === id);
    // Passaria do limite de 14 dias: abre a edição já em "Já passou" para informar o término.
    if (target && !canEndNow(target, new Date())) {
      navigate(PATHS.finish(id));
      return;
    }
    setEnding(id);
    try {
      const e = await endEpisodeNow(id);
      toast(`Término registrado. Duração: ${formatElapsed(durationMinutes(e))}`);
    } catch (err) {
      toast(saveErrorMessage(err), 'error');
    } finally {
      setEnding(null);
    }
  };

  return (
    <div class="screen screen-home">
      <header class="home-head">
        <p class="kicker">{formatLongDate(toLocalDate(now), now)}</p>
        <h1 class="title">{title}</h1>
      </header>

      {ongoing.map((e) => (
        <section key={e.id} class="ongoing" data-i={e.intensity} aria-label="Crise em andamento">
          <div class="ongoing-top">
            <IntensityBadge value={e.intensity} size="lg" />
            <div>
              <p class="ongoing-elapsed num">{elapsedMinutes(e, now) < 1 ? 'Agora mesmo' : `Há ${formatDuration(elapsedMinutes(e, now))}`}</p>
              <p class="muted small">
                {datePart(e.startAt) === toLocalDate(now)
                  ? `Desde ${timePart(e.startAt)}`
                  : `Desde ${formatRelativeDay(e.startAt, now).toLowerCase()}, ${timePart(e.startAt)}`}
              </p>
            </div>
          </div>
          {!canEndNow(e, now) ? (
            <p class="ongoing-note small" role="note">
              Começou há mais de 14 dias. Toque em <strong>A dor passou</strong> para informar quando terminou.
            </p>
          ) : null}
          <div class="ongoing-actions">
            <button type="button" class="btn btn-lamp" disabled={ending === e.id} onClick={() => void endNow(e.id)}>
              {ending === e.id ? 'Salvando…' : 'A dor passou'}
            </button>
            <button type="button" class="btn btn-quiet" onClick={() => navigate(PATHS.edit(e.id))}>
              Editar
            </button>
          </div>
        </section>
      ))}

      {episodes.length === 0 ? (
        <section class="empty">
          <p class="empty-lead">Quando sentir dor de cabeça, toque em <strong>Registrar</strong>, no centro da barra abaixo.</p>
          <p class="muted">
            Basta escolher a intensidade e salvar. Os detalhes são opcionais e podem ser completados depois.
          </p>
          <p class="privacy-line">
            <Icon name="lock" size={20} />
            <span>Seus registros ficam só neste aparelho. Nada é enviado para a internet.</span>
          </p>
        </section>
      ) : (
        <>
          <section class="section" aria-labelledby="h-30">
            <h2 id="h-30" class="section-title">
              Últimos 30 dias
            </h2>
            <DayStrip days={strip} now={now} />
            <dl class="figures">
              <div class="figure">
                <dt>Crises em 7 dias</dt>
                <dd class="num">{last7}</dd>
              </div>
              <div class="figure">
                <dt>Crises em 30 dias</dt>
                <dd class="num">{last30.length}</dd>
              </div>
              <div class="figure">
                <dt>Intensidade média</dt>
                <dd class="num">{avg30 === null ? '—' : formatNumber(avg30)}</dd>
              </div>
            </dl>
          </section>

          {latest ? (
            <section class="section" aria-labelledby="h-last">
              <h2 id="h-last" class="section-title">
                Última crise
              </h2>
              <a class="ep-row ep-row-solo" href={`#${PATHS.detail(latest.id)}`} onClick={(ev) => { ev.preventDefault(); navigate(PATHS.detail(latest.id)); }}>
                <span class="ep-bar" data-i={latest.intensity} aria-hidden="true" />
                <span class="ep-main">
                  <span class="ep-date">{formatRelativeDay(latest.startAt, now)}, {timePart(latest.startAt)}</span>
                  <span class="ep-meta">
                    {latest.endAt ? `Durou ${formatDuration(durationMinutes(latest))}` : 'Término não informado'}
                  </span>
                </span>
                <IntensityBadge value={latest.intensity} />
                <Icon name="chevron" class="ep-chev" size={20} />
              </a>
            </section>
          ) : null}

          <p class="total-line muted small">
            {episodes.length === 1 ? '1 crise registrada no total.' : `${episodes.length} crises registradas no total.`}{' '}
            <a href={`#${PATHS.analysis}`}>Ver análises</a>
          </p>

          {backupDue ? (
            <a class="notice" href={`#${PATHS.settings}`}>
              <Icon name="export" size={22} />
              <span>
                {settings.lastBackupAt
                  ? `Seu último backup tem mais de ${BACKUP_REMINDER_DAYS} dias.`
                  : 'Você ainda não fez nenhum backup.'}{' '}
                Os dados existem só neste aparelho. <strong>Fazer backup</strong>
              </span>
            </a>
          ) : null}
        </>
      )}

      <InstallHint />
    </div>
  );
}
