import { useMemo, useState } from 'preact/hooks';
import { datePart, formatDuration, formatNumber, toLocalDate } from '../../domain/datetime';
import { applyFilter, periodRange, type PeriodFilter } from '../../domain/filters';
import { buildInsights, INSIGHT_GROUP_LABELS, MIN_INSIGHT_SAMPLE, type InsightGroup } from '../../domain/insights';
import { DAY_PART_LABELS, WEEKDAY_NAMES } from '../../domain/labels';
import { frequencySeries, intensitySeries, MIN_DURATION_SAMPLE, summarize, weekdayCounts } from '../../domain/stats';
import { useStore } from '../../state/store';
import { FrequencyChart, IntensityChart, WeekdayBars } from '../components/charts';
import { navigate, PATHS } from '../router';

type PeriodKey = '30' | '90' | '365' | 'all';
const PERIODS: { key: PeriodKey; label: string }[] = [
  { key: '30', label: '30 dias' },
  { key: '90', label: '90 dias' },
  { key: '365', label: '1 ano' },
  { key: 'all', label: 'Tudo' },
];

let savedPeriod: PeriodKey = '90';

const crises = (n: number) => (n === 1 ? '1 crise' : `${n} crises`);

export function Analysis() {
  const { episodes } = useStore();
  const now = useMemo(() => new Date(), []);
  const [key, setKeyState] = useState<PeriodKey>(savedPeriod);
  const setKey = (k: PeriodKey) => {
    savedPeriod = k;
    setKeyState(k);
  };

  const period: PeriodFilter = key === 'all' ? { kind: 'all' } : { kind: 'last', days: Number(key) };
  const scoped = useMemo(() => applyFilter(episodes, { period, intensity: 'all' }, now), [episodes, key, now]);
  const summary = useMemo(() => summarize(episodes, scoped, now), [episodes, scoped, now]);
  const freq = useMemo(() => frequencySeries(scoped, period, now), [scoped, key, now]);
  const points = useMemo(() => intensitySeries(scoped), [scoped]);
  const insights = useMemo(() => buildInsights(scoped), [scoped]);
  const weekdays = useMemo(() => weekdayCounts(scoped), [scoped]);

  const range = periodRange(period, now);
  const from = range.from ?? (scoped.length ? datePart(points[0]!.startAt) : toLocalDate(now));
  const to = range.to ?? toLocalDate(now);

  // UX-25: setas movem a escolha dentro do grupo (padrão de radiogroup, foco itinerante).
  const onPeriodKey = (ev: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key];
    const edge = ev.key === 'Home' ? 0 : ev.key === 'End' ? PERIODS.length - 1 : null;
    if (step === undefined && edge === null) return;
    ev.preventDefault();
    const i = PERIODS.findIndex((p) => p.key === key);
    const next = PERIODS[edge ?? (i + step! + PERIODS.length) % PERIODS.length]!;
    setKey(next.key);
    const group = ev.currentTarget as HTMLElement;
    requestAnimationFrame(() => group.querySelector<HTMLElement>(`[data-period="${next.key}"]`)?.focus());
  };

  const grouped = useMemo(() => {
    const m = new Map<InsightGroup, typeof insights>();
    for (const i of insights) m.set(i.group, [...(m.get(i.group) ?? []), i]);
    return [...m.entries()];
  }, [insights]);

  return (
    <div class="screen">
      <header class="screen-head">
        <h1 class="title">Análises</h1>
      </header>

      {episodes.length === 0 ? (
        <section class="empty">
          <p class="empty-lead">Ainda não há registros.</p>
          <p class="muted">Os números aparecem aqui depois do primeiro registro.</p>
        </section>
      ) : (
      <>
      <div class="segmented" role="radiogroup" aria-label="Período analisado" onKeyDown={onPeriodKey}>
        {PERIODS.map((p) => (
          <button
            key={p.key}
            type="button"
            role="radio"
            aria-checked={key === p.key}
            tabIndex={key === p.key ? 0 : -1}
            class="segment"
            data-period={p.key}
            onClick={() => setKey(p.key)}
          >
            {p.label}
          </button>
        ))}
      </div>

      {scoped.length === 0 ? (
        <section class="empty">
          <p class="empty-lead">Nenhuma crise neste período.</p>
          <p class="muted">Escolha um período maior acima.</p>
        </section>
      ) : (
        <>
          <dl class="group summary">
            <div class="kv">
              <dt>Crises no período</dt>
              <dd class="num">{summary.total}</dd>
            </div>
            <div class="kv">
              <dt>Intensidade média</dt>
              <dd class="num">{summary.avgIntensity === null ? '—' : formatNumber(summary.avgIntensity)}</dd>
            </div>
            <div class="kv">
              <dt>Maior intensidade</dt>
              <dd class="num">{summary.maxIntensity ?? '—'}</dd>
            </div>
            <div class="kv">
              <dt>Duração média</dt>
              <dd>
                {summary.avgDuration ? (
                  <>
                    <span class="num">{formatDuration(summary.avgDuration.minutes)}</span>
                    <span class="kv-note">em {crises(summary.avgDuration.n)} com término</span>
                  </>
                ) : (
                  <span class="kv-note">Aparece com {MIN_DURATION_SAMPLE} ou mais crises com término</span>
                )}
              </dd>
            </div>
            <div class="kv">
              <dt>Dia com mais registros</dt>
              <dd>
                {summary.topWeekdays ? (
                  <>
                    <span>
                      {/* O nome do dia não quebra, mas a linha pode quebrar depois de cada vírgula. */}
                      {summary.topWeekdays.days.map((d, i) => (
                        <span key={d}>
                          {i > 0 ? ', ' : ''}
                          <span class="nowrap">{WEEKDAY_NAMES[d]}</span>
                        </span>
                      ))}
                    </span>
                    <span class="kv-note">{crises(summary.topWeekdays.count)} {summary.topWeekdays.days.length > 1 ? 'em cada' : ''}</span>
                  </>
                ) : (
                  <span class="kv-note">Ainda sem padrão claro</span>
                )}
              </dd>
            </div>
            <div class="kv">
              <dt>Horário mais comum</dt>
              <dd>
                {summary.topDayPart ? (
                  <>
                    <span class="nowrap">{DAY_PART_LABELS[summary.topDayPart.part]}</span>
                    <span class="kv-note">{crises(summary.topDayPart.count)}</span>
                  </>
                ) : (
                  <span class="kv-note">Ainda sem padrão claro</span>
                )}
              </dd>
            </div>
          </dl>

          <section class="section" aria-labelledby="h-int">
            <h2 id="h-int" class="section-title">
              Intensidade de cada crise
            </h2>
            <IntensityChart
              points={points}
              from={from}
              to={to}
              average={summary.avgIntensity}
              now={now}
              onOpen={(id) => navigate(PATHS.detail(id))}
            />
          </section>

          <section class="section" aria-labelledby="h-freq">
            <h2 id="h-freq" class="section-title">
              Frequência
            </h2>
            <FrequencyChart buckets={freq.buckets} granularity={freq.granularity} now={now} />
          </section>

          <section class="section" aria-labelledby="h-wd">
            <h2 id="h-wd" class="section-title">
              Por dia da semana
            </h2>
            <WeekdayBars counts={weekdays} />
          </section>

          <section class="section" aria-labelledby="h-obs">
            <h2 id="h-obs" class="section-title">
              Nos seus registros
            </h2>
            <p class="section-note">
              Descrevem apenas o que foi anotado, sempre com a quantidade de registros. Não indicam causa e não
              substituem avaliação médica.
            </p>
            {grouped.length === 0 ? (
              <p class="muted">
                Ainda não há dados suficientes. As observações aparecem quando pelo menos {MIN_INSIGHT_SAMPLE} crises têm a
                mesma informação preenchida (por exemplo, café ou sono).
              </p>
            ) : (
              grouped.map(([group, items]) => (
                <div key={group} class="insight-group">
                  <h3 class="insight-title">{INSIGHT_GROUP_LABELS[group]}</h3>
                  <ul class="insights">
                    {items.map((i) => (
                      <li key={i.id}>{i.text}</li>
                    ))}
                  </ul>
                </div>
              ))
            )}
            {grouped.length > 0 ? <p class="caption section-gap">São contagens dos seus registros, não indicam causa.</p> : null}
          </section>
        </>
      )}
      </>
      )}
    </div>
  );
}
