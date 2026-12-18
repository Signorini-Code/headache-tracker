import { describe, expect, it } from 'vitest';
import { cleanText, parseEpisode, parseSettings } from '../../src/domain/validation';
import { ep } from './helpers';

const valid = () => JSON.parse(JSON.stringify(ep({ startAt: '2026-12-10T08:00', endAt: '2026-12-10T10:00' })));

describe('parseEpisode', () => {
  it('aceita um episódio válido e devolve objeto novo', () => {
    const raw = valid();
    const res = parseEpisode(raw);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.value).not.toBe(raw);
  });

  it('descarta chaves desconhecidas e não copia __proto__', () => {
    const raw = JSON.parse(
      JSON.stringify(valid()).replace('{', '{"__proto__":{"polluted":true},"extra":"<script>x</script>",'),
    );
    const res = parseEpisode(raw);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect('extra' in res.value).toBe(false);
      expect(({} as Record<string, unknown>).polluted).toBeUndefined();
      expect((res.value as unknown as Record<string, unknown>).polluted).toBeUndefined();
    }
  });

  it('mantém texto com HTML como texto (escape acontece na renderização)', () => {
    const raw = { ...valid(), notes: '<img src=x onerror=alert(1)>' };
    const res = parseEpisode(raw);
    expect(res.ok && res.value.notes).toBe('<img src=x onerror=alert(1)>');
  });

  it('remove caracteres de controle e limita tamanho', () => {
    expect(cleanText('a\u0000b\u0007c\r\nd', 100)).toBe('abc\nd');
    const res = parseEpisode({ ...valid(), notes: 'x'.repeat(2500) });
    expect(res.ok && res.value.notes.length).toBe(2000);
  });

  it('rejeita textos absurdamente longos', () => {
    const res = parseEpisode({ ...valid(), notes: 'x'.repeat(100_000) });
    expect(res.ok).toBe(false);
  });

  it.each([
    ['id ausente', { id: undefined }, 'id'],
    ['id com caracteres inválidos', { id: '../../etc' }, 'id'],
    ['intensidade texto', { intensity: '7' }, 'intensity'],
    ['intensidade fora da escala', { intensity: 12 }, 'intensity'],
    ['intensidade fracionada', { intensity: 6.5 }, 'intensity'],
    ['data impossível', { startAt: '2026-02-30T10:00' }, 'startAt'],
    ['data em outro formato', { startAt: '10/12/2026 08:00' }, 'startAt'],
    ['término antes do início', { endAt: '2026-12-10T07:00' }, 'endAt'],
    ['em andamento com término', { ongoing: true }, 'ongoing'],
    ['localização desconhecida', { locations: ['joelho'] }, 'locations'],
    ['lista que não é lista', { painTypes: 'pressure' }, 'painTypes'],
    ['createdAt inválido', { createdAt: 'ontem' }, 'createdAt'],
  ])('rejeita %s', (_name, patch, field) => {
    const res = parseEpisode({ ...valid(), ...patch }, 'Registro 3');
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.errors.join(' ')).toContain(`"${field}"`);
      expect(res.errors[0]).toMatch(/^Registro 3:/);
    }
  });

  it('valida blocos opcionais com tipos corretos', () => {
    const bad = parseEpisode({ ...valid(), caffeine: { coffee: 'sim' } });
    expect(bad.ok).toBe(false);
    const badTime = parseEpisode({ ...valid(), food: { lastMealTime: '25:00' } });
    expect(badTime.ok).toBe(false);
    const badHours = parseEpisode({ ...valid(), factors: { sleepHours: 30 } });
    expect(badHours.ok).toBe(false);
  });

  it('usa padrões quando blocos opcionais estão ausentes', () => {
    const raw = valid();
    delete raw.food;
    delete raw.factors;
    delete raw.medication;
    delete raw.caffeine;
    const res = parseEpisode(raw);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.food).toEqual({ ate: null, lastMealTime: null, description: '', categories: [] });
      expect(res.value.medication).toEqual({ taken: null, items: [] });
    }
  });

  it('normaliza listas: remove repetidos e usa ordem canônica', () => {
    const res = parseEpisode({ ...valid(), locations: ['nape', 'frontal', 'nape'] });
    expect(res.ok && res.value.locations).toEqual(['frontal', 'nape']);
  });

  it('descarta texto de "outro" quando a opção não está marcada', () => {
    const res = parseEpisode({ ...valid(), locations: ['frontal'], locationOther: 'pescoço' });
    expect(res.ok && res.value.locationOther).toBe('');
  });

  it('ignora remédios sem nome', () => {
    const res = parseEpisode({ ...valid(), medication: { taken: true, items: [{ name: '  ', time: null }, { name: 'X', time: '10:00' }] } });
    expect(res.ok && res.value.medication.items).toEqual([{ name: 'X', time: '10:00' }]);
  });

  it('rejeita valores que não são objetos', () => {
    for (const v of [null, 1, 'x', [], undefined]) expect(parseEpisode(v).ok).toBe(false);
  });
});

describe('parseSettings', () => {
  it('aceita ajustes válidos e usa padrão quando ausentes', () => {
    expect(parseSettings({ theme: 'dark', lastBackupAt: null })).toEqual({ ok: true, value: { theme: 'dark', lastBackupAt: null } });
    expect(parseSettings(undefined)).toEqual({ ok: true, value: { theme: 'system', lastBackupAt: null } });
  });
  it('rejeita tema desconhecido', () => {
    expect(parseSettings({ theme: 'neon' }).ok).toBe(false);
  });
});
