/**
 * Grupos de opções em forma de "chips".
 * - MultiChips: várias opções (aria-pressed).
 * - SingleChips: uma opção; tocar de novo na escolhida desmarca (volta a "não informado").
 */
interface Option<T extends string | boolean> {
  value: T;
  label: string;
}

interface MultiProps<T extends string> {
  label: string;
  options: readonly Option<T>[];
  selected: readonly T[];
  onChange: (next: T[]) => void;
}

export function MultiChips<T extends string>({ label, options, selected, onChange }: MultiProps<T>) {
  return (
    <div class="chips" role="group" aria-label={label}>
      {options.map((o) => {
        const on = selected.includes(o.value);
        return (
          <button
            key={o.value}
            type="button"
            class="chip"
            aria-pressed={on}
            onClick={() =>
              onChange(on ? selected.filter((v) => v !== o.value) : options.map((x) => x.value).filter((v) => v === o.value || selected.includes(v)))
            }
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

interface SingleProps<T extends string | boolean> {
  label: string;
  options: readonly Option<T>[];
  value: T | null;
  onChange: (next: T | null) => void;
  /** Se falso, não permite desmarcar. */
  clearable?: boolean;
  compact?: boolean;
}

export function SingleChips<T extends string | boolean>({
  label,
  options,
  value,
  onChange,
  clearable = true,
  compact,
}: SingleProps<T>) {
  return (
    <div class={compact ? 'chips chips-compact' : 'chips'} role="group" aria-label={label}>
      {options.map((o) => {
        const on = value === o.value;
        return (
          <button
            key={String(o.value)}
            type="button"
            class="chip"
            aria-pressed={on}
            onClick={() => onChange(on ? (clearable ? null : o.value) : o.value)}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export const YES_NO: readonly Option<boolean>[] = [
  { value: true, label: 'Sim' },
  { value: false, label: 'Não' },
];
