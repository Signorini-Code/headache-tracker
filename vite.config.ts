/// <reference types="vitest/config" />
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

/**
 * Content Security Policy aplicada somente no build de produção (o servidor de
 * desenvolvimento injeta estilos inline e precisa de HMR). GitHub Pages não permite
 * cabeçalhos HTTP próprios, por isso a política vai em <meta http-equiv>.
 * `frame-ancestors` não funciona via <meta> e por isso não aparece aqui (o app se recusa a
 * abrir dentro de iframes, ver src/main.tsx).
 *
 * SEC-08: tudo bloqueado por padrão (`default-src 'none'`) e só o que o app usa liberado para a
 * própria origem; sem `data:`/`blob:` em imagens; `base-uri 'none'`; Trusted Types exigido.
 * A única política permitida é `ht-sw` (src/pwa/register.ts), que só aceita o endereço do
 * service worker: sem ela o navegador bloqueia `serviceWorker.register` e o app perde o modo
 * offline. Não há política para HTML, então qualquer `innerHTML` acidental é bloqueado.
 * Navegadores sem Trusted Types ignoram essas duas diretivas.
 */
const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self'",
  "font-src 'self'",
  "connect-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "require-trusted-types-for 'script'",
  'trusted-types ht-sw',
].join('; ');

function listFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...listFiles(full));
    else out.push(full);
  }
  return out;
}

/**
 * Gera `sw.js` a partir de src/pwa/sw-template.js, injetando a lista de arquivos para
 * precache (bundle + public/) e uma versão derivada do conteúdo. Qualquer mudança no build
 * muda a versão, o que faz o navegador instalar o novo service worker.
 */
function serviceWorkerPlugin(): Plugin {
  const publicDir = resolve(import.meta.dirname, 'public');
  return {
    name: 'headache-tracker-sw',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        return html.replace(
          '<meta charset="UTF-8" />',
          `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`,
        );
      },
    },
    generateBundle(_options, bundle) {
      const hash = createHash('sha256');
      const files = new Set<string>(['./', './index.html']);
      for (const [fileName, item] of Object.entries(bundle)) {
        if (fileName.endsWith('.map')) continue;
        files.add(`./${fileName}`);
        hash.update(fileName);
        hash.update(item.type === 'chunk' ? item.code : (item.source as string | Uint8Array));
      }
      for (const full of listFiles(publicDir)) {
        const rel = relative(publicDir, full).split('\\').join('/');
        files.add(`./${rel}`);
        hash.update(rel);
        hash.update(readFileSync(full));
      }
      const version = `${pkg.version}-${hash.digest('hex').slice(0, 12)}`;
      const template = readFileSync(resolve(import.meta.dirname, 'src/pwa/sw-template.js'), 'utf8');
      const source = template
        .replace('__SW_VERSION__', JSON.stringify(version))
        .replace('__PRECACHE_FILES__', JSON.stringify([...files].sort(), null, 2));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  // Caminhos relativos: funciona em https://usuario.github.io/<qualquer-repo>/ e na raiz.
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  oxc: {
    jsx: { runtime: 'automatic', importSource: 'preact' },
  },
  build: {
    target: ['es2020', 'safari15'],
    sourcemap: false,
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
  },
  plugins: [serviceWorkerPlugin()],
  test: {
    include: ['tests/unit/**/*.test.ts', 'tests/unit/**/*.test.tsx', 'tests/qa/**/*.test.ts'],
    environment: 'node',
  },
});
