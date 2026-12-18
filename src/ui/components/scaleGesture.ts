/**
 * Decide o que um gesto de toque na régua de dor significa (UX-01).
 *
 * No toque, encostar o dedo não escolhe nada: rolar a tela passando o dedo pela régua não
 * pode mudar a intensidade. O valor só muda com
 * - um toque curto (soltar com pouco movimento), ou
 * - um arraste claramente horizontal (|dx| > limiar e |dx| > |dy|).
 * Movimento vertical é rolagem: o gesto é ignorado até o dedo sair da tela.
 * Mouse e caneta continuam escolhendo na hora (não rolam a página ao arrastar).
 */

/** Deslocamento (px) a partir do qual o gesto deixa de ser um toque. */
export const TAP_SLOP_PX = 10;
/** Duração máxima (ms) de um toque curto. */
export const TAP_MAX_MS = 1000;

export type GestureKind = 'pending' | 'drag' | 'scroll';

/** Classifica o gesto em andamento pelo deslocamento desde o toque inicial. */
export function classifyMove(dx: number, dy: number): GestureKind {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (ax > TAP_SLOP_PX && ax > ay) return 'drag';
  if (ay > TAP_SLOP_PX && ay >= ax) return 'scroll';
  return 'pending';
}

/** Ao soltar: um gesto que nunca virou arraste nem rolagem é um toque, se foi curto. */
export function isTap(kind: GestureKind, dx: number, dy: number, elapsedMs: number): boolean {
  return kind === 'pending' && Math.abs(dx) <= TAP_SLOP_PX && Math.abs(dy) <= TAP_SLOP_PX && elapsedMs <= TAP_MAX_MS;
}

/** Valor 0–10 na posição horizontal `x` de uma régua com `left` e `width`. */
export function valueAtX(x: number, left: number, width: number): number {
  if (!(width > 0)) return 0;
  return Math.min(10, Math.max(0, Math.floor(((x - left) / width) * 11)));
}
