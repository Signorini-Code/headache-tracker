/**
 * Varredura estática: garante que o código-fonte não usa APIs que executam ou injetam HTML/código
 * e não aponta para serviços externos.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MAX_EPISODES } from '../../src/backup/format';

const root = join(import.meta.dirname, '..', '..');

function files(dir: string, exts: string[]): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...files(full, exts));
    else if (exts.some((e) => name.endsWith(e))) out.push(full);
  }
  return out;
}

const sources = [...files(join(root, 'src'), ['.ts', '.tsx', '.js', '.css']), join(root, 'index.html'), join(root, 'public', 'manifest.webmanifest')];

describe('varredura de segurança do código-fonte', () => {
  it.each([
    ['innerHTML', /\.innerHTML\s*=|\.outerHTML\s*=|insertAdjacentHTML/],
    ['dangerouslySetInnerHTML', /dangerouslySetInnerHTML/],
    ['eval', /\beval\s*\(/],
    ['new Function', /new\s+Function\s*\(/],
    ['document.write', /document\.write/],
    ['setTimeout com string', /setTimeout\(\s*['"`]/],
  ])('não usa %s', (_name, re) => {
    const offenders = sources.filter((f) => re.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('não referencia hosts externos (CDN, fontes, analytics, APIs)', () => {
    const urlRe = /\bhttps?:\/\/(?!localhost|127\.0\.0\.1|www\.w3\.org\/2000\/svg)[^\s'"`)]+/g;
    const found = sources.flatMap((f) => (readFileSync(f, 'utf8').match(urlRe) ?? []).map((u) => `${f}: ${u}`));
    expect(found).toEqual([]);
  });

  it('não usa fetch/XHR/WebSocket/sendBeacon no app (o service worker só busca a própria origem)', () => {
    const appFiles = sources.filter((f) => !f.endsWith('sw-template.js'));
    const re = /\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource/;
    expect(appFiles.filter((f) => re.test(readFileSync(f, 'utf8')))).toEqual([]);
  });

  it('o service worker ignora requisições de outras origens e métodos diferentes de GET', () => {
    const sw = readFileSync(join(root, 'src', 'pwa', 'sw-template.js'), 'utf8');
    expect(sw).toMatch(/req\.method !== 'GET'/);
    expect(sw).toMatch(/url\.origin !== self\.location\.origin/);
  });

  // SEC-08: política endurecida (validada sem violações pelo relatório de segurança).
  const CSP_DIRECTIVES = [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "require-trusted-types-for 'script'",
    'trusted-types ht-sw',
  ];

  it('a configuração define uma CSP restritiva para o build', () => {
    const cfg = readFileSync(join(root, 'vite.config.ts'), 'utf8');
    for (const d of CSP_DIRECTIVES) expect(cfg).toContain(d);
    expect(cfg).not.toMatch(/unsafe-eval|unsafe-inline|img-src 'self' data:/);
  });

  // A única política de Trusted Types é a do service worker; nenhuma aceita HTML.
  it('Trusted Types: só a política ht-sw existe e ela só cria URL de script', () => {
    const cfg = readFileSync(join(root, 'vite.config.ts'), 'utf8');
    expect(cfg).not.toMatch(/trusted-types[^\n]*(allow-duplicates|\*)/);
    const withPolicy = sources.filter((f) => /createPolicy\s*\(/.test(readFileSync(f, 'utf8')));
    expect(withPolicy.map((f) => relative(root, f).replaceAll('\\', '/'))).toEqual(['src/pwa/register.ts']);
    const reg = readFileSync(join(root, 'src/pwa/register.ts'), 'utf8');
    expect(reg).not.toMatch(/createHTML|createScript\s*:/);
  });

  it('.gitignore impede versionar backups, segredos e artefatos', () => {
    const gi = readFileSync(join(root, '.gitignore'), 'utf8');
    for (const p of ['headache-tracker-backup-*.json', '.env', 'node_modules/', 'dist/', '.npmrc', '.claude/settings.local.json', '*.har', 'backups/']) {
      expect(gi).toContain(p);
    }
  });

  // SEC-02: textos livres de saúde não vão para o histórico de preenchimento automático.
  it('formulários e campos de texto livre desligam o preenchimento automático', () => {
    const tsx = files(join(root, 'src'), ['.tsx']);
    const offenders: string[] = [];
    for (const f of tsx) {
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(/<form\b[^>]*>/g)) if (!/autocomplete="off"/.test(m[0])) offenders.push(`${f}: ${m[0]}`);
      for (const m of src.matchAll(/<(input|textarea)\b[\s\S]*?\/>/g)) {
        const tag = m[0];
        const type = /type="([a-z]+)"/.exec(tag)?.[1] ?? (m[1] === 'textarea' ? 'textarea' : 'text');
        if (['text', 'textarea', 'search', 'number'].includes(type) && !/autocomplete="off"/.test(tag)) {
          offenders.push(`${f}: ${tag.slice(0, 80)}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  // SEC-04: o app não abre os dados dentro de um iframe de outra página.
  it('a inicialização verifica enquadramento antes de abrir o IndexedDB', () => {
    const main = readFileSync(join(root, 'src', 'main.tsx'), 'utf8');
    const guard = main.indexOf('if (isFramed())');
    expect(guard).toBeGreaterThan(-1);
    expect(guard).toBeLessThan(main.indexOf('Repository.open()'));
    expect(main).toMatch(/win\.top !== win\.self/);
  });

  // SEC-05: limite de registros compatível com um diário pessoal.
  it('o backup aceita no máximo 20.000 registros', () => {
    expect(MAX_EPISODES).toBeLessThanOrEqual(20_000);
  });
});

// SEC-12: o que vai para produção é o dist/, não só o código-fonte. Roda quando há um build.
const dist = join(root, 'dist');
describe.runIf(existsSync(join(dist, 'index.html')))('varredura de segurança do build (dist/)', () => {
  // describe.runIf ainda executa este corpo na coleta: sem build, a lista fica vazia.
  const built = existsSync(dist) ? files(dist, ['.html', '.js', '.css', '.webmanifest']) : [];

  it('dist/index.html traz a CSP endurecida em <meta>', () => {
    const html = readFileSync(join(dist, 'index.html'), 'utf8');
    const meta = /<meta http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html);
    expect(meta).not.toBeNull();
    for (const d of CSP_DIRECTIVES_BUILD) expect(meta![1]).toContain(d);
    expect(meta![1]).not.toMatch(/unsafe-/);
  });

  // Os endereços do w3.org são identificadores de namespace XML usados pelo Preact; nunca são buscados.
  it('o bundle não referencia hosts externos', () => {
    const urlRe = /\bhttps?:\/\/(?!localhost|127\.0\.0\.1|www\.w3\.org\/(?:2000\/svg|1999\/(?:xlink|xhtml)|1998\/Math\/MathML|XML\/1998\/namespace))[^\s'"`)]+/g;
    const found = built.flatMap((f) => (readFileSync(f, 'utf8').match(urlRe) ?? []).map((u) => `${f}: ${u}`));
    expect(found).toEqual([]);
  });

  it('o bundle do app não usa APIs de rede nem de injeção de HTML', () => {
    const appJs = built.filter((f) => f.endsWith('.js') && !f.endsWith('sw.js'));
    expect(appJs.length).toBeGreaterThan(0);
    const re = /XMLHttpRequest|WebSocket|sendBeacon|EventSource|\beval\(|new Function\(|document\.write|insertAdjacentHTML/;
    expect(appJs.filter((f) => re.test(readFileSync(f, 'utf8')))).toEqual([]);
  });
});

const CSP_DIRECTIVES_BUILD = [
  "default-src 'none'",
  "script-src 'self'",
  "img-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "require-trusted-types-for 'script'",
  'trusted-types ht-sw',
];
