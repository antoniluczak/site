import { positionWall, loadWall, saveWall, drawWall, trace } from './wall.js';
import atlas from './atlas.js';
const random = Math.random,
  key = 'aluczak.metal.v3';
export const settings = {
  gravity: 3600,
  drift: 0.075,
  staining: 1,
  retention: 0.018,
  aging: 1,
  delay: 200,
  build: 1000,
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
  for (const grain of flight) settle(grain, height - level(grain.x) - grain.y);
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
  if (dx || dy || h !== height)
    for (const g of flight) {
      g.x += dx;
      g.y += dy;
      reach = Math.max(reach, Math.abs(g.x - center(w)) + Math.abs(g.slope) * h + 2);
    }
  if (width !== w || height !== h) pileDepths = new Int32Array(w).fill(-1);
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
  const word = 'you must be really bored';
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

export function construct(cells, now) {
  // Faster deposition should not also accelerate removal during reconstruction.
  const reuseChance = Math.min(settings.retention, 0.018) * 0.16;
  for (const p of cells) {
    p.start = reduced.matches ? 0 : now + settings.delay + random() * settings.build;
    if (random() < reuseChance) p.reused = reclaim();
    wear(p);
  }
}

function deposit(x, d) {
  if (drain) return;
  // Scatter near the impact or across the floor. Reflect at side walls.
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

// Reuse the outgoing glyph cells. Rapid navigation can overlap several
// pages, so settle excess grains immediately without losing their deposits.
const maxGrains = 8000;
const ashColors = new Uint32Array(
  new Uint8Array([65, 69, 72, 255, 98, 103, 106, 255, 112, 69, 47, 255]).buffer,
);

export function release(cells, now) {
  record.lost += cells.length * settings.aging;
  // Each whole unit adds one guaranteed deposit. Apply the rust bonus
  // only to the fractional chance, keeping the response monotonic.
  const retention = Math.max(0, settings.retention);
  const guaranteed = Math.floor(retention);
  const chance = retention - guaranteed;
  for (const p of cells) {
    if (p.start > now || p.x < 0 || p.x >= width) continue;
    p.color = ashColors[p.d > 0.58 ? 2 : p.base === 2 || random() < 0.3 ? 1 : 0];
    p.keep = guaranteed + Number(random() < chance * (1 + 0.45 * p.d));
    p.ink = random() < (p.group === 'strip' ? 0.22 : 0.055) ? settings.staining : 0;
    p.slope = (random() - 0.5) * 2 * settings.drift;
    p.drag = 0.35 + random() ** 2 * 1.9;
    p.time = now + random() * 135;
    reach = Math.max(reach, Math.abs(p.x - center(width)) + Math.abs(p.slope) * height + 2);
    if (reduced.matches || flight.length >= maxGrains) settle(p, height - level(p.x) - p.y);
    else flight.push(p);
  }
  if (reduced.matches) check();
}

function settle(p, distance) {
  if (p.ink && distance > 0) trace(p.x, p.y, distance, p.slope, p.ink);
  const x = p.x + Math.max(0, distance) * p.slope;
  for (let i = 0; i < p.keep; i++) deposit(x, p.d);
}

// Write grains into one reusable raster instead of submitting thousands
// of one-pixel drawing commands. Keep it as narrow as the current flight.
const dust = document.createElement('canvas');
const dustContext = dust.getContext('2d');
let raster, pixels;
let reach = 0;

function fall(ctx, now) {
  const acceleration = settings.gravity * 0.5;
  let active = 0;
  const radius = Math.ceil(reach / 32) * 32;
  const left = Math.max(0, center(width) - radius);
  const span = Math.min(width, 2 * radius);
  if (!raster || dust.width !== span || dust.height !== height) {
    dust.width = span;
    dust.height = height;
    raster = dustContext.createImageData(span, height);
    pixels = new Uint32Array(raster.data.buffer);
  } else pixels.fill(0);
  for (const p of flight) {
    const t = Math.max(0, (now - p.time) * 0.001);
    // Accelerate under gravity, then approach a grain-specific terminal speed.
    const distance = (acceleration * t * t) / (1 + p.drag * t);
    const x = Math.round(p.x + p.slope * distance);
    const floor = height - level(x) - p.y;
    if (reduced.matches || distance >= floor) {
      settle(p, floor);
      continue;
    }
    const y = p.y + Math.round(distance);
    if (x >= left && x < left + span && y >= 0 && y < height) {
      pixels[y * span + x - left] = p.color;
    }
    flight[active++] = p;
  }
  flight.length = active;
  if (!active) {
    reach = 0;
    return;
  }
  dustContext.putImageData(raster, 0, 0);
  ctx.drawImage(dust, left, 0);
}

const bed = document.createElement('canvas');
const bedContext = bed.getContext('2d');
let pileDepths = new Int32Array(0);
let tallest = 0;

// Outside the central wall and ash paths, only the floor can change.
export function movingBounds() {
  return { radius: Math.max(322, Math.ceil(reach)), bottom: tallest };
}

// Only repaint columns whose depth changed. The falling grains and text
// are composited underneath this strip, even when the pile covers a link.
function updateBed() {
  if (bed.width !== width || bed.height !== height) {
    bed.width = width;
    bed.height = height;
    tallest = 0;
  }
  if (pileDepths[0] === -1) {
    bedContext.clearRect(0, 0, width, height);
    tallest = 0;
  }
  for (let x = 0; x < width; x++) {
    const col = column(x);
    const depth = col?.length || 0;
    const old = pileDepths[x];
    if (old === depth) continue;
    pileDepths[x] = depth;
    if (old > depth) bedContext.clearRect(x, height - old, 1, old - depth);
    if (!depth) continue;
    tallest = Math.max(tallest, Math.min(height, depth));
    const core = Math.max(0, depth - pile.skin);
    if (core) {
      bedContext.fillStyle = '#302923';
      bedContext.fillRect(x, height - core, 1, core);
    }
    for (let j = core; j < depth; j++) {
      bedContext.fillStyle = col[j] > 0.58 ? '#70452f' : depth - j > 3 ? '#514b45' : '#414548';
      bedContext.fillRect(x, height - j - 1, 1, 1);
    }
  }
}

// The same cached pile drains in horizontal bands. The cost depends on
// visible height rather than the number of grains buried in the pile.
export function sediment(ctx, now) {
  const amount = drain ? clamp((now - drain) / 950) : 0;
  if (drain && (amount === 1 || reduced.matches)) restore();
  updateBed();
  const top = height - tallest;
  if (!drain) {
    if (tallest) ctx.drawImage(bed, 0, top, width, tallest, 0, top, width, tallest);
  } else {
    ctx.imageSmoothingEnabled = false;
    for (let h = tallest; h > 0; h -= 3) {
      const pull = clamp(amount * 1.6 - (0.55 * h) / height);
      const x = Math.round(width * 0.5 * pull ** 2);
      const y = height - h + Math.round(pull ** 4 * (h + 12));
      if (y < height) ctx.drawImage(bed, 0, height - h, width, 3, x, y, width - 2 * x, 3);
    }
  }
  ctx.fillStyle = 'white';
  const reveal = visibleBaseline();
  for (const [i, dy] of pattern) {
    const h = reveal + dy;
    if (level(i) < h) continue;
    const pull = clamp(amount * 1.6 - (0.55 * h) / height);
    const x = Math.round(i + (width / 2 - i) * pull ** 2);
    ctx.fillRect(x, height - h + Math.round(pull ** 4 * (h + 12)), 1, 1);
  }
}

export function material(ctx, now) {
  drawWall(ctx, drain ? 1 - clamp((now - drain) / 950) : 1);
  if (flight.length) {
    fall(ctx, now);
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
  pileDepths.fill(-1);
  drain = 0;
  record = { ...fresh(), seed: record.seed, residual: 0.1 };
  resize(width, height);
  save();
  update();
}

// dev:start
export function debug(action) {
  if (action === 'Clean up') return cleanup();
  pileDepths.fill(-1);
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
