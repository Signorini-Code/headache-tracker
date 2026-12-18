/**
 * QA — persistência e falhas de armazenamento (IndexedDB simulado com fake-indexeddb).
 */
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildBackup, serializeBackup } from '../../src/backup/export';
import { planMerge, planReplace } from '../../src/backup/merge';
import { parseBackupText } from '../../src/backup/validate';
import { canEndNow, END_TOO_LATE_MESSAGE } from '../../src/domain/episode';
import type { Episode } from '../../src/domain/types';
import { EndTooLateError } from '../../src/state/store';
import { DB_NAME, StorageError } from '../../src/storage/db';
import { Repository, ValidationError } from '../../src/storage/repo';
import { makeEpisodes } from '../fixtures/synthetic.mjs';
import { qaEp } from './qa-helpers';

const NOW = new Date(2026, 11, 17, 12, 0);
let factory: IDBFactory;

beforeEach(() => {
  factory = new IDBFactory();
});
afterEach(() => {
  vi.restoreAllMocks();
});

const ids = async (repo: Repository) => (await repo.loadEpisodes()).episodes.map((e) => e.id).sort();

describe('QA · persistência', () => {
  it('dados sobrevivem a fechar/reabrir; bancos (contextos) diferentes não se enxergam', async () => {
    const r1 = await Repository.open(factory);
    for (const e of makeEpisodes(20, { seed: 4, now: NOW }) as Episode[]) await r1.saveEpisode(e);
    r1.close();
    const r2 = await Repository.open(factory);
    expect((await r2.loadEpisodes()).episodes).toHaveLength(20);
    const other = await Repository.open(new IDBFactory()); // "novo contexto/aparelho"
    expect((await other.loadEpisodes()).episodes).toHaveLength(0);
    r2.close();
    other.close();
  });

  it('editar mantém createdAt e atualiza updatedAt; excluir id inexistente não quebra', async () => {
    const repo = await Repository.open(factory);
    const e = qaEp({ startAt: '2026-12-10T10:00', createdAt: '2026-12-10T13:00:00.000Z' });
    await repo.saveEpisode(e, new Date('2026-12-10T13:00:00Z'));
    const edited = await repo.saveEpisode({ ...e, notes: 'editado' }, new Date('2026-12-11T09:00:00Z'));
    expect(edited.createdAt).toBe('2026-12-10T13:00:00.000Z');
    expect(edited.updatedAt).toBe('2026-12-11T09:00:00.000Z');
    await expect(repo.deleteEpisode('nao-existe')).resolves.toBeUndefined();
    repo.close();
  });

  it('2.000 registros: importação atômica e leitura em menos de 3 s', async () => {
    const repo = await Repository.open(factory);
    const list = makeEpisodes(2000, { seed: 12, now: NOW, days: 730 }) as Episode[];
    const t0 = performance.now();
    await repo.applyImport(planMerge([], list).plan);
    const loaded = await repo.loadEpisodes();
    expect(loaded.episodes).toHaveLength(2000);
    expect(performance.now() - t0).toBeLessThan(3000);
    repo.close();
  });

  it('exportar → importar (substituir) → exportar produz o mesmo conteúdo', async () => {
    const repo = await Repository.open(factory);
    const list = makeEpisodes(50, { seed: 13, now: NOW }) as Episode[];
    await repo.applyImport(planMerge([], list).plan);
    const out1 = buildBackup((await repo.loadEpisodes()).episodes, await repo.getSettings(), NOW);
    const parsed = parseBackupText(serializeBackup(out1));
    if (!parsed.ok) throw new Error(parsed.title);
    const other = await Repository.open(new IDBFactory());
    await other.applyImport(planReplace(parsed.value.episodes, parsed.value.settings, await other.getSettings()));
    const out2 = buildBackup((await other.loadEpisodes()).episodes, await other.getSettings(), NOW);
    expect(out2.episodes).toEqual(out1.episodes);
    repo.close();
    other.close();
  });
});

describe('QA · falhas de armazenamento', () => {
  it('IndexedDB indisponível (open lança SecurityError, como em modo privado antigo)', async () => {
    const broken = { open: () => { throw new DOMException('negado', 'SecurityError'); } } as unknown as IDBFactory;
    const err = await Repository.open(broken).catch((e) => e);
    expect(err).toBeInstanceOf(StorageError);
    expect(err.code).toBe('unavailable');
  });

  it('banco criado por versão mais nova do app → erro "version" com mensagem clara', async () => {
    await new Promise<void>((resolve) => {
      const req = factory.open(DB_NAME, 7);
      req.onupgradeneeded = () => req.result.createObjectStore('episodes', { keyPath: 'id' });
      req.onsuccess = () => {
        req.result.close();
        resolve();
      };
    });
    const err = await Repository.open(factory).catch((e) => e);
    expect(err).toBeInstanceOf(StorageError);
    expect(err.code).toBe('version');
    expect(err.message).toMatch(/versão mais nova/);
  });

  it('sem espaço (QuotaExceededError) ao salvar → erro "quota" e nada gravado', async () => {
    const repo = await Repository.open(factory);
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
      throw new DOMException('cheio', 'QuotaExceededError');
    });
    const err = await repo.saveEpisode(qaEp({ startAt: '2026-12-10T10:00' })).catch((e) => e);
    expect(err).toBeInstanceOf(StorageError);
    expect(err.code).toBe('quota');
    expect(err.message).toBe('Sem espaço de armazenamento no aparelho.');
    vi.restoreAllMocks();
    expect(await ids(repo)).toEqual([]);
    repo.close();
  });

  it('transação abortada no meio de uma substituição (após o clear) → banco intacto', async () => {
    const repo = await Repository.open(factory);
    const original = makeEpisodes(30, { seed: 14, now: NOW }) as Episode[];
    await repo.applyImport(planMerge([], original).plan);
    await repo.saveSettings({ theme: 'dark', lastBackupAt: null });
    const before = await ids(repo);

    const realPut = IDBObjectStore.prototype.put;
    let calls = 0;
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args: Parameters<IDBObjectStore['put']>) {
      calls++;
      if (calls === 15) this.transaction.abort(); // aborta no meio do laço
      return realPut.apply(this, args);
    });
    const incoming = makeEpisodes(40, { seed: 15, now: NOW }) as Episode[];
    const err = await repo.applyImport(planReplace(incoming, { theme: 'light', lastBackupAt: null }, await repo.getSettings())).catch((e) => e);
    vi.restoreAllMocks();
    expect(err).toBeInstanceOf(StorageError);
    expect(await ids(repo)).toEqual(before);
    expect((await repo.getSettings()).theme).toBe('dark');
    repo.close();
  });

  it('transação abortada no meio de uma mesclagem → nenhum registro novo', async () => {
    const repo = await Repository.open(factory);
    await repo.applyImport(planMerge([], makeEpisodes(5, { seed: 16, now: NOW }) as Episode[]).plan);
    const before = await ids(repo);
    const realPut = IDBObjectStore.prototype.put;
    let calls = 0;
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args: Parameters<IDBObjectStore['put']>) {
      if (++calls === 3) throw new DOMException('falhou', 'UnknownError');
      return realPut.apply(this, args);
    });
    await expect(repo.applyImport(planMerge([], makeEpisodes(10, { seed: 17, now: NOW }) as Episode[]).plan)).rejects.toBeInstanceOf(StorageError);
    vi.restoreAllMocks();
    expect(await ids(repo)).toEqual(before);
    repo.close();
  });

  it('banco fechado por outra aba (versionchange) → operações falham com StorageError, sem travar', async () => {
    const repo = await Repository.open(factory);
    repo.close();
    await expect(repo.saveEpisode(qaEp({ startAt: '2026-12-10T10:00' }))).rejects.toBeInstanceOf(StorageError);
    await expect(repo.loadEpisodes()).rejects.toBeInstanceOf(StorageError);
  });

  it('registro inválido nunca chega ao banco (ValidationError antes da transação)', async () => {
    const repo = await Repository.open(factory);
    const spy = vi.spyOn(IDBObjectStore.prototype, 'put');
    await expect(repo.saveEpisode({ ...qaEp({ startAt: '2026-02-31T10:00' }) })).rejects.toBeInstanceOf(ValidationError);
    expect(spy).not.toHaveBeenCalled();
    repo.close();
  });

  // QA-02 — antes, "A dor passou" numa crise em andamento havia mais de 14 dias tentava gravar
  // término = agora, a validação recusava e a pessoa recebia uma mensagem técnica sem saída.
  // A expectativa original deste teste ("deve ser possível gravar término = agora com 20 dias")
  // contrariava a decisão do CONSOLIDATED.md: o limite de 14 dias NÃO foi afrouxado. O teste agora
  // verifica o comportamento decidido: o término "agora" é barrado ANTES de gravar, com mensagem
  // clara que aponta a saída (Editar), e a crise pode ser encerrada informando o término real ou
  // "Não sei" (sem término).
  it('QA-02: crise "em andamento" iniciada há 20 dias: término "agora" barrado com mensagem clara e com saída', async () => {
    const repo = await Repository.open(factory);
    const e = await repo.saveEpisode(qaEp({ startAt: '2026-11-27T08:00', ongoing: true }), NOW);
    expect(canEndNow(e, NOW)).toBe(false);
    expect(canEndNow(e, new Date(2026, 11, 11, 8, 0))).toBe(true); // exatamente 14 dias
    expect(canEndNow(e, new Date(2026, 11, 11, 8, 1))).toBe(false);
    // a validação de 14 dias continua valendo no armazenamento
    await expect(repo.saveEpisode({ ...e, ongoing: false, endAt: '2026-12-17T12:00' }, NOW)).rejects.toBeInstanceOf(ValidationError);
    // a mensagem mostrada diz o que aconteceu e o que fazer
    const err = new EndTooLateError();
    expect(err.message).toBe(END_TOO_LATE_MESSAGE);
    expect(err.message).toMatch(/mais de 14 dias.*Toque em Editar para informar quando a dor passou/);
    // saídas: término real dentro do limite, ou "Não sei" (endAt null, ongoing false)
    const real = await repo.saveEpisode({ ...e, ongoing: false, endAt: '2026-11-27T20:00' }, NOW);
    expect(real.endAt).toBe('2026-11-27T20:00');
    const unknown = await repo.saveEpisode({ ...real, ongoing: false, endAt: null }, NOW);
    expect(unknown.ongoing).toBe(false);
    expect(unknown.endAt).toBeNull();
    repo.close();
  });
});
