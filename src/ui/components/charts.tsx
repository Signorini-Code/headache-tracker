/**
 * Gráficos SVG do app. Regras (skill de dataviz):
 * - marcas finas: colunas ≤ 24px com topo arredondado de 4px e base reta, linhas de 2px,
 *   pontos r ≥ 4 com anel de 2px na cor da superfície;
 * - grade em linha fina e discreta; média como linha tracejada com nome e valor;
 * - texto nunca na cor dos dados; a intensidade também é mostrada como número;
 * - "dedo encontra o X": tocar/arrastar em qualquer ponto do gráfico seleciona o item mais
 *   próximo e mostra a leitura acima; setas do teclado fazem o mesmo;
 * - toda série tem uma tabela equivalente ("Ver dados em tabela").
 */
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  addDays,
  daysBetweenDates,
  formatNumber,
  formatShortDate,
  naiveTime,
  timePart,
} from '../../domain/datetime';
import { MONTH_ABBR, WEEKDAY_ABBR, WEEKDAY_NAMES, intensityLabel } from '../../domain/labels';
import type { Bucket, DayCell, Granularity, IntensityPoint } from '../../domain/stats';

// ------------------------------------------------------------------ helpers

const MIN_CHART_WIDTH = 200;

/**
 * Largura do contêiner do gráfico. Começa no mínimo (nunca mais largo que a tela) e é medida
 * em useLayoutEffect, antes da primeira pintura, para não haver quadro com rolagem horizontal.
 */
function useWidth<T extends HTMLElement>(): [preact.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(MIN_CHART_WIDTH);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setW(Math.max(MIN_CHART_WIDTH, Math.round(el.getBoundingClientRect().width)));
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/** Caminho de coluna com topo arredondado (4px) e base reta. */
function columnPath(x: number, y: number, w: number, h: number, r = 4): string {
  if (h <= 0) return '';
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

function niceMax(n: number): number {
  if (n <= 2) return 2;
  if (n <= 4) return 4;
  if (n <= 5) return 5;
  if (n <= 10) return n % 2 === 0 ? n : n + 1;
  return Math.ceil(n / 5) * 5;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

interface ScrubProps {
  count: number;
  index: number | null;
  onIndex: (i: number | null) => void;
  /** Converte x (px relativos ao elemento) para índice. */
  indexAt: (x: number) => number;
  label: string;
  children: ComponentChildren;
  class?: string;
}

/** Área interativa: toque/arraste e teclado selecionam o item mais próximo. */
function Scrub({ count, index, onIndex, indexAt, label, children, class: cls }: ScrubProps) {
  const ref = useRef<HTMLDivElement>(null);
  const active = useRef(false);
  const pick = (clientX: number) => {
    const rect = ref.current!.getBoundingClientRect();
    onIndex(Math.min(count - 1, Math.max(0, indexAt(clientX - rect.left))));
  };
  return (
    <div
      ref={ref}
      class={`scrub ${cls ?? ''}`}
      tabIndex={0}
      role="group"
      aria-label={`${label}. Use as setas para percorrer os valores.`}
      onPointerDown={(e) => {
        active.current = true;
        pick(e.clientX);
      }}
      onPointerMove={(e) => {
        if (active.current || e.pointerType === 'mouse') pick(e.clientX);
      }}
      onPointerUp={() => (active.current = false)}
      onPointerCancel={() => (active.current = false)}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') onIndex(null);
      }}
      onKeyDown={(e) => {
        if (count === 0) return;
        const cur = index ?? count;
        if (e.key === 'ArrowRight') onIndex(Math.min(count - 1, cur + 1 >= count ? count - 1 : cur + 1));
        else if (e.key === 'ArrowLeft') onIndex(Math.max(0, cur - 1));
        else if (e.key === 'Home') onIndex(0);
        else if (e.key === 'End') onIndex(count - 1);
        else if (e.key === 'Escape') onIndex(null);
        else return;
        e.preventDefault();
      }}
      // UX-14: a seleção NÃO é limpa ao perder o foco; senão o botão "Ver crise" da leitura some
      // antes de ser tocado. Esc limpa pelo teclado; o mouse limpa ao sair da área.
    >
      {children}
    </div>
  );
}

function Readout({ children }: { children: ComponentChildren }) {
  return (
    <p class="readout" aria-live="polite">
      {children}
    </p>
  );
}

export function TableView({ caption, head, rows }: { caption: string; head: string[]; rows: (string | number)[][] }) {
  return (
    <details class="table-view">
      <summary>Ver dados em tabela</summary>
      <div class="table-scroll">
        <table>
          <caption class="sr-only">{caption}</caption>
          <thead>
            <tr>
              {head.map((h) => (
                <th key={h} scope="col">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {r.map((c, j) => (j === 0 ? <th key={j} scope="row">{c}</th> : <td key={j} class="num">{c}</td>))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

// ------------------------------------------------------------------ faixa de dias (Início)

export function DayStrip({ days, now }: { days: DayCell[]; now: Date }) {
  const [sel, setSel] = useState<number | null>(null);
  const [ref, width] = useWidth<HTMLDivElement>();
  const n = days.length;
  const gap = 2;
  const cellW = (width - gap * (n - 1)) / n;
  const withEpisodes = days.filter((d) => d.count > 0);
  const cur = sel !== null ? days[sel] : null;

  return (
    <figure class="daystrip">
      <Readout>
        {cur ? (
          <>
            <strong>{formatShortDate(cur.date, now)}</strong>
            {cur.count > 0
              ? ` — ${plural(cur.count, 'crise', 'crises')}, maior intensidade ${cur.max}`
              : ' — sem registro'}
          </>
        ) : (
          <span class="muted">
            {withEpisodes.length === 0
              ? 'Nenhuma crise nos últimos 30 dias'
              : `${plural(withEpisodes.length, 'dia', 'dias')} com crise nos últimos 30 dias`}
          </span>
        )}
      </Readout>
      <div ref={ref}>
        <Scrub
          count={n}
          index={sel}
          onIndex={setSel}
          indexAt={(x) => Math.floor(x / (cellW + gap))}
          label="Crises por dia nos últimos 30 dias"
        >
          <svg width={width} height={40} aria-hidden="true">
            {days.map((d, i) => (
              <rect
                key={d.date}
                x={i * (cellW + gap)}
                y={d.count > 1 ? 0 : 8}
                width={Math.max(1, cellW)}
                height={d.count > 1 ? 40 : 32}
                rx={Math.min(4, cellW / 2)}
                class={`cell${d.count ? '' : ' cell-empty'}${sel === i ? ' is-sel' : ''}`}
                data-i={d.max ?? undefined}
              />
            ))}
          </svg>
        </Scrub>
      </div>
      <figcaption class="axis-ends caption">
        <span>{formatShortDate(days[0]!.date, now)}</span>
        <span>Hoje</span>
      </figcaption>
      <p class="sr-only">
        {withEpisodes.length === 0
          ? 'Sem crises registradas nos últimos 30 dias.'
          : `Dias com crise: ${withEpisodes
              .map((d) => `${formatShortDate(d.date, now)}, ${plural(d.count, 'crise', 'crises')}, intensidade máxima ${d.max}`)
              .join('; ')}.`}
      </p>
    </figure>
  );
}

// ------------------------------------------------------------------ intensidade no tempo

interface IntensityChartProps {
  points: IntensityPoint[];
  from: string;
  to: string;
  average: number | null;
  now: Date;
  onOpen?: (id: string) => void;
}

export function IntensityChart({ points, from, to, average, now, onOpen }: IntensityChartProps) {
  const [sel, setSel] = useState<number | null>(null);
  const [ref, width] = useWidth<HTMLDivElement>();
  const H = 180;
  const padL = 26;
  const padR = 10;
  const padT = 12;
  const padB = 24;
  const plotW = width - padL - padR;
  const plotH = H - padT - padB;
  const span = Math.max(1, daysBetweenDates(from, to) + 1);
  // Posições pelo relógio sem fuso: um dia sempre mede 24 h, mesmo com horário de verão.
  const t0 = naiveTime(from) ?? 0;

  const xOf = (startAt: string) => {
    const frac = ((naiveTime(startAt) ?? t0) - t0) / (span * 86400000);
    return padL + Math.min(1, Math.max(0, frac)) * plotW;
  };
  const yOf = (v: number) => padT + plotH - (v / 10) * plotH;
  const xs = points.map((p) => xOf(p.startAt));
  const cur = sel !== null ? points[sel] : null;

  const nearest = (x: number) => {
    let best = 0;
    let bestD = Infinity;
    xs.forEach((px, i) => {
      const d = Math.abs(px - x);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    return best;
  };

  const mid = addDays(from, Math.floor((span - 1) / 2));

  return (
    <figure class="chart">
      <Readout>
        {cur ? (
          <>
            <strong class="num">Intensidade {cur.intensity}</strong> ({intensityLabel(cur.intensity).toLowerCase()}) —{' '}
            {formatShortDate(cur.startAt, now)}, {timePart(cur.startAt)}
            {onOpen ? (
              <>
                {' '}
                <button type="button" class="link-btn link-btn-tap" onPointerDown={(e) => e.stopPropagation()} onClick={() => onOpen(cur.id)}>
                  Ver crise
                </button>
              </>
            ) : null}
          </>
        ) : (
          <span class="muted">Toque no gráfico para ver cada crise</span>
        )}
      </Readout>
      <div ref={ref}>
        <Scrub
          count={points.length}
          index={sel}
          onIndex={setSel}
          indexAt={nearest}
          label="Intensidade de cada crise ao longo do tempo"
        >
          <svg width={width} height={H} aria-hidden="true">
            {[0, 5, 10].map((v) => (
              <g key={v}>
                <line class="grid" x1={padL} x2={width - padR} y1={yOf(v)} y2={yOf(v)} />
                <text class="tick" x={padL - 8} y={yOf(v) + 4} text-anchor="end">
                  {v}
                </text>
              </g>
            ))}
            {average !== null && points.length > 1 ? (
              <line class="ref-line" x1={padL} x2={width - padR} y1={yOf(average)} y2={yOf(average)} />
            ) : null}
            {cur ? <line class="crosshair" x1={xs[sel!]} x2={xs[sel!]} y1={padT} y2={padT + plotH} /> : null}
            {points.map((p, i) => (
              <circle
                key={p.id}
                class={`dot${sel === i ? ' is-sel' : ''}`}
                cx={xs[i]}
                cy={yOf(p.intensity)}
                r={sel === i ? 6.5 : 4.5}
                data-i={p.intensity}
              />
            ))}
            <text class="tick" x={padL} y={H - 6} text-anchor="start">
              {formatShortDate(from, now)}
            </text>
            {span > 20 ? (
              <text class="tick" x={padL + plotW / 2} y={H - 6} text-anchor="middle">
                {formatShortDate(mid, now)}
              </text>
            ) : null}
            <text class="tick" x={width - padR} y={H - 6} text-anchor="end">
              {formatShortDate(to, now)}
            </text>
          </svg>
        </Scrub>
      </div>
      {average !== null && points.length > 1 ? (
        <p class="chart-legend caption">
          <span class="legend-dash" aria-hidden="true" /> Média do período: {formatNumber(average)}
        </p>
      ) : null}
      <TableView
        caption="Intensidade de cada crise"
        head={['Início', 'Intensidade']}
        rows={[...points].reverse().map((p) => [`${formatShortDate(p.startAt, now)}, ${timePart(p.startAt)}`, p.intensity])}
      />
    </figure>
  );
}

// ------------------------------------------------------------------ frequência

function bucketLabel(b: Bucket, g: Granularity, now: Date, long = false): string {
  if (g === 'day') return formatShortDate(b.start, now);
  if (g === 'week') return long ? `semana de ${formatShortDate(b.start, now)}` : formatShortDate(b.start, now).replace(/^\S+ /, '');
  const year = Number(b.start.slice(0, 4));
  if (g === 'year') return String(year);
  const month = MONTH_ABBR[Number(b.start.slice(5, 7)) - 1];
  return long ? `${month} ${year}` : `${month}${year !== now.getFullYear() ? ` ${String(year).slice(2)}` : ''}`;
}

export function FrequencyChart({ buckets, granularity, now }: { buckets: Bucket[]; granularity: Granularity; now: Date }) {
  const [sel, setSel] = useState<number | null>(null);
  const [ref, width] = useWidth<HTMLDivElement>();
  const H = 160;
  const padL = 26;
  const padR = 6;
  const padT = 14;
  const padB = 24;
  const plotW = width - padL - padR;
  const plotH = H - padT - padB;
  const n = Math.max(1, buckets.length);
  const band = plotW / n;
  const gap = 2;
  const barW = Math.max(2, Math.min(24, band - gap));
  const max = niceMax(Math.max(0, ...buckets.map((b) => b.count)));
  const yOf = (v: number) => padT + plotH - (v / max) * plotH;
  const cur = sel !== null ? buckets[sel] : null;
  const unit = granularity === 'day' ? 'dia' : granularity === 'week' ? 'semana' : granularity === 'month' ? 'mês' : 'ano';
  // Primeiro, meio e último intervalo, sem repetir índices (com 2 intervalos o meio é o primeiro).
  const labelIdx = [...new Set(n <= 1 ? [0] : [0, Math.floor((n - 1) / 2), n - 1])];

  return (
    <figure class="chart">
      <Readout>
        {cur ? (
          <>
            <strong class="num">{plural(cur.count, 'crise', 'crises')}</strong> — {bucketLabel(cur, granularity, now, true)}
          </>
        ) : (
          <span class="muted">Crises por {unit}. Toque para ver cada {unit}.</span>
        )}
      </Readout>
      <div ref={ref}>
        <Scrub
          count={buckets.length}
          index={sel}
          onIndex={setSel}
          indexAt={(x) => Math.floor((x - padL) / band)}
          label={`Quantidade de crises por ${unit}`}
        >
          <svg width={width} height={H} aria-hidden="true">
            {[0, max / 2, max].map((v) => (
              <g key={v}>
                <line class="grid" x1={padL} x2={width - padR} y1={yOf(v)} y2={yOf(v)} />
                <text class="tick" x={padL - 8} y={yOf(v) + 4} text-anchor="end">
                  {Number.isInteger(v) ? v : ''}
                </text>
              </g>
            ))}
            {buckets.map((b, i) => {
              const x = padL + i * band + (band - barW) / 2;
              return (
                <path
                  key={b.start}
                  class={`bar${sel === i ? ' is-sel' : ''}`}
                  d={columnPath(x, yOf(b.count), barW, plotH + padT - yOf(b.count))}
                />
              );
            })}
            {labelIdx.map((i, k) => (
              <text
                key={i}
                class="tick"
                x={k === 0 ? padL : k === labelIdx.length - 1 && n > 1 ? width - padR : padL + i * band + band / 2}
                y={H - 6}
                text-anchor={k === 0 ? 'start' : k === labelIdx.length - 1 && n > 1 ? 'end' : 'middle'}
              >
                {bucketLabel(buckets[i]!, granularity, now)}
              </text>
            ))}
          </svg>
        </Scrub>
      </div>
      <TableView
        caption={`Crises por ${unit}`}
        head={[unit[0]!.toUpperCase() + unit.slice(1), 'Crises']}
        rows={buckets.filter((b) => b.count > 0).reverse().map((b) => [bucketLabel(b, granularity, now, true), b.count])}
      />
    </figure>
  );
}

// ------------------------------------------------------------------ dias da semana

export function WeekdayBars({ counts }: { counts: number[] }) {
  const max = Math.max(1, ...counts);
  const total = counts.reduce((s, c) => s + c, 0);
  return (
    <figure class="weekdays">
      <ul class="weekday-list">
        {counts.map((c, i) => (
          <li key={i} class="weekday-row">
            <span class="weekday-name" aria-hidden="true">
              {WEEKDAY_ABBR[i]}
            </span>
            <span class="weekday-track" aria-hidden="true">
              <span class="weekday-fill" style={{ width: `${(c / max) * 100}%` }} />
            </span>
            <span class="weekday-count num" aria-hidden="true">
              {c}
            </span>
            <span class="sr-only">
              {WEEKDAY_NAMES[i]}: {plural(c, 'crise', 'crises')}
            </span>
          </li>
        ))}
      </ul>
      <figcaption class="sr-only">Crises por dia da semana, total {total}.</figcaption>
    </figure>
  );
}
