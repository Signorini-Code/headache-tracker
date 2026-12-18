/**
 * Gerador de dados SINTÉTICOS e determinísticos para testes e demonstração.
 * Nenhum dado real: todos os valores vêm de um gerador pseudoaleatório com semente fixa.
 *
 * Uso na linha de comando:
 *   node tests/fixtures/synthetic.mjs [quantidade] [arquivo-de-saída]
 */

/** @param {number} seed */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pad = (n) => String(n).padStart(2, '0');
const localDT = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const hm = (h, m) => `${pad(h)}:${pad(m)}`;

const LOCATIONS = ['frontal', 'temporal_right', 'temporal_left', 'behind_eyes', 'top', 'nape', 'diffuse'];
const TYPES = ['pressure', 'throbbing', 'stabbing', 'tightening'];
const FOODS = ['light_meal', 'heavy_meal', 'bread_pasta', 'sweets', 'dairy', 'processed_meat', 'fried', 'fast_food', 'fruit'];
const CAFF = ['tea', 'soda', 'energy_drink'];
const LEVELS = ['low', 'medium', 'high'];
const SLEEP = ['bad', 'ok', 'good'];
const MEDS = ['Analgésico A', 'Analgésico B', 'Remédio C'];

/**
 * @param {number} count
 * @param {{ seed?: number, now?: Date, days?: number, ongoingLast?: boolean }} [opts]
 */
export function makeEpisodes(count, opts = {}) {
  const rnd = mulberry32(opts.seed ?? 42);
  const now = opts.now ?? new Date();
  const days = opts.days ?? 120;
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const maybe = (p, v) => (rnd() < p ? v() : null);
  const some = (arr, max) => {
    const out = [];
    const n = Math.floor(rnd() * (max + 1));
    for (let i = 0; i < n; i++) {
      const v = pick(arr);
      if (!out.includes(v)) out.push(v);
    }
    return arr.filter((a) => out.includes(a));
  };

  const list = [];
  for (let i = 0; i < count; i++) {
    const start = new Date(now);
    start.setDate(start.getDate() - Math.floor(rnd() * days) - 1);
    start.setHours(Math.floor(rnd() * 24), Math.floor(rnd() * 12) * 5, 0, 0);
    const durationMin = 30 + Math.floor(rnd() * 8) * 30;
    const end = new Date(start.getTime() + durationMin * 60000);
    const hasEnd = rnd() < 0.85;
    const created = new Date(start.getTime() + 5 * 60000);
    const coffee = maybe(0.7, () => rnd() < 0.6);
    const taken = maybe(0.75, () => rnd() < 0.55);
    list.push({
      id: `synthetic-${opts.seed ?? 42}-${String(i + 1).padStart(4, "0")}`,
      createdAt: created.toISOString(),
      updatedAt: created.toISOString(),
      startAt: localDT(start),
      endAt: hasEnd ? localDT(end) : null,
      ongoing: false,
      intensity: Math.min(10, Math.max(0, Math.round(3 + rnd() * 6))),
      locations: some(LOCATIONS, 2),
      locationOther: '',
      painTypes: some(TYPES, 1),
      painTypeOther: '',
      notes: rnd() < 0.2 ? `Nota sintética ${i + 1}` : '',
      food: {
        ate: maybe(0.7, () => rnd() < 0.7),
        lastMealTime: maybe(0.5, () => hm(Math.floor(rnd() * 24), Math.floor(rnd() * 4) * 15)),
        description: rnd() < 0.15 ? 'Refeição de teste' : '',
        categories: some(FOODS, 2),
      },
      caffeine: {
        coffee,
        coffeeCups: coffee ? 1 + Math.floor(rnd() * 3) : null,
        coffeeTime: coffee && rnd() < 0.6 ? hm(6 + Math.floor(rnd() * 10), 0) : null,
        otherSources: rnd() < 0.2 ? some(CAFF, 1) : [],
      },
      factors: {
        sleepQuality: maybe(0.7, () => pick(SLEEP)),
        sleepHours: maybe(0.5, () => 4 + Math.floor(rnd() * 9) / 2 * 2 / 2),
        water: maybe(0.5, () => pick(LEVELS)),
        stress: maybe(0.6, () => pick(LEVELS)),
        exercise: maybe(0.4, () => rnd() < 0.4),
        screens: maybe(0.5, () => rnd() < 0.6),
      },
      medication: {
        taken,
        items: taken ? [{ name: pick(MEDS), time: rnd() < 0.6 ? hm(Math.floor(rnd() * 24), 0) : null }] : [],
      },
    });
  }
  return list;
}

/** Monta um arquivo de backup no formato v1. */
export function makeBackup(episodes, exportedAt = new Date()) {
  return {
    format: 'headache-tracker-backup',
    schemaVersion: 1,
    exportedAt: exportedAt.toISOString(),
    app: { name: 'Headache Tracker', version: 'synthetic' },
    description: 'Arquivo sintético para testes. Não contém dados reais.',
    settings: { theme: 'system' },
    episodeCount: episodes.length,
    episodes,
  };
}

// CLI
const isMain = import.meta.url === new URL(`file://${process.argv[1]?.replace(/\\/g, '/')}`).href ||
  process.argv[1]?.endsWith('synthetic.mjs');
if (isMain && typeof process !== 'undefined') {
  const { writeFileSync } = await import('node:fs');
  const count = Number(process.argv[2] ?? 40);
  const out = process.argv[3] ?? 'synthetic-backup.json';
  writeFileSync(out, `${JSON.stringify(makeBackup(makeEpisodes(count)), null, 2)}\n`);
  console.log(`Backup sintético com ${count} crises escrito em ${out}`);
}
