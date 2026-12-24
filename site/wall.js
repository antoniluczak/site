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

// A small sample of grains leaves a faint trace along its actual path.
// Walk each sampled track once at impact, independent of the frame rate.
export function trace(x, y, distance, slope, amount) {
  const end = Math.min(H - 1, rowAt(y + distance));
  for (let row = Math.max(0, rowAt(y)); row <= end; row++) {
    const dy = Math.max(0, originY + row * rowHeight - y);
    const col = Math.round(x + slope * dy) - originX;
    if (col < 0 || col >= W) continue;
    const k = row * W + col;
    visits[k] = Math.min(255, visits[k] + amount);
    dirty = true;
  }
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
