import { positionWall, loadWall, saveWall, drawWall, wet, land, slide } from './wall.js';
import atlas from './atlas.js';
const random = Math.random,
  key = 'aluczak.metal.v3';
export const settings = {
  gravity: 3600,
  adhesion: 1,
  staining: 1,
  retention: 0.018,
  cohesion: 1,
  aging: 1,
  delay: 120,
  build: 120,
};

// Keep the original local splashes and full-width scatter, without a central sink.
const pile = { spread: 120, scatter: 0.25, roughness: 3, clearance: 32, minimumRise: 44, skin: 8 };
let baseline = 0;
export const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const fresh = () => ({
  version: 3,
  seed: random() * 10000,
  visits: 1,
  days: 0,
  lost: 0,
  residual: 0,
  stamp: Date.now(),
  layers: [],
  unlocked: false,
});
let record = fresh();
try {
  const saved = JSON.parse(localStorage.getItem(key));
  if (saved?.version === 3 && saved.draining) {
    record = { ...fresh(), seed: saved.seed, residual: 0.1 };
  } else if (saved?.version === 3) {
    record = saved;
    // Only surface cells need individual colors. Buried material compacts.
    if (saved.depths) {
      record.layers = saved.layers.map((skin, i) =>
        Array(saved.depths[i] - skin.length)
          .fill(0.55)
          .concat(skin),
      );
      delete record.depths;
    } else {
      // Old saves revealed the clue at floor level.
      record.unlocked = false;
    }
    const gap = Math.max(0, Date.now() - record.stamp);
    record.days += gap / 86400000;
    if (gap > 1800000 || !sessionStorage.getItem(key)) record.visits++;
  }
  sessionStorage.setItem(key, '1');
} catch {}
loadWall(record.wall);
delete record.wall;
let width = 0,
  height = 0,
  flight = [],
  drain = 0,
  button,
  pattern = [],
  left,
  right,
  margin;
const layers = () => record.layers;

// World column zero is the page center. Changing the viewport only changes
// this translation. Hidden columns survive zoom, resize and reload.
const center = (w) => Math.floor(w / 2);
const column = (x) => layers()[x - center(width) + center(layers().length)];
const level = (x) => column(x)?.length || 0;

function growFloor() {
  const old = layers();
  if (width <= old.length) return;
  const offset = center(width) - center(old.length);
  record.layers = Array.from({ length: width }, (_, i) => old[i - offset] ?? []);
}
const clamp = (x) => Math.min(1, Math.max(0, x));

export function finishFlight() {
  for (const g of flight) settle(g);
  flight = [];
  check();
  save();
}

export function save() {
  record.stamp = Date.now();
  try {
    localStorage.setItem(
      key,
      JSON.stringify({
        ...record,
        wall: saveWall(),
        depths: layers().map((c) => c.length),
        layers: layers().map((c) => c.slice(-pile.skin)),
      }),
    );
  } catch {}
}

let headingTop = 0;
export function resize(w, h) {
  const top = Math.round(document.querySelector('h1').getBoundingClientRect().top + scrollY);
  const dy = top - headingTop;
  headingTop = top;
  positionWall(w, h, top);
  const dx = center(w) - center(width);
  if (dx || dy)
    for (const g of flight) {
      g.x += dx;
      g.y += dy;
      for (const p of g.points) {
        p.x += dx;
        p.y += dy;
      }
    }
  width = w;
  height = h;
  if (!layers().length) growFloor();
  // Use the common layout bottom, accounting for lists that wrap on phones.
  const main = document.querySelector('main');
  const layoutBottom = Math.max(
    main.offsetHeight - 70,
    parseFloat(getComputedStyle(main).paddingTop) + 484,
  );
  // Fix the clue's support height for the cycle. A shorter viewport must
  // never unlock it, or add material to preserve an existing unlock.
  baseline =
    record.clueHeight ?? Math.max(pile.minimumRise, Math.round(h - layoutBottom - pile.clearance));
  const word = 'refresh_';
  let x = Math.floor((w - [...word].reduce((n, c) => n + atlas[c][0], 0)) / 2);
  left = x - 1;
  pattern = [];
  margin = new Map();
  for (const c of word) {
    const [advance, points] = atlas[c];
    for (const [u, v] of points) {
      pattern.push([x + u, -v]);
      for (let j = x + u - 1; j <= x + u + 1; j++)
        margin.set(j, Math.max(margin.get(j) ?? -Infinity, 1 - v));
    }
    x += advance;
  }
  right = x;
  if (record.clueHeight === undefined) {
    if (record.unlocked) {
      const support = Math.min(...[...margin].map(([i, n]) => level(i) - n));
      baseline = Math.max(4, Math.min(baseline, support));
    }
    record.clueHeight = baseline;
  }
  check();
}

function visibleBaseline() {
  return record.unlocked ? Math.min(baseline, height - 24) : baseline;
}

// dev:start
function fill(action) {
  // Use the real settling rules for previews, including the uneven crest.
  record.layers = Array.from({ length: width }, () => []);
  const span = Math.min(width * 0.82, 410);
  const target = baseline + (action === 'Overflow' ? 155 : 0);
  const samples = Math.min(width * height * 2, 2200000);
  for (let i = 0; i < samples; i++) {
    deposit(width / 2 + (random() - 0.5) * span, random() * 0.85);
    if (i % 512 === 0 && [...margin].every(([x, n]) => level(x) >= target + n)) break;
  }
  if (action === 'Almost full') {
    const [x, n] = [...margin].find(([, v]) => v === 12);
    column(x).length = baseline + n - 1;
  }
}
// dev:end
function check() {
  if (!drain && !record.unlocked && [...margin].every(([i, h]) => level(i) >= baseline + h))
    record.unlocked = true;
  if (record.unlocked && !drain) {
    if (!button) {
      button = document.createElement('button');
      button.className = 'clue';
      button.ariaLabel = 'Refresh the lettering and drain the sediment';
      button.onclick = cleanup;
      document.body.append(button);
    }
    Object.assign(button.style, {
      left: left + 'px',
      top: height - visibleBaseline() - 15 + 'px',
      width: right - left + 'px',
      height: '20px',
    });
  } else {
    button?.remove();
    button = null;
  }
}

function noise(x, y) {
  const v = Math.sin(x * 118.7 + y * 311.3 + record.seed) * 43758.5;
  return v - Math.floor(v);
}
const palette = [
  [36, 38, 40],
  [65, 69, 72],
  [98, 103, 106],
  [81, 75, 69],
  [112, 69, 47],
  [48, 41, 35],
];
const colors = new Map();

function tone(a, b, t) {
  const index = (a * 10 + b) * 256 + Math.round(t * 255);
  if (!colors.has(index)) colors.set(index, mix(a, b, t));
  return colors.get(index);
}

function mix(a, b, t) {
  return 'rgb(' + palette[a].map((c, i) => Math.round(c + (palette[b][i] - c) * t)).join(',') + ')';
}

export function wear(cell) {
  const { id, u, v, name, edge, base } = cell;
  const patch = noise(id * 31 + Math.floor(u / 3), Math.floor(v / 3));
  const grain = noise(id * 57 + u, v);
  const age =
    (record.visits - 1) * 0.025 +
    Math.sqrt(record.days) * 0.046 +
    Math.min(0.13, record.lost / 250000);
  const d = (cell.d = clamp(
    Math.max(
      cell.reused || 0,
      record.residual * (patch > 0.77 ? 5 : 0.28) +
        age * (name ? 1 : 0.73) * (0.28 + patch * 0.82 + grain * 0.25 + edge * 0.24),
    ),
  ));
  cell.tint = d < 0.38 ? tone(base, 3, d / 0.38) : tone(3, 4, (d - 0.38) / 0.62);
  cell.flake = d > 0.62 && grain < d * 0.36;
}

function reclaim() {
  if (record.unlocked || drain) return;
  for (let k = 0; k < 8; k++) {
    const i = Math.floor(random() * width);
    if (level(i) && random() > column(i).at(-1) * 0.8) return column(i).pop();
  }
}

export function construct(cells, now, reflow = false) {
  for (const p of cells) {
    p.start = reduced.matches ? 0 : now + settings.delay + random() * settings.build;
    if (!reflow && random() < settings.retention * 0.16) p.reused = reclaim();
    wear(p);
  }
}

function deposit(x, d) {
  if (drain) return;
  // Land near a falling drop or splash anywhere. Reflect at side walls.
  const landing = Math.floor(
    random() < pile.scatter ? random() * width : x + (random() - 0.5) * pile.spread,
  );
  const wrapped = ((landing % (2 * width)) + 2 * width) % (2 * width);
  x = wrapped < width ? wrapped : 2 * width - 1 - wrapped;
  const step = 1 + Math.floor(random() * pile.roughness);
  for (let i = 0; i < 20; i++) {
    const dir = random() < 0.5 ? 1 : -1;
    if (x + dir >= 0 && x + dir < width && level(x + dir) + step < level(x)) x += dir;
    else if (x - dir >= 0 && x - dir < width && level(x - dir) + step < level(x)) x -= dir;
    else break;
  }
  if (!column(x)) growFloor();
  const col = column(x);
  if (col.length >= height) return;
  col.push(Math.max(0.12, d));
}

// Closest integer lattice sites make compact drops with no transparent holes.
const sites = [];
for (let i = -16; i <= 16; i++) {
  for (let j = -16; j <= 16; j++) {
    sites.push([i, j]);
  }
}
const distance = ([i, j]) => i * i * 1.25 + j * j;
sites.sort((a, b) => distance(a) - distance(b));

export function release(cells, now, reflow = false) {
  // A layout transition replays the motion without mining the pile or
  // manufacturing additional waste, contact marks or corrosion from zoom.
  if (reflow && reduced.matches) return;
  if (!reflow) record.lost += cells.length * settings.aging;
  const groups = new Map(),
    lines = new Map();
  for (const p of cells) {
    if (p.start > now || p.x < 0 || p.x >= width) continue;
    const ash = random() < p.d ** 3;
    const line = p.y - p.v;
    // Uneven fragments along the same baseline. Generate boundaries in
    // screen order so glyph point order cannot affect the grouping.
    if (!lines.has(line)) {
      const bins = new Uint16Array(width);
      for (let x = 0; x < width; ) {
        const end = x + 8 + Math.floor(random() * 23);
        bins.fill(x, x, end);
        x = end;
      }
      lines.set(line, bins);
    }
    const k = ash ? random() : lines.get(line)[p.x] + ',' + line;
    let g = groups.get(k);
    if (!g) {
      g = {
        x: 0,
        y: 0,
        points: [],
        ash,
        d: p.d,
        dx: ash ? (random() - 0.5) * 105 : 0,
        time: now + random() * 85,
      };
      groups.set(k, g);
    }
    g.x += p.x;
    g.y = Math.max(g.y, p.y);
    g.points.push(p);
    if (!reflow && random() < settings.retention * (1 + 0.45 * p.d)) g.keep = (g.keep || 0) + 1;
  }
  for (const g of groups.values()) {
    g.x = Math.round(g.x / g.points.length);
    if (!g.ash) wet(g, settings);
    if (reflow) g.ink = 0;
    g.points.forEach((p, i) => {
      const site = sites[i % sites.length];
      p.tx = site[0];
      p.ty = site[1];
    });
    if (reduced.matches || flight.length > 4000) settle(g);
    else flight.push(g);
  }
  if (reduced.matches) check();
}

function settle(g, finish = true) {
  if (finish) land(g, height - level(Math.round(g.x)));
  for (let i = 0; i < g.keep; i++) deposit(g.x + g.dx * 0.6, g.d);
}

function fall(ctx, g, now) {
  const t = Math.max(0, (now - g.time) / 1000);
  if (reduced.matches) {
    settle(g);
    return false;
  }
  if (g.ash) {
    const x = Math.round(g.x + g.dx * t),
      y = Math.round(g.y + settings.gravity * t * t * 0.3);
    if (y >= height - level(x)) {
      settle(g);
      return false;
    }
    ctx.fillStyle = '#70452f';
    ctx.fillRect(x, y, 1, 1);
    return true;
  }
  const gather = 0.15 / Math.max(0.35, settings.cohesion);
  if (t >= gather) {
    if (slide(ctx, g, t - gather, height, level)) return true;
    settle(g, false);
    return false;
  }
  // The bottom of the glyph moves first. The last points peel away from
  // their original positions as the neck forms above the drop.
  const t0 = t / gather;
  for (const p of g.points) {
    const lag = Math.min(0.44, (g.y - p.y) * 0.035) * g.stick;
    const f = clamp((t0 - lag) / (1 - lag));
    const pull = f * f * (3 - 2 * f);
    const px = p.x + pull * (g.x + p.tx * 0.82 - p.x);
    const py = p.y + pull * (g.y + p.ty * 1.16 - p.y);
    ctx.fillStyle = p.d < 0.2 ? (p.tx < -0.6 ? '#62676a' : '#414548') : p.tint;
    ctx.fillRect(Math.round(px), Math.round(py), 1, 1);
  }
  return true;
}

// Paint in front of the letters. Draw the compacted core in one pass per
// column so the rendering cost stays bounded even when the page is buried.
export function sediment(ctx, now) {
  const amount = drain ? clamp((now - drain) / 950) : 0;
  if (drain && (amount === 1 || reduced.matches)) restore();
  function project(x, h) {
    const pull = clamp(amount * 1.6 - (0.55 * h) / height);
    return [
      Math.round(x + (width / 2 - x) * pull ** 2),
      height - h + Math.round(pull ** 4 * (h + 12)),
    ];
  }
  for (let x = 0; x < width; x++) {
    const col = column(x);
    if (!col?.length) continue;
    const core = Math.max(0, col.length - pile.skin);
    if (core) {
      ctx.fillStyle = '#302923';
      if (!drain) ctx.fillRect(x, height - core, 1, core);
      else {
        // Bend successive bands toward the central drain.
        for (let h = core; h > 0; h -= 6) {
          const [px, py] = project(x, h);
          ctx.fillRect(px, py, 1, Math.min(h, 7));
        }
      }
    }
    for (let j = core; j < col.length; j++) {
      const [px, py] = project(x, j + 1);
      ctx.fillStyle = col[j] > 0.58 ? '#70452f' : col.length - j > 3 ? '#514b45' : '#414548';
      ctx.fillRect(px, py, 1, 1);
    }
  }
  ctx.fillStyle = 'white';
  const reveal = visibleBaseline();
  for (const [i, dy] of pattern)
    if (level(i) >= reveal + dy) {
      const [px, py] = project(i, reveal + dy);
      ctx.fillRect(px, py, 1, 1);
    }
}

export function material(ctx, now) {
  drawWall(ctx, drain ? 1 - clamp((now - drain) / 950) : 1);
  if (flight.length) {
    flight = flight.filter((g) => fall(ctx, g, now));
    if (!flight.length) {
      check();
      save();
      return true;
    }
  }
  return !!(flight.length || drain);
}

function update() {
  dispatchEvent(new Event('metalchange'));
}

function cleanup() {
  if (drain) return;
  drain = performance.now();
  record.draining = true;
  flight = [];
  check();
  save();
  if (reduced.matches) restore();
  else update();
}

function restore() {
  loadWall();
  drain = 0;
  record = { ...fresh(), seed: record.seed, residual: 0.1 };
  resize(width, height);
  save();
  update();
}

// dev:start
export function debug(action) {
  if (action === 'Clean up') return cleanup();
  flight = [];
  drain = 0;
  record.draining = false;
  if (action === 'Reset') {
    record = fresh();
    loadWall();
  }
  if (action === '+ Visit') record.visits++;
  if (action === 'Visit 30') record.visits = 30;
  if (action === '+ Month') record.days += 30 * settings.aging;
  if (['Almost full', 'Reveal', 'Overflow'].includes(action)) {
    record.unlocked = false;
    resize(width, height);
    fill(action);
  }
  resize(width, height);
  save();
  update();
}

export function status() {
  return (
    'Visit ' +
    record.visits +
    ' · ' +
    Math.round(record.days) +
    ' days · ' +
    layers().reduce((n, c) => n + c.length, 0) +
    ' settled'
  );
}
// dev:end
