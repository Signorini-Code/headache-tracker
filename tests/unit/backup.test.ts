import { describe, expect, it } from 'vitest';
import { backupFileName, buildBackup, serializeBackup } from '../../src/backup/export';
import { BACKUP_FORMAT_ID, CURRENT_SCHEMA_VERSION } from '../../src/backup/format';
import { planMerge, planReplace } from '../../src/backup/merge';
import { migrateBackup } from '../../src/backup/migrations';
import { parseBackupData, parseBackupText } from '../../src/backup/validate';
import { makeBackup, makeEpisodes } from '../fixtures/synthetic.mjs';
import { ep, NOW } from './helpers';

const synthetic = () => makeEpisodes(25, { seed: 7, now: NOW });

describe('exportação', () => {
  it('monta arquivo com identificação, versão, data, ajustes e todos os episódios', () => {
    const list = synthetic();
    const file = buildBackup(list, { theme: 'dark', lastBackupAt: null }, NOW);
    expect(file.format).toBe(BACKUP_FORMAT_ID);
    expect(file.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(file.exportedAt).toBe(NOW.toISOString());
    expect(file.settings).toEqual({ theme: 'dark' });
    expect(file.episodes).toHaveLength(25);
    expect(file.episodeCount).toBe(25);
    // cronológico
    const starts = file.episodes.map((e) => e.startAt);
    expect([...starts].sort()).toEqual(starts);
  });

  it('nome do arquivo segue o padrão com data local', () => {
    expect(backupFileName(NOW)).toBe('headache-tracker-backup-2026-12-17.json');
  });

  it('ida e volta: exportar e importar preserva tudo', () => {
    const list = synthetic();
    const text = serializeBackup(buildBackup(list, { theme: 'light', lastBackupAt: null }, NOW));
    const res = parseBackupText(text);
    expect(res.ok).toBe(true);
    if (res.ok) {
      const byId = new Map(res.value.episodes.map((e) => [e.id, e]));
      for (const e of list) expect(byId.get(e.id)).toEqual(e);
      expect(res.value.settings).toEqual({ theme: 'light', lastBackupAt: null });
    }
  });
});

describe('validação do arquivo', () => {
  const good = () => JSON.parse(JSON.stringify(makeBackup(synthetic(), NOW)));

  it.each([
    ['vazio', '', /vazio/],
    ['JSON corrompido', '{"format": "headache-tracker-backup", "episodes": [', /JSON válido/],
    ['JSON truncado', serializeBackup(buildBackup(makeEpisodes(3, { now: NOW }), { theme: 'system', lastBackupAt: null }, NOW)).slice(0, 300), /JSON válido/],
    ['outro formato', JSON.stringify({ hello: 'world' }), /não é um backup/],
    ['lista no topo', JSON.stringify([1, 2]), /não é um backup/],
  ])('rejeita arquivo %s', (_n, text, title) => {
    const res = parseBackupText(text);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.title).toMatch(title);
  });

  it('aceita BOM no início do arquivo', () => {
    expect(parseBackupText(`\ufeff${JSON.stringify(good())}`).ok).toBe(true);
  });

  it('rejeita versão mais nova e versões antigas não suportadas', () => {
    const newer = { ...good(), schemaVersion: CURRENT_SCHEMA_VERSION + 1 };
    const r1 = parseBackupData(newer);
    expect(!r1.ok && r1.title).toMatch(/versão mais nova/);
    const older = { ...good(), schemaVersion: 0 };
    const r2 = parseBackupData(older);
    expect(!r2.ok && r2.title).toMatch(/não é mais suportada/);
    const missing = { ...good(), schemaVersion: '1' };
    expect(parseBackupData(missing).ok).toBe(false);
  });

  it('rejeita arquivo sem lista de episódios ou sem data de exportação', () => {
    const a = good();
    delete a.episodes;
    expect(parseBackupData(a).ok).toBe(false);
    const b = good();
    b.exportedAt = 'hoje';
    expect(parseBackupData(b).ok).toBe(false);
  });

  it('rejeita o arquivo inteiro se qualquer registro for inválido e indica qual', () => {
    const f = good();
    f.episodes[4].intensity = 'muito forte';
    f.episodes[9].startAt = '2026-13-45T99:99';
    const res = parseBackupData(f);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.title).toMatch(/Nada foi importado/);
      expect(res.errors.some((e) => e.startsWith('Registro 5:'))).toBe(true);
      expect(res.errors.some((e) => e.startsWith('Registro 10:'))).toBe(true);
    }
  });

  it('limita a lista de erros exibidos', () => {
    const f = good();
    for (const e of f.episodes) e.intensity = -1;
    const res = parseBackupData(f);
    expect(!res.ok && res.errors.length).toBeLessThanOrEqual(9);
    expect(!res.ok && res.errors.at(-1)).toMatch(/e mais \d+ problema/);
  });

  it('rejeita ids repetidos dentro do arquivo', () => {
    const f = good();
    f.episodes[1].id = f.episodes[0].id;
    const res = parseBackupData(f);
    expect(!res.ok && res.errors.join()).toMatch(/id se repete/);
  });

  it('ignora ajustes inválidos com aviso, sem rejeitar os episódios', () => {
    const f = { ...good(), settings: { theme: 'rosa' } };
    const res = parseBackupData(f);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.settings).toBeNull();
      expect(res.value.warnings).toHaveLength(1);
    }
  });

  it('nunca executa conteúdo do arquivo', () => {
    const f = good();
    f.episodes[0].notes = '"); globalThis.__hacked = true; ("';
    Object.assign(f, { toString: 'function(){ globalThis.__hacked = true }' });
    const res = parseBackupData(f);
    expect(res.ok).toBe(true);
    expect((globalThis as Record<string, unknown>).__hacked).toBeUndefined();
  });
});

describe('migrações', () => {
  it('aplica migrações em sequência a partir de versões antigas', () => {
    const registry = {
      1: (d: Record<string, unknown>) => ({ ...d, schemaVersion: 2, step1: true }),
      2: (d: Record<string, unknown>) => ({ ...d, schemaVersion: 3, step2: true }),
    };
    expect(migrateBackup({ schemaVersion: 1 }, 1, 3, registry)).toEqual({ schemaVersion: 3, step1: true, step2: true });
    expect(() => migrateBackup({}, 1, 3, { 1: registry[1] })).toThrow(/versão 2 para 3/);
  });

  it('importa um backup "antigo" migrando para a versão atual', () => {
    // Simula um app na versão 2 recebendo um arquivo da versão 1 (com campo renomeado).
    const v1 = JSON.parse(JSON.stringify(makeBackup(makeEpisodes(3, { now: NOW }), NOW)));
    for (const e of v1.episodes) {
      e.pain = e.intensity;
      delete e.intensity;
    }
    const registry = {
      1: (d: Record<string, unknown>) => ({
        ...d,
        schemaVersion: 2,
        episodes: (d.episodes as Record<string, unknown>[]).map(({ pain, ...rest }) => ({ ...rest, intensity: pain })),
      }),
    };
    const res = parseBackupData(v1, registry, 2);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.value.schemaVersion).toBe(2);
  });
});

describe('mesclagem', () => {
  it('adiciona novos, ignora idênticos e reimportar não muda nada', () => {
    const local = synthetic().slice(0, 10);
    const incoming = synthetic();
    const { plan, summary } = planMerge(local, incoming);
    expect(summary).toEqual({ added: 15, updated: 0, skipped: 10 });
    expect(plan.put).toHaveLength(15);

    const after = [...local, ...plan.put];
    const again = planMerge(after, incoming);
    expect(again.summary).toEqual({ added: 0, updated: 0, skipped: 25 });
  });

  it('não duplica o mesmo episódio salvo com outro id (outro aparelho)', () => {
    const a = ep({ startAt: '2026-12-01T10:00', intensity: 6 });
    const copy = { ...a, id: 'outro-aparelho' };
    expect(planMerge([a], [copy]).summary).toEqual({ added: 0, updated: 0, skipped: 1 });
  });

  it('mesmo id: mantém a versão editada mais recentemente', () => {
    const a = { ...ep({ startAt: '2026-12-01T10:00' }), updatedAt: '2026-12-02T10:00:00.000Z' };
    const newer = { ...a, intensity: 9, updatedAt: '2026-12-05T10:00:00.000Z' };
    const older = { ...a, intensity: 1, updatedAt: '2026-11-30T10:00:00.000Z' };
    expect(planMerge([a], [newer]).summary).toEqual({ added: 0, updated: 1, skipped: 0 });
    expect(planMerge([a], [older]).summary).toEqual({ added: 0, updated: 0, skipped: 1 });
  });

  it('dentro do próprio arquivo, conteúdo repetido com ids diferentes entra uma vez só', () => {
    const a = ep({ startAt: '2026-12-01T10:00' });
    expect(planMerge([], [a, { ...a, id: 'dup' }]).summary).toEqual({ added: 1, updated: 0, skipped: 1 });
  });

  it('substituir preserva a data do último backup local', () => {
    const plan = planReplace([], { theme: 'dark', lastBackupAt: null }, { theme: 'light', lastBackupAt: '2026-12-01T00:00:00.000Z' });
    expect(plan.settings).toEqual({ theme: 'dark', lastBackupAt: '2026-12-01T00:00:00.000Z' });
  });
});
