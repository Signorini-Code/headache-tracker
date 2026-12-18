import type { Episode } from '../../src/domain/types';

export function mulberry32(seed: number): () => number;
export function makeEpisodes(
  count: number,
  opts?: { seed?: number; now?: Date; days?: number; ongoingLast?: boolean },
): Episode[];
export function makeBackup(
  episodes: Episode[],
  exportedAt?: Date,
): {
  format: 'headache-tracker-backup';
  schemaVersion: number;
  exportedAt: string;
  app: { name: string; version: string };
  description: string;
  settings: { theme: 'system' };
  episodeCount: number;
  episodes: Episode[];
};
