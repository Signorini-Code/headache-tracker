/**
 * QA — arquivos de backup: corrompidos, truncados, vazios, gigantes, com BOM, não-JSON,
 * versões antigas/novas do esquema, chaves maliciosas e mesclagem (inclusive backups duplicados).
 */
import { describe, expect, it } from 'vitest';
import { backupByteLength, buildBackup, exceedsImportLimit, serializeBackup } from '../../src/backup/export';
import { MAX_BACKUP_BYTES, MAX_BACKUP_MB, MAX_EPISODES } from '../../src/backup/format';
import { planMerge, planReplace } from '../../src/backup/merge';
import { parseBackupData, parseBackupText } from '../../src/backup/validate';
import type { Episode } from '../../src/domain/types';
import { makeBackup, makeEpisodes } from '../fixtures/synthetic.mjs';
import { qaEp } from './qa-helpers';

const NOW = new Date(2026, 11, 17, 12, 0);
const eps = (n: number, seed = 1) => makeEpisodes(n, { seed, now: NOW }) as Episode[];
const text = (o: unknown) => JSON.stringify(o);
const title = (t: string) => {
  const r = parseBackupText(t);
  return r.ok ? 'OK' : r.title;
};

describe('QA · arquivos corrompidos, truncados, vazios e não-JSON', () => {
  const good = serializeBackup(buildBackup(eps(5), { theme: 'dark', lastBackupAt: null }, NOW));

  it('arquivo vazio', () => expect(title('')).toBe('O arquivo está vazio.'));
  it('só espaços / só BOM', () => {
    expect(title('   \n ')).toBe('O arquivo não é um JSON válido.');
    expect(title('﻿')).toBe('O arquivo não é um JSON válido.');
  });
  it.each([0.1, 0.5, 0.9, 0.999])('backup truncado em %s do tamanho é rejeitado', (f) => {
    expect(title(good.slice(0, Math.floor(good.length * f)))).toBe('O arquivo não é um JSON válido.');
  });
  it('lixo binário (cabeçalho PNG) e texto qualquer', () => {
    expect(title('\x89PNG\r\n\x1a\n\0\0\0IHDR')).toBe('O arquivo não é um JSON válido.');
    expect(title('Olá, isto é um texto')).toBe('O arquivo não é um JSON válido.');
    expect(title('<html><script>alert(1)</script></html>')).toBe('O arquivo não é um JSON válido.');
  });
  it.each(['null', '42', '"texto"', 'true', '[]', '[{"format":"headache-tracker-backup"}]', '{}'])(
    'JSON válido mas não é backup: %s',
    (t) => expect(title(t)).toBe('Este arquivo não é um backup do Headache Tracker.'),
  );
  it('JSON profundamente aninhado não derruba o app', () => {
    const deep = '['.repeat(200_000) + ']'.repeat(200_000);
    expect(['O arquivo não é um JSON válido.', 'Este arquivo não é um backup do Headache Tracker.']).toContain(title(deep));
  });
  it('BOM UTF-8 no início é aceito', () => expect(title(`﻿${good}`)).toBe('OK'));
  it('BOM duplicado é rejeitado sem travar', () => expect(title(`﻿﻿${good}`)).toBe('O arquivo não é um JSON válido.'));
  // QA-05: o limite passou de 10 para 30 MB; o teste usa a constante e continua valendo.
  it('arquivo acima do limite (30 MB) é rejeitado antes do JSON.parse', () => {
    expect(MAX_BACKUP_MB).toBe(30);
    const big = `{"format":"headache-tracker-backup","pad":"${'x'.repeat(MAX_BACKUP_BYTES)}"}`;
    expect(title(big)).toBe('O arquivo é grande demais para ser um backup deste app (limite de 30 MB).');
  });
  // SEC-05: o limite de registros passou de 50.000 para 20.000 (antes este teste usava 50.001).
  it('arquivo com 20.001 registros é rejeitado', () => {
    expect(MAX_EPISODES).toBe(20_000);
    const r = parseBackupData({ ...makeBackup([]), episodes: new Array(20_001).fill({}) });
    expect(r.ok ? 'OK' : r.title).toBe('O backup tem registros demais.');
  });
  it('arquivo com exatamente 20.000 registros passa do limite de contagem (e segue para a validação)', () => {
    const r = parseBackupData({ ...makeBackup([]), episodes: new Array(20_000).fill({}) });
    expect(r.ok ? 'OK' : r.title).toBe('O backup tem registros inválidos. Nada foi importado.');
  });
  it('arquivo válido mas sem episódios é aceito (0 registros)', () => {
    const r = parseBackupText(text(makeBackup([])));
    expect(r.ok && r.value.episodes.length).toBe(0);
  });
});

describe('QA · versões do esquema', () => {
  it.each([
    [0, 'A versão deste backup não é mais suportada.'],
    [-1, 'A versão deste backup não é mais suportada.'],
    [2, 'Este backup foi criado por uma versão mais nova do app.'],
    [999, 'Este backup foi criado por uma versão mais nova do app.'],
    ['1', 'O backup não informa a versão do formato.'],
    [1.5, 'O backup não informa a versão do formato.'],
    [null, 'O backup não informa a versão do formato.'],
  ])('schemaVersion %j → %s', (v, msg) => {
    expect(title(text({ ...makeBackup(eps(2)), schemaVersion: v }))).toBe(msg);
  });
  it('schemaVersion 1.0 (escrito como 1.0) é aceito', () => {
    expect(title(text(makeBackup(eps(2))).replace('"schemaVersion":1', '"schemaVersion":1.0'))).toBe('OK');
  });
  it('campos informativos ausentes (app, description, episodeCount, settings) não impedem a importação', () => {
    const { app: _a, description: _d, episodeCount: _c, settings: _s, ...min } = makeBackup(eps(3));
    const r = parseBackupText(text(min));
    expect(r.ok && r.value.settings).toBeNull();
  });
  it('episodeCount divergente é ignorado (usa o tamanho real)', () => {
    const r = parseBackupText(text({ ...makeBackup(eps(3)), episodeCount: 999 }));
    expect(r.ok && r.value.episodes.length).toBe(3);
  });
  it('exportedAt ausente ou inválido', () => {
    expect(title(text({ ...makeBackup(eps(1)), exportedAt: undefined }))).toBe('O backup está incompleto.');
    expect(title(text({ ...makeBackup(eps(1)), exportedAt: '17/12/2026' }))).toBe('O backup está incompleto.');
  });
});

describe('QA · chaves maliciosas no backup', () => {
  it('__proto__ no topo não injeta "episodes" nem polui Object.prototype', () => {
    const t =
      '{"format":"headache-tracker-backup","schemaVersion":1,"exportedAt":"2026-12-17T10:00:00Z",' +
      '"__proto__":{"episodes":[],"polluted":1},"constructor":{"prototype":{"polluted":2}}}';
    expect(title(t)).toBe('O backup está incompleto.');
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
  it('__proto__ em settings não muda o tema nem polui', () => {
    const t = text(makeBackup(eps(1))).replace('"settings":{"theme":"system"}', '"settings":{"__proto__":{"theme":"dark"}}');
    const r = parseBackupText(t);
    expect(r.ok && r.value.settings?.theme).toBe('system');
    expect(({} as Record<string, unknown>).theme).toBeUndefined();
  });
  it('lista de erros é limitada e indica o registro (arquivo com 500 registros inválidos)', () => {
    const bad = eps(500).map((e) => ({ ...e, intensity: 99 }));
    const r = parseBackupText(text(makeBackup(bad)));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors.length).toBeLessThanOrEqual(9);
    expect(r.errors[0]).toMatch(/^Registro 1: o campo "intensity"/);
    expect(r.errors.at(-1)).toMatch(/e mais 492 problema/);
  });
});

describe('QA · mesclagem e backups duplicados', () => {
  it('importar o MESMO backup 3 vezes: só a primeira adiciona', () => {
    const file = eps(40, 3);
    let local: Episode[] = [];
    for (let i = 0; i < 3; i++) {
      const parsed = parseBackupText(text(makeBackup(file)));
      if (!parsed.ok) throw new Error(parsed.title);
      const { plan, summary } = planMerge(local, parsed.value.episodes);
      if (i === 0) expect(summary).toEqual({ added: 40, updated: 0, skipped: 0 });
      else expect(summary).toEqual({ added: 0, updated: 0, skipped: 40 });
      const map = new Map(local.map((e) => [e.id, e]));
      for (const e of plan.put) map.set(e.id, e);
      local = [...map.values()];
    }
    expect(local).toHaveLength(40);
  });

  it('dois backups de aparelhos diferentes com a mesma crise (ids distintos) não duplicam', () => {
    const a = eps(10, 5);
    const b = a.map((e, i) => ({ ...e, id: `outro-aparelho-${i}`, notes: e.notes.toUpperCase() + '  ' }));
    const { summary } = planMerge(a, b);
    expect(summary).toEqual({ added: 0, updated: 0, skipped: 10 });
  });

  it('o mesmo backup duplicado DENTRO do arquivo (lista concatenada com outros ids) entra uma vez', () => {
    const a = eps(6, 8);
    const doubled = [...a, ...a.map((e) => ({ ...e, id: `${e.id}-copia` }))];
    const parsed = parseBackupText(text(makeBackup(doubled)));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(planMerge([], parsed.value.episodes).summary).toEqual({ added: 6, updated: 0, skipped: 6 });
  });

  it('mesmo id: versão local mais nova vence; versão do arquivo mais nova atualiza', () => {
    const local = qaEp({ startAt: '2026-12-10T10:00', intensity: 4, updatedAt: '2026-12-12T10:00:00.000Z' });
    const older = { ...local, intensity: 9, updatedAt: '2026-12-11T10:00:00.000Z' };
    const newer = { ...local, intensity: 9, updatedAt: '2026-12-13T10:00:00.000Z' };
    expect(planMerge([local], [older]).summary).toEqual({ added: 0, updated: 0, skipped: 1 });
    expect(planMerge([local], [newer]).summary).toEqual({ added: 0, updated: 1, skipped: 0 });
  });

  it('substituir com backup vazio zera os dados e preserva a data do último backup', () => {
    const plan = planReplace([], { theme: 'light', lastBackupAt: null }, { theme: 'dark', lastBackupAt: '2026-12-01T10:00:00.000Z' });
    expect(plan).toEqual({ mode: 'replace', put: [], settings: { theme: 'light', lastBackupAt: '2026-12-01T10:00:00.000Z' } });
  });

  it('desempenho: validar e planejar a mesclagem de 2.000 + 2.000 registros < 1,5 s', () => {
    const local = eps(2000, 21);
    const incoming = eps(2000, 22);
    const t0 = performance.now();
    const parsed = parseBackupText(serializeBackup(buildBackup(incoming, { theme: 'system', lastBackupAt: null }, NOW)));
    if (!parsed.ok) throw new Error(parsed.title);
    const { summary } = planMerge(local, parsed.value.episodes);
    expect(performance.now() - t0).toBeLessThan(1500);
    expect(summary.added + summary.skipped).toBe(2000);
  });

  // QA-08 — antes, a comparação de updatedAt era feita como TEXTO. Com fuso explícito (permitido
  // pelo validador) ou sem milissegundos, a versão mais ANTIGA podia sobrescrever a mais nova.
  // Agora a comparação é por instante (Date.parse).
  it('QA-08: updatedAt com fuso "+05:00" mais antigo NÃO deve sobrescrever a versão local mais nova', () => {
    const local = qaEp({ startAt: '2026-12-10T10:00', intensity: 4, updatedAt: '2026-12-12T10:00:00.000Z' });
    // 12:00+05:00 = 07:00Z → mais antigo que o local (10:00Z), mas "maior" como texto
    const incoming = { ...local, intensity: 9, updatedAt: '2026-12-12T12:00:00+05:00' };
    expect(planMerge([local], [incoming]).summary.updated).toBe(0);
    // 16:00+05:00 = 11:00Z é mais novo que 10:00Z: atualiza
    const newer = { ...local, intensity: 9, updatedAt: '2026-12-12T16:00:00+05:00' };
    expect(planMerge([local], [newer]).summary.updated).toBe(1);
    // mesmo instante escrito sem milissegundos ("10:00:00Z" é menor como texto que "10:00:00.000Z"): não atualiza
    const same = { ...local, intensity: 9, updatedAt: '2026-12-12T10:00:00Z' };
    expect(planMerge([local], [same]).summary.updated).toBe(0);
  });

  // QA-05 — antes, o app exportava um backup que ele mesmo recusava importar: ~1.700 registros
  // com textos longos passavam de 10 MB. O limite de importação passou a 30 MB e, se um backup
  // ainda assim passar do limite, a tela de exportação avisa (exceedsImportLimit).
  it('QA-05: todo backup exportado pelo app deve poder ser reimportado', () => {
    const long = (n: number, c: string) => c.repeat(n);
    const heavy = eps(1800, 30).map((e) => ({
      ...e,
      notes: long(2000, 'ã'),
      food: { ...e.food, description: long(1000, 'é') },
      locations: [...e.locations.filter((l) => l !== 'other'), 'other' as const],
      locationOther: long(200, 'ô'),
    }));
    const content = serializeBackup(buildBackup(heavy, { theme: 'system', lastBackupAt: null }, NOW));
    const bytes = new TextEncoder().encode(content).length;
    expect(bytes, `backup exportado com ${(bytes / 1048576).toFixed(1)} MB`).toBeLessThanOrEqual(MAX_BACKUP_BYTES);
    expect(parseBackupText(content).ok).toBe(true);
    expect(exceedsImportLimit(content)).toBe(false);
  });

  it('QA-05: a exportação detecta um backup acima do limite de importação (para avisar)', () => {
    expect(exceedsImportLimit('x'.repeat(MAX_BACKUP_BYTES))).toBe(false);
    expect(exceedsImportLimit('x'.repeat(MAX_BACKUP_BYTES + 1))).toBe(true);
    // bytes UTF-8, não caracteres: "ã" ocupa 2 bytes
    expect(backupByteLength('ã')).toBe(2);
    expect(exceedsImportLimit('ã'.repeat(MAX_BACKUP_BYTES / 2 + 1))).toBe(true);
  });
});

describe('QA-04 · registros no futuro na importação', () => {
  // Antes, a importação aceitava início no futuro (o formulário recusa) e o Início se confundia.
  const at = new Date(2026, 11, 17, 12, 0);
  const parse = (e: Episode) => parseBackupData(makeBackup([e]), undefined, undefined, at);

  it('início mais de 2 dias à frente do relógio do aparelho é recusado com mensagem', () => {
    const r = parse(qaEp({ startAt: '2026-12-20T09:00' }));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.title).toBe('O backup tem registros inválidos. Nada foi importado.');
      expect(r.errors[0]).toBe('Registro 1: o campo "startAt" está no futuro (2026-12-20T09:00). Confira a data e o relógio do aparelho.');
    }
  });

  it('término mais de 2 dias à frente também é recusado', () => {
    const r = parse(qaEp({ startAt: '2026-12-17T10:00', endAt: '2026-12-25T10:00' }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatch(/"endAt" está no futuro/);
  });

  it('até 2 dias à frente é tolerado (backup feito em outro fuso)', () => {
    expect(parse(qaEp({ startAt: '2026-12-19T12:00' })).ok).toBe(true);
    expect(parse(qaEp({ startAt: '2026-12-19T12:01' })).ok).toBe(false);
  });
});
