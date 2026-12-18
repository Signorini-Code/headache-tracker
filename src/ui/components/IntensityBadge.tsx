import { intensityLabel } from '../../domain/labels';

export function IntensityBadge({ value, size = 'md' }: { value: number; size?: 'md' | 'lg' }) {
  return (
    <span class={`ibadge ibadge-${size} num`} data-i={value} title={intensityLabel(value)}>
      <span aria-hidden="true">{value}</span>
      <span class="sr-only">Intensidade {value} de 10, {intensityLabel(value)}</span>
    </span>
  );
}
