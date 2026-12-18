/**
 * Regressões das correções do Agente 4 (docs/reports/FIXES_REPORT.md) que podem ser verificadas
 * sem navegador. As partes de interface têm E2E em tests/qa/fixes-regression.spec.ts.
 * Dados 100% sintéticos.
 */
import { describe, expect, it } from 'vitest';
import {
  addDays,
  daysInMonth,
  formatElapsed,
  formatLongDate,
  minutesAgoLocal,
  naiveTime,
  nextMonthStart,
  weekdayOf,
} from '../../src/domain/datetime';
import { canEndNow, checkEpisodeForSave, END_TOO_LATE_MESSAGE } from '../../src/domain/episode';
import { buildInsights, INSIGHT_GROUP_LABELS } from '../../src/domain/insights';
import { SW_POLICY, SW_URL, swScriptUrl } from '../../src/pwa/register';
import { cleanText, parseEpisode } from '../../src/domain/validation';
import { EndTooLateError } from '../../src/state/store';
import { StorageError, ValidationError } from '../../src/storage/repo';
import { classifyMove, isTap, TAP_SLOP_PX, valueAtX } from '../../src/ui/components/scaleGesture';
import { draftFrom, endAtFor, endDateFor, resolve, snapshot, type Draft } from '../../src/ui/episodeDraft';
import { saveErrorMessage } from '../../src/ui/errors';
import { clearLocalPreferences } from '../../src/ui/platform';
import { ep, NOW } from './helpers';

const patch = (d: Draft, p: Partial<Draft>): Draft => ({ ...d, ...p });

describe('QA-01 / UX-04 · término no formulário', () => {
  it('registro retroativo: a data do término acompanha a data do início até ser editada', () => {
    let d = draftFrom(null, NOW);
    d = patch(d, { intensity: 6, startMode: 'custom', startDate: '2026-12-10', startTime: '14:00' });
    d = patch(d, { ongoing: false, endMode: 'custom', endTime: '16:30' });
    expect(endDateFor(d, NOW)).toBe('2026-12-10');
    expect(resolve(d, NOW).endAt).toBe('2026-12-10T16:30');
    // mudar a data do início leva junto a do término
    d = patch(d, { startDate: '2026-12-08' });
    expect(resolve(d, NOW).endAt).toBe('2026-12-08T16:30');
    // depois de editada à mão, a data do término fica como a pessoa escolheu
    d = patch(d, { endDate: '2026-12-09', endDateEdited: true });
    d = patch(d, { startDate: '2026-12-05' });
    expect(resolve(d, NOW).endAt).toBe('2026-12-09T16:30');
  });

  it('hora do término antes da hora do início = dia seguinte (23:00 → 01:00)', () => {
    const d = patch(draftFrom(null, NOW), {
      intensity: 5,
      startMode: 'custom',
      startDate: '2026-12-10',
      startTime: '23:00',
      ongoing: false,
      endMode: 'custom',
      endTime: '01:00',
    });
    expect(resolve(d, NOW).endAt).toBe('2026-12-11T01:00');
    expect(checkEpisodeForSave(resolve(d, NOW), NOW)).toEqual([]);
  });

  it('"Não sei": já passou, sem término informado (endAt null, ongoing false)', () => {
    const d = patch(draftFrom(null, NOW), { intensity: 4, ongoing: false, endMode: 'unknown' });
    const e = resolve(d, NOW);
    expect(e.ongoing).toBe(false);
    expect(e.endAt).toBeNull();
    expect(checkEpisodeForSave(e, NOW)).toEqual([]);
    expect(parseEpisode(JSON.parse(JSON.stringify(e))).ok).toBe(true);
  });

  it('editar um registro sem término abre em "Não sei" e salva sem inventar término', () => {
    const old = ep({ startAt: '2026-11-01T10:00', endAt: null, ongoing: false, intensity: 7 });
    const d = draftFrom(old, NOW);
    expect(d.ongoing).toBe(false);
    expect(d.endMode).toBe('unknown');
    // só muda a intensidade
    const saved = resolve(patch(d, { intensity: 8 }), NOW);
    expect(saved.endAt).toBeNull();
    expect(saved.ongoing).toBe(false);
    expect(checkEpisodeForSave(saved, NOW)).toEqual([]); // antes: erro de 14 dias
  });

  it('editar um registro com término mantém as datas gravadas', () => {
    const old = ep({ startAt: '2026-12-01T22:00', endAt: '2026-12-02T03:00' });
    const d = draftFrom(old, NOW);
    expect(d.endMode).toBe('custom');
    expect(resolve(d, NOW).endAt).toBe('2026-12-02T03:00');
    expect(snapshot(d)).toBe(snapshot(draftFrom(old, NOW)));
  });

  it('crise em andamento há mais de 14 dias: o rascunho não oferece "Passou agora"', () => {
    const stale = ep({ startAt: '2026-11-20T08:00', ongoing: true });
    const d = draftFrom(stale, NOW);
    expect(d.ongoing).toBe(true);
    expect(d.endMode).toBe('unknown');
    const finishing = draftFrom(stale, NOW, true);
    expect(finishing.ongoing).toBe(false);
    expect(endAtFor(finishing, NOW)).toBeNull();
    // crise recente em andamento: "Passou agora" continua o padrão
    expect(draftFrom(ep({ startAt: '2026-12-17T08:00', ongoing: true }), NOW).endMode).toBe('now');
  });

  it('atalho "Há 2 horas" resolve no instante do clique', () => {
    const d = patch(draftFrom(null, NOW), { intensity: 3, startMode: 'h2' });
    expect(resolve(d, NOW).startAt).toBe('2026-12-17T10:00');
    expect(resolve(d, new Date(2026, 11, 17, 1, 30)).startAt).toBe('2026-12-16T23:30');
  });
});

describe('QA-02 · "A dor passou" depois de 14 dias', () => {
  it('canEndNow respeita o limite de 14 dias', () => {
    expect(canEndNow({ startAt: '2026-12-03T12:00' }, NOW)).toBe(true);
    expect(canEndNow({ startAt: '2026-12-03T11:59' }, NOW)).toBe(false);
  });

  it('mensagens de erro de salvar são claras e sem nomes internos de campos', () => {
    expect(saveErrorMessage(new EndTooLateError())).toBe(END_TOO_LATE_MESSAGE);
    expect(saveErrorMessage(new ValidationError(['Registro: o campo "endAt" passa de 14 dias.']))).not.toMatch(/endAt/);
    expect(saveErrorMessage(new StorageError('Sem espaço de armazenamento no aparelho.', 'quota'))).toBe(
      'Não foi possível salvar. Sem espaço de armazenamento no aparelho.',
    );
  });
});

describe('UX-01 · gesto de toque na régua', () => {
  it('movimento pequeno ainda é toque; vertical vira rolagem; horizontal claro vira arraste', () => {
    expect(classifyMove(3, 4)).toBe('pending');
    expect(classifyMove(0, TAP_SLOP_PX + 1)).toBe('scroll');
    expect(classifyMove(TAP_SLOP_PX + 1, 2)).toBe('drag');
    expect(classifyMove(15, 15)).toBe('scroll'); // diagonal: na dúvida, é rolagem
    expect(classifyMove(-30, 10)).toBe('drag');
  });

  it('só um toque curto e quase parado escolhe o valor', () => {
    expect(isTap('pending', 2, 3, 120)).toBe(true);
    expect(isTap('pending', 2, 3, 5000)).toBe(false);
    expect(isTap('scroll', 0, 40, 200)).toBe(false);
    expect(isTap('drag', 40, 0, 200)).toBe(false);
  });

  it('posição horizontal vira valor de 0 a 10', () => {
    expect(valueAtX(0, 0, 330)).toBe(0);
    expect(valueAtX(29, 0, 330)).toBe(0);
    expect(valueAtX(31, 0, 330)).toBe(1);
    expect(valueAtX(329, 0, 330)).toBe(10);
    expect(valueAtX(500, 0, 330)).toBe(10);
    expect(valueAtX(-5, 0, 330)).toBe(0);
    expect(valueAtX(10, 0, 0)).toBe(0);
  });
});

describe('SEC-10 · textos importados', () => {
  it('remove controles de direção bidi (U+202A–202E, U+2066–2069)', () => {
    const evil = 'Analg\u202Eésico\u2066 A\u2069\u202A\u202B\u202C\u202D\u2067\u2068';
    expect(cleanText(evil, 100)).toBe('Analgésico A');
  });

  it('o mesmo vale para campos de um registro importado', () => {
    const r = JSON.parse(JSON.stringify(ep({ startAt: '2026-12-10T10:00', notes: 'nota \u202Eoculta' })));
    const res = parseEpisode(r);
    expect(res.ok && res.value.notes).toBe('nota oculta');
  });

  it('createdAt/updatedAt fora de 1900–2200 são recusados', () => {
    const r = JSON.parse(JSON.stringify(ep({ startAt: '2026-12-10T10:00' })));
    r.updatedAt = '9999-12-31T23:59:59.000Z';
    expect(parseEpisode(r).ok).toBe(false);
  });
});

describe('SEC-11 · apagar preferências locais', () => {
  class MemoryStorage {
    private m = new Map<string, string>();
    get length() {
      return this.m.size;
    }
    key(i: number) {
      return [...this.m.keys()][i] ?? null;
    }
    getItem(k: string) {
      return this.m.get(k) ?? null;
    }
    setItem(k: string, v: string) {
      this.m.set(k, v);
    }
    removeItem(k: string) {
      this.m.delete(k);
    }
    clear() {
      this.m.clear();
    }
    keys() {
      return [...this.m.keys()];
    }
  }

  it('remove só as chaves do app (ht-*)', () => {
    const st = new MemoryStorage();
    st.setItem('ht-theme', 'dark');
    st.setItem('ht-install-hint-dismissed', '1');
    st.setItem('outra-coisa', 'x');
    clearLocalPreferences(st as unknown as Storage);
    expect(st.keys()).toEqual(['outra-coisa']);
  });

  it('não quebra sem armazenamento', () => {
    expect(() => clearLocalPreferences(undefined)).not.toThrow();
  });
});

describe('QA-09 · datas por componentes (complementos)', () => {
  it('relógio sem fuso, mês seguinte e dias do mês', () => {
    expect(naiveTime('2026-03-08T02:30')! - naiveTime('2026-03-08')!).toBe(150 * 60_000);
    expect(naiveTime('2026-02-30')).toBeNull();
    expect(nextMonthStart('2026-12-15')).toBe('2027-01-01');
    expect(nextMonthStart('2026-01-31')).toBe('2026-02-01');
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(weekdayOf('2026-03-08T02:30')).toBe(0);
    expect(formatLongDate('2026-03-08', NOW)).toBe('domingo, 8 de março');
  });

  it('"há X minutos" usa o instante real', () => {
    expect(minutesAgoLocal(new Date(2026, 0, 1, 0, 10), 30)).toBe('2025-12-31T23:40');
  });
});

describe('UX-18 / UX-19 · observações sobre remédios', () => {
  const withMed = (day: number, name: string) => ({
    ...ep({ startAt: `2026-12-${String(day).padStart(2, '0')}T10:00` }),
    medication: { taken: true, items: [{ name, time: null }] },
  });

  it('o remédio mais registrado só aparece com pelo menos 5 crises com nome', () => {
    const four = [withMed(1, 'Remédio C'), withMed(2, 'remédio c'), withMed(3, 'Remédio C'), withMed(4, 'Outro')];
    expect(buildInsights(four).find((i) => i.id === 'medicationName')).toBeUndefined();
    const five = [...four, withMed(5, 'Remédio C')];
    const ins = buildInsights(five).find((i) => i.id === 'medicationName');
    // nomes comparados sem diferenciar maiúsculas; exibida a grafia mais usada
    expect(ins?.text).toBe('O remédio mais registrado foi "Remédio C": 4 de 5 crises com nome do remédio.');
  });

  it('vocabulário: "Remédios" e "remédio", nunca "medicamento"', () => {
    expect(INSIGHT_GROUP_LABELS.medication).toBe('Remédios');
    const list = Array.from({ length: 6 }, (_, i) => withMed(i + 1, 'Remédio X'));
    for (const i of buildInsights(list)) expect(i.text).not.toMatch(/medicamento/i);
    expect(buildInsights(list).find((i) => i.id === 'medication')?.text).toBe(
      'Em 6 de 6 crises com essa informação, foi usado remédio para a dor.',
    );
  });
});

describe('UX-23 · textos de duração', () => {
  it('"menos de 1 min" no lugar de "0min" nas mensagens', () => {
    expect(formatElapsed(0)).toBe('menos de 1 min');
    expect(formatElapsed(0.4)).toBe('menos de 1 min');
    expect(formatElapsed(60)).toBe('1h');
    expect(formatElapsed(null)).toBe('—');
  });
});

describe('SEC-08 · registro do service worker com Trusted Types', () => {
  it('cria uma única política ht-sw que só aceita o endereço do service worker', () => {
    const created: { name: string; rules: { createScriptURL(input: string): string } }[] = [];
    const fake = {
      createPolicy(name: string, rules: { createScriptURL(input: string): string }) {
        created.push({ name, rules });
        return { createScriptURL: (input: string) => ({ trusted: rules.createScriptURL(input) }) };
      },
    };
    expect(swScriptUrl({ trustedTypes: fake })).toEqual({ trusted: SW_URL });
    expect(swScriptUrl({ trustedTypes: fake })).toEqual({ trusted: SW_URL }); // reaproveita a mesma política
    expect(created.map((c) => c.name)).toEqual([SW_POLICY]);
    expect(() => created[0]!.rules.createScriptURL('https://exemplo.invalid/x.js')).toThrow(TypeError);
    expect(() => created[0]!.rules.createScriptURL('./outro.js')).toThrow(TypeError);
  });

  it('sem Trusted Types no navegador, usa o endereço em texto', () => {
    expect(swScriptUrl({})).toBe(SW_URL);
  });
});
