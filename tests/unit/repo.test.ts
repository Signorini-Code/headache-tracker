import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { planMerge, planReplace } from '../../src/backup/merge';
import type { Episode } from '../../src/domain/types';
import { Repository, ValidationError } from '../../src/storage/repo';
import { makeEpisodes } from '../fixtures/synthetic.mjs';
import { ep, NOW } from './helpers';

let factory: IDBFactory;

beforeEach(() => {
  factory = new IDBFactory(); // banco limpo a cada teste
});

describe('repositório (IndexedDB)', () => {
  it('cria, lê, atualiza e exclui', async () => {
    const repo = await Repository.open(factory);
    const e = ep({ startAt: '2026-12-10T08:00', endAt: '2026-12-10T09:00' });
    const saved = await repo.saveEpisode(e, NOW);
    expect(saved.updatedAt).toBe(NOW.toISOString());
    expect((await repo.loadEpisodes()).episodes).toHaveLength(1);

    await repo.saveEpisode({ ...saved, intensity: 9 });
    expect((await repo.getEpisode(e.id))?.intensity).toBe(9);
    expect((await repo.loadEpisodes()).episodes).toHaveLength(1);

    await repo.deleteEpisode(e.id);
    expect(await repo.getEpisode(e.id)).toBeNull();
    repo.close();
  });

  it('dados persistem depois de fechar e reabrir o banco', async () => {
    const r1 = await Repository.open(factory);
    await r1.saveEpisode(ep({ startAt: '2026-12-10T08:00' }));
    await r1.saveSettings({ theme: 'dark', lastBackupAt: null });
    r1.close();
    const r2 = await Repository.open(factory);
    expect((await r2.loadEpisodes()).episodes).toHaveLength(1);
    expect((await r2.getSettings()).theme).toBe('dark');
    r2.close();
  });

  it('recusa gravar dado inválido', async () => {
    const repo = await Repository.open(factory);
    const bad = { ...ep({ startAt: '2026-12-10T08:00' }), intensity: 42 };
    await expect(repo.saveEpisode(bad)).rejects.toBeInstanceOf(ValidationError);
    expect((await repo.loadEpisodes()).episodes).toHaveLength(0);
    repo.close();
  });

  it('ignora (sem apagar) registros corrompidos no banco', async () => {
    const repo = await Repository.open(factory);
    await repo.saveEpisode(ep({ startAt: '2026-12-10T08:00' }));
    // grava um registro inválido "por fora" da validação
    await new Promise<void>((resolve, reject) => {
      const req = factory.open('headache-tracker');
      req.onsuccess = () => {
        const tx = req.result.transaction('episodes', 'readwrite');
        tx.objectStore('episodes').put({ id: 'quebrado', startAt: 'x' });
        tx.oncomplete = () => {
          req.result.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
    });
    const res = await repo.loadEpisodes();
    expect(res.episodes).toHaveLength(1);
    expect(res.skipped).toBe(1);
    repo.close();
  });

  it('importação mesclada grava tudo numa transação', async () => {
    const repo = await Repository.open(factory);
    const local = makeEpisodes(5, { seed: 1, now: NOW }) as Episode[];
    for (const e of local) await repo.saveEpisode(e);
    const current = (await repo.loadEpisodes()).episodes;
    const incoming = makeEpisodes(12, { seed: 1, now: NOW }) as Episode[];
    const { plan, summary } = planMerge(current, incoming);
    expect(summary.added).toBe(7);
    await repo.applyImport(plan);
    expect((await repo.loadEpisodes()).episodes).toHaveLength(12);
    repo.close();
  });

  it('substituição troca tudo e aplica ajustes do backup', async () => {
    const repo = await Repository.open(factory);
    for (const e of makeEpisodes(4, { seed: 3, now: NOW }) as Episode[]) await repo.saveEpisode(e);
    const incoming = makeEpisodes(2, { seed: 99, now: NOW }) as Episode[];
    await repo.applyImport(planReplace(incoming, { theme: 'light', lastBackupAt: null }, await repo.getSettings()));
    const after = (await repo.loadEpisodes()).episodes.map((e) => e.id).sort();
    expect(after).toEqual(incoming.map((e) => e.id).sort());
    expect((await repo.getSettings()).theme).toBe('light');
    repo.close();
  });

  it('falha no meio da importação NÃO deixa o banco parcialmente alterado', async () => {
    const repo = await Repository.open(factory);
    const original = makeEpisodes(6, { seed: 5, now: NOW }) as Episode[];
    for (const e of original) await repo.saveEpisode(e);
    const before = (await repo.loadEpisodes()).episodes;

    const incoming = makeEpisodes(10, { seed: 6, now: NOW }) as Episode[];
    // O 6º item não tem chave (id) → o IndexedDB lança erro no meio do laço de escrita.
    const broken = [...incoming.slice(0, 5), { ...incoming[5], id: undefined } as unknown as Episode, ...incoming.slice(6)];

    await expect(repo.applyImport({ mode: 'replace', put: broken, settings: { theme: 'dark', lastBackupAt: null } })).rejects.toThrow();
    const after = (await repo.loadEpisodes()).episodes;
    expect(after.map((e) => e.id).sort()).toEqual(before.map((e) => e.id).sort());
    expect((await repo.getSettings()).theme).toBe('system');

    await expect(repo.applyImport({ mode: 'merge', put: broken, settings: null })).rejects.toThrow();
    expect((await repo.loadEpisodes()).episodes).toHaveLength(6);
    repo.close();
  });

  it('apagar tudo remove episódios e ajustes', async () => {
    const repo = await Repository.open(factory);
    await repo.saveEpisode(ep({ startAt: '2026-12-10T08:00' }));
    await repo.saveSettings({ theme: 'dark', lastBackupAt: null });
    await repo.clearAll();
    expect((await repo.loadEpisodes()).episodes).toHaveLength(0);
    expect((await repo.getSettings()).theme).toBe('system');
    repo.close();
  });

  it('erro claro quando o IndexedDB não existe', async () => {
    await expect(Repository.open(null as unknown as IDBFactory)).rejects.toThrow(/armazenamento local/);
  });
});
