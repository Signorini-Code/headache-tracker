/** Campos de formulário pequenos e consistentes (rótulo visível, alvo de toque ≥ 48px). */
import type { ComponentChildren } from 'preact';
import { formatNumber } from '../../domain/datetime';

export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string | undefined;
  children: ComponentChildren;
}) {
  const LabelTag = htmlFor ? 'label' : 'span';
  return (
    <div class={`field${error ? ' has-error' : ''}`}>
      <LabelTag class="field-label" {...(htmlFor ? { for: htmlFor } : {})}>
        {label}
      </LabelTag>
      {children}
      {hint && !error ? <p class="field-hint">{hint}</p> : null}
      {error ? (
        <p class="field-error" id={htmlFor ? `${htmlFor}-error` : undefined} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function TimeInput({
  id,
  value,
  onChange,
  label,
}: {
  id: string;
  value: string | null;
  onChange: (v: string | null) => void;
  label?: string;
}) {
  return (
    <input
      id={id}
      class="input input-time"
      type="time"
      value={value ?? ''}
      aria-label={label}
      onInput={(e) => onChange((e.currentTarget as HTMLInputElement).value || null)}
    />
  );
}

/** Número com botões − e +. `null` = não informado (mostra "—"). */
export function Stepper({
  id,
  value,
  onChange,
  min,
  max,
  step,
  start,
  unit,
  label,
}: {
  id: string;
  value: number | null;
  onChange: (v: number | null) => void;
  min: number;
  max: number;
  step: number;
  /** Valor ao tocar em + pela primeira vez. */
  start: number;
  unit: (v: number) => string;
  label: string;
}) {
  const dec = () => {
    if (value === null) return;
    const next = Math.round((value - step) / step) * step;
    onChange(next < min ? null : next);
  };
  const inc = () => {
    if (value === null) return onChange(start);
    onChange(Math.min(max, Math.round((value + step) / step) * step));
  };
  return (
    <div class="stepper" id={id} role="group" aria-label={label}>
      <button type="button" class="stepper-btn" onClick={dec} disabled={value === null} aria-label={`Diminuir ${label.toLowerCase()}`}>
        −
      </button>
      <output class="stepper-value num" aria-live="polite">
        {value === null ? <span class="muted">Não informado</span> : `${formatNumber(value)} ${unit(value)}`}
      </output>
      <button type="button" class="stepper-btn" onClick={inc} disabled={value !== null && value >= max} aria-label={`Aumentar ${label.toLowerCase()}`}>
        +
      </button>
    </div>
  );
}
