import { useMemo, useRef, useState } from 'preact/hooks';
import {
  datePart,
  formatDuration,
  formatMonthYear,
  formatShortDate,
  timePart,
  toLocalDate,
} from '../../domain/datetime';
import { durationMinutes } from '../../domain/episode';
import {
  applyFilter,
  DEFAULT_FILTER,
  isDefaultFilter,
  type HistoryFilter,
  type IntensityFilter,
  type PeriodFilter,
} from '../../domain/filters';
import { INTENSITY_BAND_LABELS } from '../../domain/labels';
import { byDay } from '../../domain/stats';
import type { Episode } from '../../domain/types';
import { useStore } from '../../state/store';
import { Calendar } from '../components/Calendar';
import { Icon } from '../components/Icon';
import { IntensityBadge } from '../components/IntensityBadge';
import { scrollBehavior } from '../platform';
import { navigate, PATHS } from '../router';

type PeriodKey = 'all' | '7' | '30' | '90' | '365' | 'range';

const PERIOD_OPTIONS: { key: PeriodKey; label: string }[] = [
  { key: 'all', label: 'Todo o período' },
  { key: '7', label: 'Últimos 7 dias' },
  { key: '30', label: 'Últimos 30 dias' },
  { key: '90', label: 'Últimos 90 dias' },
  { key: '365', label: 'Últimos 12 meses' },
  { key: 'range', label: 'Escolher datas' },
];

const INTENSITY_OPTIONS: { key: IntensityFilter; label: string }[] = [
  { key: 'all', label: 'Todas as intensidades' },
  { key: 'severe', label: INTENSITY_BAND_LABELS.severe },
  { key: 'moderate', label: INTENSITY_BAND_LABELS.moderate },
  { key: 'mild', label: INTENSITY_BAND_LABELS.mild },
  { key: 'none', label: INTENSITY_BAND_LABELS.none },
];

function periodKey(p: PeriodFilter): PeriodKey {
  if (p.kind === 'all' || p.kind === 'day') return 'all';
  if (p.kind === 'range') return 'range';
  return String(p.days) as PeriodKey;
}

/** Itens por página na lista (SEC-05: milhares de linhas de uma vez travam o aparelho). */
const HISTORY_PAGE_SIZE = 60;

// Mantém filtros, mês e quantos itens estavam visíveis ao ir para os detalhes e voltar (só na sessão).
let memo: { filter: HistoryFilter; ym: [number, number] | null; limit: number } = { filter: DEFAULT_FILTER, ym: null, limit: HISTORY_PAGE_SIZE };

export function EpisodeRow({ e, now }: { e: Episode; now: Date }) {
  const d = durationMinutes(e);
  const range = e.endAt
    ? `${timePart(e.startAt)}–${timePart(e.endAt)}${datePart(e.endAt) !== datePart(e.startAt) ? ' (+1 dia)' : ''}`
    : timePart(e.startAt);
  return (
    <a
      class="ep-row"
      href={`#${PATHS.detail(e.id)}`}
      onClick={(ev) => {
        ev.preventDefault();
        navigate(PATHS.detail(e.id));
      }}
    >
      <span class="ep-bar" data-i={e.intensity} aria-hidden="true" />
      <span class="ep-main">
        <span class="ep-date">
          {formatShortDate(e.startAt, now)} <span class="ep-time num">{range}</span>
        </span>
        <span class="ep-meta">
          {e.ongoing ? 'Em andamento' : d !== null ? formatDuration(d) : 'Término não informado'}
        </span>
      </span>
      <IntensityBadge value={e.intensity} />
      <Icon name="chevron" class="ep-chev" size={20} />
    </a>
  );
}

export function History() {
  const { episodes } = useStore();
  const now = useMemo(() => new Date(), []);
  const [filter, setFilterState] = useState<HistoryFilter>(memo.filter);
  const initialYm: [number, number] = memo.ym ?? [now.getFullYear(), now.getMonth()];
  const [ym, setYmState] = useState<[number, number]>(initialYm);
  const [rangeFrom, setRangeFrom] = useState(filter.period.kind === 'range' ? filter.period.from : toLocalDate(new Date(now.getFullYear(), now.getMonth(), 1)));
  const [rangeTo, setRangeTo] = useState(filter.period.kind === 'range' ? filter.period.to : toLocalDate(now));
  const [limit, setLimitState] = useState(memo.limit);
  const resultRef = useRef<HTMLParagraphElement>(null);

  const setLimit = (n: number) => {
    memo = { ...memo, limit: n };
    setLimitState(n);
  };
  const setFilter = (f: HistoryFilter) => {
    memo = { ...memo, filter: f, limit: HISTORY_PAGE_SIZE };
    setFilterState(f);
    setLimitState(HISTORY_PAGE_SIZE);
  };
  const setYm = (v: [number, number]) => {
    memo = { ...memo, ym: v };
    setYmState(v);
  };

  const days = useMemo(() => byDay(episodes), [episodes]);
  const list = useMemo(() => applyFilter(episodes, filter, now), [episodes, filter, now]);
  const selectedDay = filter.period.kind === 'day' ? filter.period.date : null;

  const visible = useMemo(() => list.slice(0, limit), [list, limit]);
  const groups = useMemo(() => {
    const out: { key: string; label: string; items: Episode[] }[] = [];
    for (const e of visible) {
      const key = e.startAt.slice(0, 7);
      let g = out[out.length - 1];
      if (!g || g.key !== key) {
        g = { key, label: formatMonthYear(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1), items: [] };
        out.push(g);
      }
      g.items.push(e);
    }
    return out;
  }, [visible]);

  const onPeriod = (key: PeriodKey) => {
    if (key === 'all') setFilter({ ...filter, period: { kind: 'all' } });
    else if (key === 'range') setFilter({ ...filter, period: { kind: 'range', from: rangeFrom, to: rangeTo } });
    else setFilter({ ...filter, period: { kind: 'last', days: Number(key) } });
  };

  if (episodes.length === 0) {
    return (
      <div class="screen">
        <header class="screen-head">
          <h1 class="title">Histórico</h1>
        </header>
        <section class="empty">
          <p class="empty-lead">Ainda não há crises registradas.</p>
          <p class="muted">Use o botão Registrar, no centro da barra abaixo. Cada registro aparece aqui e no calendário.</p>
        </section>
      </div>
    );
  }

  return (
    <div class="screen">
      <header class="screen-head">
        <h1 class="title">Histórico</h1>
      </header>

      <Calendar
        year={ym[0]}
        month0={ym[1]}
        byDay={days}
        selected={selectedDay}
        now={now}
        onMonthChange={(y, m) => setYm([y, m])}
        onSelect={(date) => {
          setFilter({ ...filter, period: date ? { kind: 'day', date } : { kind: 'all' } });
          // UX-12: mostra o resultado, que fica abaixo do calendário (sem animação com "reduzir movimento").
          if (date) requestAnimationFrame(() => resultRef.current?.scrollIntoView({ block: 'start', behavior: scrollBehavior() }));
        }}
      />

      <div class="filters" role="group" aria-label="Filtros">
        {selectedDay ? (
          <button type="button" class="pill pill-active" onClick={() => setFilter({ ...filter, period: { kind: 'all' } })}>
            {formatShortDate(selectedDay, now)}
            <Icon name="close" size={18} />
            <span class="sr-only">Remover filtro de dia</span>
          </button>
        ) : (
          <label class="pill pill-select">
            <span class="sr-only">Período</span>
            <select value={periodKey(filter.period)} onChange={(ev) => onPeriod((ev.currentTarget as HTMLSelectElement).value as PeriodKey)}>
              {PERIOD_OPTIONS.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        )}
        <label class="pill pill-select">
          <span class="sr-only">Intensidade</span>
          <select
            value={filter.intensity}
            onChange={(ev) => setFilter({ ...filter, intensity: (ev.currentTarget as HTMLSelectElement).value as IntensityFilter })}
          >
            {INTENSITY_OPTIONS.map((o) => (
              <option key={o.key} value={o.key}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {filter.period.kind === 'range' ? (
        <div class="row-2 range-row">
          <label class="field">
            <span class="field-label">De</span>
            <input
              class="input"
              type="date"
              value={rangeFrom}
              max={toLocalDate(now)}
              onInput={(ev) => {
                const v = (ev.currentTarget as HTMLInputElement).value;
                setRangeFrom(v);
                if (v) setFilter({ ...filter, period: { kind: 'range', from: v, to: rangeTo } });
              }}
            />
          </label>
          <label class="field">
            <span class="field-label">Até</span>
            <input
              class="input"
              type="date"
              value={rangeTo}
              max={toLocalDate(now)}
              onInput={(ev) => {
                const v = (ev.currentTarget as HTMLInputElement).value;
                setRangeTo(v);
                if (v) setFilter({ ...filter, period: { kind: 'range', from: rangeFrom, to: v } });
              }}
            />
          </label>
        </div>
      ) : null}

      <p ref={resultRef} class="result-line small" aria-live="polite">
        <span class="muted">{list.length === 1 ? '1 crise' : `${list.length} crises`}</span>
        {!isDefaultFilter(filter) ? (
          <button type="button" class="link-btn" onClick={() => setFilter(DEFAULT_FILTER)}>
            Limpar filtros
          </button>
        ) : null}
      </p>

      {list.length === 0 ? (
        <p class="empty-filter muted">Nenhuma crise com esses filtros.</p>
      ) : (
        groups.map((g) => (
          <section key={g.key} class="month-group" aria-label={g.label}>
            <h2 class="month-title">{g.label}</h2>
            <ul class="group">
              {g.items.map((e) => (
                <li key={e.id}>
                  <EpisodeRow e={e} now={now} />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      {list.length > visible.length ? (
        <div class="show-more">
          <p class="caption">
            Mostrando {visible.length} de {list.length} crises.
          </p>
          <button type="button" class="btn btn-quiet btn-block" onClick={() => setLimit(limit + HISTORY_PAGE_SIZE)}>
            Mostrar mais {Math.min(HISTORY_PAGE_SIZE, list.length - visible.length)}
          </button>
        </div>
      ) : null}
    </div>
  );
}
