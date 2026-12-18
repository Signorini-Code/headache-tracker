import { createEmptyEpisode } from '../../src/domain/episode';
import type { Episode } from '../../src/domain/types';

let seq = 0;

/** Episódio sintético válido com sobrescritas pontuais. */
export function ep(overrides: Partial<Episode> & { startAt: string }): Episode {
  seq++;
  const base = createEmptyEpisode(new Date('2026-12-17T12:00:00Z'));
  return {
    ...base,
    id: `t-${seq}`,
    ongoing: false,
    intensity: 5,
    ...overrides,
  };
}

/** "Agora" fixo usado nos testes: quinta-feira, 17/12/2026 às 12:00 (hora local). */
export const NOW = new Date(2026, 11, 17, 12, 0);
