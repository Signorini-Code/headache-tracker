#!/usr/bin/env node
/**
 * Gera os ícones PNG do app sem dependências externas (SDF + supersampling + zlib).
 *
 * Desenho: fundo verde-musgo ("quarto escuro"), um anel claro (a cabeça) e um ponto quente
 * com halo (onde dói) — a mesma "luminária" que marca a ação principal no app.
 *
 * Uso: npm run icons
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, 'public/icons');
mkdirSync(outDir, { recursive: true });

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const ROOM = hex('#14261F');
const RING = hex('#A9C9B8');
const LAMP = hex('#F2B880');

// ---------------------------------------------------------------- PNG encoder
const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePng(size, rgb) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0; // filtro "none"
    for (let x = 0; x < size; x++) {
      for (let c = 0; c < 3; c++) {
        raw[y * (size * 3 + 1) + 1 + x * 3 + c] = Math.round(Math.min(1, Math.max(0, rgb[(y * size + x) * 3 + c])) * 255);
      }
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB (sem transparência: o iOS preencheria de preto)
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------- desenho
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

function render(size, scale) {
  const SS = 4; // supersampling 4x4
  const rgb = new Float32Array(size * size * 3);
  const cx = 0.5;
  const cy = 0.5;
  const ringR = 0.27 * scale;
  const ringW = 0.06 * scale;
  const ang = (-38 * Math.PI) / 180;
  const px = cx + ringR * Math.cos(ang);
  const py = cy + ringR * Math.sin(ang);
  const dotR = 0.078 * scale;
  const haloR = 0.24 * scale;
  const gapR = dotR + 0.035 * scale; // recorte do anel ao redor do ponto

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let acc = [0, 0, 0];
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const u = (x + (sx + 0.5) / SS) / size;
          const v = (y + (sy + 0.5) / SS) / size;
          let col = ROOM;
          const dp = Math.hypot(u - px, v - py);
          // halo suave
          if (dp < haloR) {
            const t = 1 - dp / haloR;
            col = mix(col, LAMP, 0.38 * t * t);
          }
          // anel (cabeça), interrompido ao redor do ponto
          const dr = Math.abs(Math.hypot(u - cx, v - cy) - ringR) - ringW / 2;
          if (dr < 0 && dp > gapR) col = RING;
          // ponto quente
          if (dp < dotR) col = LAMP;
          acc = acc.map((a, i) => a + col[i]);
        }
      }
      for (let c = 0; c < 3; c++) rgb[(y * size + x) * 3 + c] = acc[c] / (SS * SS);
    }
  }
  return encodePng(size, rgb);
}

const targets = [
  { file: 'apple-touch-icon.png', size: 180, scale: 1 },
  { file: 'icon-192.png', size: 192, scale: 1 },
  { file: 'icon-512.png', size: 512, scale: 1 },
  // Maskable: conteúdo dentro da zona segura (círculo central de 80%).
  { file: 'icon-maskable-512.png', size: 512, scale: 0.8 },
];

for (const t of targets) {
  writeFileSync(resolve(outDir, t.file), render(t.size, t.scale));
  console.log(`✓ public/icons/${t.file} (${t.size}×${t.size})`);
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs><radialGradient id="h" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#F2B880" stop-opacity="0.4"/><stop offset="1" stop-color="#F2B880" stop-opacity="0"/></radialGradient></defs>
  <rect width="64" height="64" rx="14" fill="#14261F"/>
  <circle cx="32" cy="32" r="17.3" fill="none" stroke="#A9C9B8" stroke-width="3.8" stroke-dasharray="94 15" stroke-dashoffset="-5"/>
  <circle cx="45.6" cy="21.4" r="15" fill="url(#h)"/>
  <circle cx="45.6" cy="21.4" r="5" fill="#F2B880"/>
</svg>
`;
writeFileSync(resolve(root, 'public/favicon.svg'), svg);
console.log('✓ public/favicon.svg');
