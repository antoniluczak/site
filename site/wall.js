// The wall moves with the heading. Each row represents two CSS pixels,
// regardless of window height. Only the displayed crop changes on resize.
const W = 640,
  H = 640,
  rowHeight = 2;
let originX = 0,
  originY = 0,
  legacy;
const visits = new Uint8Array(W * H);
const rowAt = (y) => Math.floor((y - originY) / rowHeight);

export function positionWall(width, height, headingTop) {
  originX = Math.floor(width / 2) - W / 2;
  originY = headingTop - 32;
  // Older saves used viewport-relative rows. Project them once at load.
  if (legacy) {
    for (let row = 0; row < H; row++) {
      const y = originY + row * rowHeight;
      if (y < 0 || y >= height) continue;
      const start = Math.floor((y * 384) / height) * W;
      visits.set(legacy.subarray(start, start + W), row * W);
    }
    legacy = null;
  }
}

// A fixed grain gives nearby channels different absorption on the same drop.
const grain = Uint8Array.from(visits, (_, i) => {
  const s = Math.sin(i * 12.764) * 43758.5;
  return Math.floor((s - Math.floor(s)) * 12);
});
const surface = document.createElement('canvas');
surface.width = W;
surface.height = H;
const paint = surface.getContext('2d');
let dirty = false,
  encoded = '',
  visible = false,
  repaint = true;

export function loadWall(data = '') {
  visits.fill(0);
  legacy = null;
  if (data) {
    try {
      const bytes = atob(data);
      if (bytes.length === W * 384) legacy = Uint8Array.from(bytes, (c) => c.charCodeAt(0));
      if (bytes.length === visits.length)
        for (let i = 0; i < bytes.length; i++) visits[i] = bytes.charCodeAt(i);
    } catch {
      /* Ignore an unreadable wall without losing the pile. */
    }
  }
  encoded = '';
  dirty = repaint = true;
}

export function saveWall() {
  if (!dirty) return encoded;
  if (!visits.some(Boolean)) encoded = '';
  else {
    let bytes = '';
    for (let i = 0; i < visits.length; i += 8192)
      bytes += String.fromCharCode.apply(null, visits.subarray(i, i + 8192));
    encoded = btoa(bytes);
  }
  dirty = false;
  repaint = true;
  return encoded;
}

export function wet(g, settings) {
  const size = Math.sqrt(g.points.length);
  const start = rowAt(g.y);
  const index = start * W + g.x - originX;
  const slick = Math.min(1, (visits[index] || 0) / 95);
  // Sample once per drop. Vary the silhouette over time without moving
  // its vertical axis or introducing new random noise on each frame.
  g.radius = Math.max(1, size * (0.37 + Math.random() * 0.17));
  g.taper = 1.35 + Math.random() * 1.7;
  g.phase = Math.random() * Math.PI * 2;
  g.stretch = 0.45 + Math.random() * 1.03;
  g.tint = g.d < 0.2 ? '#414548' : g.points[0].tint;
  // Contact friction varies with wetting and surface area relative to mass.
  // Some paths stay wet to the floor. Others lose contact as the head pulls away.
  const grip = settings.adhesion * (0.62 + Math.random() * 0.72) * (1 - 0.28 * slick);
  g.drag = grip * (2.6 + 12 / (size + 1));
  g.contact =
    Math.random() < Math.min(0.48, grip * 0.18)
      ? Infinity
      : grip * (0.07 + 0.56 * Math.random() ** 1.5) * (1 - 0.32 * g.d);
  g.gravity = settings.gravity;
  // The thin name underline only sheds one row. Give its fewer drops
  // enough weight to develop a trace, including their first point of contact.
  const strip = g.points[0].group === 'strip';
  g.wallRow = Math.max(-1, start - 1);
  g.ink = settings.staining * (strip ? 4 : 1);
  g.stick = settings.adhesion * (0.45 + Math.random() * 0.7) * (1 - g.d ** 3);
}

function movement(g, t) {
  const time = Math.min(t, g.contact);
  const loose = t - time;
  const v = g.drag > 0 ? (-Math.expm1(-g.drag * time) * g.gravity) / g.drag : time * g.gravity;
  const along = g.drag > 0 ? (time * g.gravity - v) / g.drag : 0.5 * g.gravity * time * time;
  const contactY = g.y + along;
  const y = contactY + loose * (v + 0.5 * g.gravity * loose);
  const x = g.x;
  return { x, y, v, loose, contactY };
}

function extension(g, y, v, loose) {
  const lag = Math.min(36, g.radius ** 2 * 2.4, v * 0.042 * g.stick * g.stretch);
  return Math.min(y - g.y, lag) * Math.exp(-loose * 20);
}

// Plan the split in simulation time so skipped frames cannot move the pinch point.
export function split(g, floor) {
  if (g.radius < 2.6 || g.contact < 0.18 || Math.random() > 0.5) return;
  const at = Math.min(g.contact, 0.14 + Math.random() * 0.32);
  const { y, v } = movement(g, at);
  const length = extension(g, y, v, 0);
  if (length < 7 || y >= floor) return;

  const fraction = 0.08 + Math.random() * 0.12;
  const radius = Math.max(1, g.radius * Math.sqrt(fraction));
  const offset = length * 0.76;
  g.split = { at, radius, offset, fraction };
  const top = y - offset;
  // Divide the original sediment budget between both drops.
  let keep = 0;
  for (let i = 0; i < g.keep; i++) if (Math.random() < fraction) keep++;
  g.keep = (g.keep || 0) - keep;
  return {
    ...g,
    points: [],
    split: null,
    birth: at,
    y: top,
    wallRow: Math.max(-1, rowAt(top) - 1),
    radius,
    keep,
    drag: g.drag * (1.65 + Math.random() * 0.8),
    contact: 0.65 + Math.random() * 0.95,
    stretch: 0.5,
    ink: Math.ceil(g.ink * 0.5),
  };
}

function mark(g, to) {
  const end = Math.min(H - 1, rowAt(to));
  if (!g.ink || !g.contact || g.wallRow >= end) return;
  const x = g.x - originX;
  while (g.wallRow < end) {
    const row = ++g.wallRow;
    // A wider contact patch when the bulb swells. Only count each row once.
    const half = Math.floor(g.radius * (0.46 + 0.1 * Math.sin(g.phase + row * 0.16)));
    if (x < half || x >= W - half) continue;
    for (let j = -half; j <= half; j++) {
      const k = row * W + x + j;
      visits[k] = Math.min(255, visits[k] + g.ink);
    }
  }
  dirty = true;
}

export function land(g, floor) {
  if (g.ash) return;
  mark(g, g.contact === Infinity ? floor : Math.min(floor, movement(g, g.contact).contactY));
}

// Soften only the stain texture. Two passes along each axis give the ink
// a narrow horizontal spread and a longer, feathered vertical edge.
function spread(input, output, stride, count, radius) {
  const horizontal = stride === 1;
  for (let line = 0; line < input.length / count; line++) {
    const offset = horizontal ? line * W : line;
    let sum = 0;
    for (let pos = -radius; pos < count; pos++) {
      if (pos + radius < count) sum += input[offset + (pos + radius) * stride];
      if (pos > radius) sum -= input[offset + (pos - radius - 1) * stride];
      if (pos >= 0) output[offset + pos * stride] = sum / (2 * radius + 1);
    }
  }
}

const ink = new Float32Array(W * H);
const scratch = new Float32Array(W * H);
function paintStains() {
  visible = false;
  for (let i = 0; i < visits.length; i++) {
    const n = Math.max(0, visits[i] - 5 - grain[i] * 0.5);
    ink[i] = n ? (53 - grain[i] * 2) * (1 - Math.exp(-n / 86)) : 0;
    if (ink[i] > 0) visible = true;
  }
  if (!visible) return;
  spread(ink, scratch, 1, W, 2);
  spread(scratch, ink, 1, W, 4);
  spread(ink, scratch, W, H, 7);
  spread(scratch, ink, W, H, 10);
  const pixels = paint.createImageData(W, H);
  for (let i = 0; i < ink.length; i++) {
    if (!ink[i]) continue;
    const x = i % W,
      y = Math.floor(i / W);
    const edge = Math.min(1, x / 26, (W - 1 - x) / 26, y / 16, (H - 1 - y) / 24);
    const k = i * 4;
    pixels.data[k] = 92;
    pixels.data[k + 1] = 71;
    pixels.data[k + 2] = 55;
    pixels.data[k + 3] = ink[i] * edge * (1.18 - grain[i] * 0.032);
  }
  paint.putImageData(pixels, 0, 0);
}

export function drawWall(ctx, fade) {
  if (repaint) {
    repaint = false;
    paintStains();
  }
  if (!visible) return;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.globalAlpha = fade;
  ctx.drawImage(surface, originX, originY, W, H * rowHeight);
  ctx.restore();
}

export function slide(ctx, g, t, height, level) {
  const { x, y, v, loose, contactY } = movement(g, t);
  const floor = height - level(Math.round(x));
  mark(g, Math.min(floor, contactY));
  if (y >= floor) return false;
  const sinceSplit = g.split ? t - g.split.at : -Infinity;
  const separated = sinceSplit >= 0;
  const r = g.radius * (separated ? Math.sqrt(1 - g.split.fraction) : 1);
  // Capillary recoil shortens the thread after pinch-off. A detached head
  // rounds out, with a damped oscillation as the surface relaxes.
  const recoil = separated ? 1 - 0.76 * Math.exp(-sinceSplit * 14) : 1;
  const tail = extension(g, y, v, loose) * recoil;
  const wetness = Math.exp(-loose * 18);
  const phase = g.phase + t * 11;
  const pulse = 0.12 * Math.sin(phase + loose * 26) * Math.exp(-loose * 9);
  const bulb = (r * (1 + pulse)) / Math.sqrt(1 + tail / 36);
  const neck = Math.max(1, Math.round(tail + r * (1 + wetness * g.stretch * 0.6)));
  const bead = sinceSplit < 0 && sinceSplit > -0.12 ? g.split.radius * (1 + sinceSplit / 0.12) : 0;
  const cy = Math.round(y);
  // Offset the reflection toward the upper left and shade the lower rim.
  const light = ctx.createRadialGradient(
    x + 0.5 - bulb * 0.38,
    cy + 0.5 - bulb * 0.45,
    0,
    x + 0.5,
    cy + 0.5,
    bulb * 1.38,
  );
  const rust = g.d > 0.38;
  light.addColorStop(0, rust ? '#dab599' : '#cdd2d5');
  light.addColorStop(0.25, rust ? '#997255' : '#767e83');
  light.addColorStop(0.53, g.tint);
  light.addColorStop(0.78, rust ? '#41281d' : '#23272a');
  light.addColorStop(1, rust ? '#966e53' : '#858b8e');
  ctx.fillStyle = light;
  for (let j = -Math.round(bulb); j <= neck; j++) {
    const u = j / neck;
    const taper = 1.5 + (g.taper - 1.5) * wetness;
    const body =
      j <= 0
        ? bulb * Math.sqrt(Math.max(0, 1 - (j / bulb) ** 2))
        : bulb * (1 - u) ** taper * (1 + u * (taper - 0.4));
    const lobe = bead ? Math.sqrt(Math.max(0, bead ** 2 - (j - g.split.offset) ** 2)) : 0;
    // Ridges move along the wetted contour while the centre of mass falls vertically.
    const ripple = phase + j * 0.47;
    const width = Math.max(lobe, body * (1 + 0.17 * wetness * Math.sin(ripple)));
    const skew = wetness * Math.min(1.1, width * 0.29) * Math.cos(ripple * 0.7);
    const left = Math.round(skew - width + 0.45);
    const right = Math.round(skew + width - 0.45);
    ctx.fillRect(x + left, cy - j, right - left + 1, 1);
  }
  return true;
}
