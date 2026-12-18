import { describe, expect, it } from 'vitest';
import {
  checkEpisodeForSave,
  createEmptyEpisode,
  durationMinutes,
  elapsedMinutes,
  fingerprint,
  newId,
  sortByStartDesc,
} from '../../src/domain/episode';
import { parseEpisode } from '../../src/domain/validation';
import { ep, NOW } from './helpers';

describe('episódio', () => {
  it('cria episódio vazio válido, em andamento e com início agora', () => {
    const e = createEmptyEpisode(NOW);
    expect(e.startAt).toBe('2026-12-17T12:00');
    expect(e.ongoing).toBe(true);
    expect(e.endAt).toBeNull();
    expect(parseEpisode(e).ok).toBe(true);
  });

  it('gera ids únicos no formato UUID', () => {
    const ids = new Set(Array.from({ length: 200 }, newId));
    expect(ids.size).toBe(200);
    for (const id of ids) expect(id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('calcula duração e tempo decorrido', () => {
    expect(durationMinutes(ep({ startAt: '2026-12-17T08:00', endAt: '2026-12-17T09:30' }))).toBe(90);
    expect(durationMinutes(ep({ startAt: '2026-12-17T08:00', endAt: null }))).toBeNull();
    expect(elapsedMinutes(ep({ startAt: '2026-12-17T11:15' }), NOW)).toBe(45);
  });

  it('ordena do mais recente para o mais antigo', () => {
    const a = ep({ startAt: '2026-12-01T10:00' });
    const b = ep({ startAt: '2026-12-10T10:00' });
    const c = ep({ startAt: '2026-11-30T10:00' });
    expect(sortByStartDesc([a, b, c]).map((e) => e.startAt)).toEqual([
      '2026-12-10T10:00',
      '2026-12-01T10:00',
      '2026-11-30T10:00',
    ]);
  });

  it('impressão digital ignora id e ordem das listas', () => {
    const a = ep({ startAt: '2026-12-01T10:00', locations: ['nape', 'frontal'], notes: ' Oi ' });
    const b = { ...a, id: 'outro', locations: ['frontal' as const, 'nape' as const], notes: 'oi' };
    expect(fingerprint(a)).toBe(fingerprint(b));
    expect(fingerprint(a)).not.toBe(fingerprint({ ...a, intensity: 9 }));
  });
});

describe('regras ao salvar', () => {
  it('aceita registro mínimo', () => {
    expect(checkEpisodeForSave(ep({ startAt: '2026-12-17T11:00', ongoing: true, endAt: null }), NOW)).toEqual([]);
  });

  it('rejeita início no futuro', () => {
    const issues = checkEpisodeForSave(ep({ startAt: '2026-12-17T13:00' }), NOW);
    expect(issues.map((i) => i.field)).toEqual(['startAt']);
  });

  it('tolera 5 minutos de diferença de relógio', () => {
    expect(checkEpisodeForSave(ep({ startAt: '2026-12-17T12:04' }), NOW)).toEqual([]);
  });

  it('rejeita término antes do início e duração exagerada', () => {
    expect(checkEpisodeForSave(ep({ startAt: '2026-12-17T10:00', endAt: '2026-12-17T09:00' }), NOW)[0]?.field).toBe('endAt');
    expect(checkEpisodeForSave(ep({ startAt: '2026-11-01T10:00', endAt: '2026-11-20T09:00' }), NOW)[0]?.message).toMatch(/14 dias/);
  });

  it('rejeita intensidade fora da escala', () => {
    expect(checkEpisodeForSave(ep({ startAt: '2026-12-17T10:00', intensity: 11 }), NOW)[0]?.field).toBe('intensity');
    expect(checkEpisodeForSave(ep({ startAt: '2026-12-17T10:00', intensity: 4.5 }), NOW)[0]?.field).toBe('intensity');
  });

  it('rejeita data inválida', () => {
    expect(checkEpisodeForSave(ep({ startAt: '2026-02-31T10:00' }), NOW)[0]?.field).toBe('startAt');
  });
});
