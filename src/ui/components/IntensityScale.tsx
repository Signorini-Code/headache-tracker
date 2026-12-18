/**
 * A régua de dor: 11 segmentos que acendem do frio ao quente.
 * Acessível como slider (setas, Home/End, PageUp/PageDown).
 *
 * Mouse e caneta: escolhem ao clicar e ao arrastar.
 * Toque: escolhe só com toque curto ou arraste horizontal (ver `scaleGesture.ts`); passar o
 * dedo pela régua para rolar a tela não muda o valor. Um gesto cancelado pelo sistema
 * (`pointercancel`) não altera nada.
 */
import { useRef, useState } from 'preact/hooks';
import { intensityLabel } from '../../domain/labels';
import { classifyMove, isTap, valueAtX, type GestureKind } from './scaleGesture';

interface Props {
  value: number | null;
  onChange: (v: number) => void;
  id?: string;
  invalid?: boolean;
}

const STEPS = Array.from({ length: 11 }, (_, i) => i);

interface TouchGesture {
  pointerId: number;
  x0: number;
  y0: number;
  t0: number;
  kind: GestureKind;
}

export function IntensityScale({ value, onChange, id = 'intensity', invalid }: Props) {
  const trackRef = useRef<HTMLDivElement>(null);
  const mouseDrag = useRef<number | null>(null);
  const touch = useRef<TouchGesture | null>(null);
  // Valor mostrado durante um arraste por toque; só é gravado ao soltar o dedo.
  const [preview, setPreview] = useState<number | null>(null);
  const shown = preview ?? value;

  const valueAt = (clientX: number): number => {
    const rect = trackRef.current!.getBoundingClientRect();
    return valueAtX(clientX, rect.left, rect.width);
  };

  const set = (v: number) => {
    if (v !== value) onChange(v);
  };

  const onKeyDown = (ev: KeyboardEvent) => {
    const cur = value ?? 0;
    const map: Record<string, number> = {
      ArrowRight: cur + 1,
      ArrowUp: cur + 1,
      ArrowLeft: cur - 1,
      ArrowDown: cur - 1,
      PageUp: cur + 2,
      PageDown: cur - 2,
      Home: 0,
      End: 10,
    };
    const next = map[ev.key];
    if (next === undefined) return;
    ev.preventDefault();
    set(Math.min(10, Math.max(0, value === null && ev.key.startsWith('Arrow') ? 5 : next)));
  };

  const onPointerDown = (ev: PointerEvent) => {
    if (ev.pointerType === 'touch') {
      // Segundo dedo: ignora. Um dedo principal novo recomeça o gesto, mesmo que o sistema
      // tenha perdido o pointerup/pointercancel do anterior (a régua nunca fica travada).
      if (touch.current && !ev.isPrimary) return;
      touch.current = { pointerId: ev.pointerId, x0: ev.clientX, y0: ev.clientY, t0: ev.timeStamp, kind: 'pending' };
      return;
    }
    if (ev.button !== 0) return;
    mouseDrag.current = ev.pointerId;
    (ev.currentTarget as HTMLElement).setPointerCapture?.(ev.pointerId);
    set(valueAt(ev.clientX));
  };

  const onPointerMove = (ev: PointerEvent) => {
    const g = touch.current;
    if (g && ev.pointerId === g.pointerId) {
      if (g.kind === 'pending') {
        g.kind = classifyMove(ev.clientX - g.x0, ev.clientY - g.y0);
        if (g.kind === 'drag') (ev.currentTarget as HTMLElement).setPointerCapture?.(ev.pointerId);
      }
      if (g.kind === 'drag') setPreview(valueAt(ev.clientX));
      return;
    }
    if (mouseDrag.current === ev.pointerId) set(valueAt(ev.clientX));
  };

  const onPointerUp = (ev: PointerEvent) => {
    const g = touch.current;
    if (g && ev.pointerId === g.pointerId) {
      touch.current = null;
      if (g.kind === 'drag') set(valueAt(ev.clientX));
      else if (isTap(g.kind, ev.clientX - g.x0, ev.clientY - g.y0, ev.timeStamp - g.t0)) set(valueAt(ev.clientX));
      setPreview(null);
      return;
    }
    if (mouseDrag.current === ev.pointerId) mouseDrag.current = null;
  };

  const onPointerCancel = (ev: PointerEvent) => {
    if (touch.current?.pointerId === ev.pointerId) {
      touch.current = null;
      setPreview(null); // nada muda
    }
    if (mouseDrag.current === ev.pointerId) mouseDrag.current = null;
  };

  return (
    <div class={`scale${shown === null ? ' is-empty' : ''}${invalid ? ' is-invalid' : ''}`} data-i={shown ?? undefined}>
      <div class="scale-readout" aria-hidden="true">
        {shown === null ? (
          <span class="scale-prompt">Toque na régua para escolher</span>
        ) : (
          <>
            <span class="scale-number num">{shown}</span>
            <span class="scale-word">{intensityLabel(shown)}</span>
          </>
        )}
      </div>
      <div
        ref={trackRef}
        id={id}
        class="scale-track"
        role="slider"
        tabIndex={0}
        aria-label="Intensidade da dor, de 0 a 10"
        aria-valuemin={0}
        aria-valuemax={10}
        aria-valuenow={value ?? undefined}
        aria-valuetext={value === null ? 'Não escolhida' : `${value}, ${intensityLabel(value)}`}
        aria-invalid={invalid ? 'true' : undefined}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
      >
        {STEPS.map((i) => (
          <span
            key={i}
            class={`scale-seg${shown !== null && i <= shown ? ' is-lit' : ''}${i === shown ? ' is-current' : ''}`}
            data-i={i}
          />
        ))}
        {STEPS.map((i) => (
          <span key={`t${i}`} class={`scale-tick num${i === shown ? ' is-current' : ''}`}>
            {i}
          </span>
        ))}
      </div>
      <div class="scale-ends caption" aria-hidden="true">
        <span>Sem dor</span>
        <span>Pior possível</span>
      </div>
    </div>
  );
}
