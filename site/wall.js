// Fixed-size contact map. X is relative to the center of the text column,
// Y is relative to page height. One sample per crossed row, never per frame.
const W = 640,
  H = 384;
const visits = new Uint8Array(W * H);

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
  if (data) {
    try {
      const bytes = atob(data);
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

export function wet(g, width, height, settings) {
  const size = Math.sqrt(g.points.length);
  const start = Math.floor((g.y * H) / height);
  const index = start * W + Math.round(g.x - width / 2 + W / 2);
  const slick = Math.min(1, (visits[index] || 0) / 95);
  // Sample once per drop. Vary the silhouette over time without moving
  // its vertical axis or introducing new random noise on each frame.
  g.radius = Math.max(1, size * (0.37 + Math.random() * 0.17));
  g.taper = 1.35 + Math.random() * 1.7;
  g.phase = Math.random() * Math.PI * 2;
  g.bead = Math.random() < 0.42 ? 0.47 + Math.random() * 0.39 : 0;
  g.stretch = 0.45 + Math.random() * 1.03;
  // Viscous drag opposes gravity until the meniscus breaks. Heavier drops
  // slip more readily, as do drops entering a well-worn channel.
  g.drag = settings.adhesion * (3.3 + 10 / (size + 1)) * (1 - 0.28 * slick);
  g.contact = settings.adhesion * (0.24 + Math.random() * 0.38) * (1 - 0.32 * g.d);
  g.gravity = settings.gravity;
  g.wallRow = start;
  g.ink = settings.staining;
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

function mark(g, to, width, height) {
  const end = Math.min(H - 1, Math.floor((to * H) / height));
  if (!g.ink || !g.contact || g.wallRow >= end) return;
  const x = g.x - Math.round((width - W) / 2);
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

export function land(g, width, height, floor) {
  if (!g.ash) mark(g, Math.min(floor, movement(g, g.contact).contactY), width, height);
}

export function drawWall(ctx, fade) {
  if (repaint) {
    repaint = false;
    const pixels = paint.createImageData(W, H);
    visible = false;
    for (let i = 0; i < visits.length; i++) {
      const n = visits[i] - 5 - grain[i] * 0.5;
      if (n <= 0) continue;
      const a = Math.round((53 - grain[i] * 2) * (1 - Math.exp(-n / 86)));
      if (!a) continue;
      visible = true;
      const k = i * 4;
      pixels.data[k] = 92;
      pixels.data[k + 1] = 71;
      pixels.data[k + 2] = 55;
      pixels.data[k + 3] = a;
    }
    paint.putImageData(pixels, 0, 0);
  }
  if (!visible) return;
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = fade;
  ctx.drawImage(surface, Math.round((ctx.canvas.width - W) / 2), 0, W, ctx.canvas.height);
  ctx.globalAlpha = 1;
}

export function slide(ctx, g, t, width, height, level) {
  const { x, y, v, loose, contactY } = movement(g, t);
  const floor = height - level(Math.round(x));
  mark(g, Math.min(floor, contactY), width, height);
  if (y >= floor) return false;
  const r = g.radius;
  // The upper contact line lags behind the heavier bulb, stretching into a
  // narrow thread. Surface tension retracts the thread after detachment.
  const extension =
    Math.min(y - g.y, Math.min(37, v * 0.045) * g.stick * g.stretch) * Math.exp(-loose * 17);
  const neck = Math.max(1, Math.round(extension + r * (0.9 + 0.75 * g.stretch)));
  const bulb = (r * (1 + 0.09 * Math.sin(g.phase + t * 26))) / (1 + (0.31 * extension) / 24);
  const beadSize = g.bead ? Math.min(r * 0.48, extension * 0.085) : 0;
  const tint = g.d < 0.2 ? '#414548' : g.points[0].tint;
  for (let j = -Math.round(bulb); j <= neck; j++) {
    const u = j / neck;
    // A thinning filament may retain a smaller bead above the main drop.
    const body =
      j <= 0
        ? bulb * Math.sqrt(Math.max(0, 1 - (j / bulb) ** 2))
        : bulb * (1 - u) ** g.taper * (1 + u * (g.taper - 0.4));
    const bead = Math.sqrt(Math.max(0, beadSize ** 2 - (j - neck * g.bead) ** 2));
    const half = Math.max(0, Math.round(Math.max(body, bead) - 0.42));
    const span = 2 * half + 1;
    const left = x - half,
      top = Math.round(y) - j;
    ctx.fillStyle = tint;
    ctx.fillRect(left, top, span, 1);
    if (span >= 3 && g.d < 0.55) {
      ctx.fillStyle = '#62676a';
      ctx.fillRect(left, top, 1, 1);
    }
  }
  return true;
}
