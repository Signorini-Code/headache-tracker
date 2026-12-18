/**
 * Calendário mensal: cada dia com crise é pintado com a maior intensidade do dia, o que
 * deixa visíveis os períodos com mais crises. Tocar num dia filtra a lista.
 */
import { daysInMonth, formatLongDate, formatMonthYear, toLocalDate, weekdayOf } from '../../domain/datetime';
import { intensityLabel, WEEKDAY_NAMES, WEEKDAY_SHORT } from '../../domain/labels';
import { Icon } from './Icon';

interface Props {
  year: number;
  month0: number;
  byDay: Map<string, { count: number; max: number }>;
  selected: string | null;
  now: Date;
  onMonthChange: (year: number, month0: number) => void;
  onSelect: (date: string | null) => void;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function Calendar({ year, month0, byDay, selected, now, onMonthChange, onSelect }: Props) {
  const monthKey = `${year}-${pad(month0 + 1)}`;
  const lead = weekdayOf(`${monthKey}-01`);
  const total = daysInMonth(year, month0 + 1);
  const today = toLocalDate(now);
  const isCurrentMonth = year === now.getFullYear() && month0 === now.getMonth();
  let monthCount = 0;
  for (const [d, v] of byDay) if (d.startsWith(monthKey)) monthCount += v.count;

  const prev = () => (month0 === 0 ? onMonthChange(year - 1, 11) : onMonthChange(year, month0 - 1));
  const next = () => (month0 === 11 ? onMonthChange(year + 1, 0) : onMonthChange(year, month0 + 1));

  const cells: (number | null)[] = [...Array<null>(lead).fill(null), ...Array.from({ length: total }, (_, i) => i + 1)];

  return (
    <section class="calendar" aria-label="Calendário de crises">
      <div class="cal-head">
        <button type="button" class="icon-btn" onClick={prev} aria-label="Mês anterior">
          <Icon name="chevronLeft" />
        </button>
        <div class="cal-title" aria-live="polite">
          <span class="cal-month">{formatMonthYear(year, month0)}</span>
          <span class="caption">{monthCount === 0 ? 'Sem crises' : monthCount === 1 ? '1 crise' : `${monthCount} crises`}</span>
        </div>
        <button type="button" class="icon-btn" onClick={next} aria-label="Próximo mês" disabled={isCurrentMonth}>
          <Icon name="chevron" />
        </button>
      </div>
      <div class="cal-grid" role="grid" aria-readonly="true">
        <div class="cal-row" role="row">
          {WEEKDAY_SHORT.map((w, i) => (
            <span key={i} class="cal-wd caption" role="columnheader" aria-label={WEEKDAY_NAMES[i]}>
              {w}
            </span>
          ))}
        </div>
        {Array.from({ length: Math.ceil(cells.length / 7) }, (_, r) => (
          <div class="cal-row" role="row" key={r}>
            {cells.slice(r * 7, r * 7 + 7).map((day, c) => {
              if (day === null) return <span key={`e${c}`} class="cal-cell" role="gridcell" />;
              const date = `${monthKey}-${pad(day)}`;
              const info = byDay.get(date);
              const future = date > today;
              const label = `${formatLongDate(date, now)}${info ? `, ${info.count === 1 ? '1 crise' : `${info.count} crises`}, intensidade máxima ${info.max} (${intensityLabel(info.max).toLowerCase()})` : ', sem crise'}`;
              return (
                <span key={date} class="cal-cell" role="gridcell">
                  <button
                    type="button"
                    class={`cal-day${info ? ' has-ep' : ''}${date === today ? ' is-today' : ''}${selected === date ? ' is-sel' : ''}`}
                    data-i={info?.max}
                    aria-label={label}
                    aria-pressed={selected === date}
                    disabled={future || !info}
                    onClick={() => onSelect(selected === date ? null : date)}
                  >
                    <span class="num">{day}</span>
                    {info && info.count > 1 ? <span class="cal-multi" aria-hidden="true" /> : null}
                  </button>
                </span>
              );
            })}
          </div>
        ))}
      </div>
      <p class="cal-legend caption">
        <span class="cal-legend-swatches" aria-hidden="true">
          {[1, 4, 7, 10].map((i) => (
            <span key={i} class="cal-legend-dot" data-i={i} />
          ))}
        </span>
        Cor do dia = intensidade máxima registrada nele. O número é o dia do mês.
      </p>
    </section>
  );
}
