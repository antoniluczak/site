import atlas from './atlas.js';
import {
  resize,
  finishFlight,
  save,
  wear,
  construct,
  release,
  material,
  movingBounds,
  sediment,
} from './metal.js';

// dev:start
import { debug, settings, status } from './metal.js';
let panel;
// dev:end
// Physics and text layout share a CSS-pixel grid. Only the final display
// buffer changes resolution when moving between displays or zoom levels.
const display = document.querySelector('canvas');
const output = display.getContext('2d');
const canvas = document.createElement('canvas');
const ctx = canvas.getContext('2d');

function sizeDisplay() {
  const ratio = window.devicePixelRatio || 1;
  const width = Math.round(canvas.width * ratio);
  const height = Math.round(canvas.height * ratio);
  if (display.width !== width) display.width = width;
  if (display.height !== height) display.height = height;
}

let previousRadius = 0;
function present(full) {
  // At high DPI the empty margins can contain millions of device pixels.
  // Refresh only the moving centre and the accumulated strip at the bottom.
  const { radius, bottom } = movingBounds();
  const half = Math.max(
    radius,
    previousRadius,
    canvas.width / 2 - left,
    left + lettering.width - canvas.width / 2,
  );
  previousRadius = radius;
  output.save();
  if (!full && half < canvas.width / 2) {
    const inset = Math.floor(((canvas.width / 2 - half) * display.width) / canvas.width);
    const depth = Math.ceil((bottom * display.height) / canvas.height);
    output.beginPath();
    output.rect(inset, 0, display.width - 2 * inset, display.height);
    output.rect(0, display.height - depth, display.width, depth);
    output.clip();
  }
  output.clearRect(0, 0, display.width, display.height);
  output.imageSmoothingEnabled = false;
  output.drawImage(canvas, 0, 0, display.width, display.height);
  output.restore();
}

function watchDensity() {
  const ratio = window.devicePixelRatio || 1;
  sizeDisplay();
  schedule();
  matchMedia(`(resolution: ${ratio}dppx)`).addEventListener('change', watchDensity, { once: true });
}

const main = document.querySelector('main');
let cells = [],
  pending = 0,
  hover,
  sequence = 0;
const documents = new Map();

// Compute glyph topology once, outside the navigation path.
for (const [, points] of Object.values(atlas)) {
  for (const point of points) {
    const [a, b] = point;
    point[2] = Number(
      points.filter(([m, n]) => Math.abs(a - m) + Math.abs(b - n) === 1).length < 3,
    );
  }
}

function read(url) {
  if (!documents.has(url))
    documents.set(
      url,
      fetch(url)
        .then(async (response) => {
          if (!response.ok) throw Error(response.status);
          return new DOMParser().parseFromString(await response.text(), 'text/html');
        })
        .catch(() => null),
    );
  return documents.get(url);
}

function preload() {
  for (const link of main.querySelectorAll('[data-route]')) read(link.href);
}

// Shared groups survive navigation. The current page number changes like body text.
function materialGroup(element, text) {
  if (element.hasAttribute('aria-current')) return 'body';
  if (element.closest('.pager')) return 'pager:' + text;
  if (element.closest('h1')) return 'name';
  if (element.closest('h2')) return 'heading:' + element.innerText;
  return 'body';
}

// DOM ranges supply line wrapping, baseline and selection. Material identity
// uses local glyph coordinates so a change of position never changes name wear.
function measure(transition = false) {
  const w = document.documentElement.clientWidth,
    h = Math.max(innerHeight, main.offsetHeight);
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  display.style.width = `${w}px`;
  display.style.height = `${h}px`;
  sizeDisplay();
  resize(w, h);
  const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
  const range = new Range(),
    result = [];
  let node;
  while ((node = walker.nextNode())) {
    if (!node.data.trim()) continue;
    const el = node.parentElement,
      link = el.closest('a'),
      name = !!el.closest('h1');
    const scale = parseFloat(getComputedStyle(el).fontSize) / 20;
    const base = name || link || el.closest('h2') ? 0 : el.closest('small') ? 2 : 1;
    const group = materialGroup(el, node.data);
    for (let id = 0; id < node.length; id++) {
      range.setStart(node, id);
      range.setEnd(node, id + 1);
      const box = range.getBoundingClientRect();
      if (!box.width) continue;
      const x = Math.round(box.left + scrollX),
        y = Math.round(box.top + scrollY + 15 * scale);
      // Inline HTML may wrap at a space when the template is formatted.
      const char = node.data[id];
      const [advance, points] = atlas[char.trim() ? char : ' '];
      const add = (u, v, line = false, edge = 1) => {
        const p = {
          x: x + u,
          y: y + v,
          u,
          v,
          id,
          name: !line && name,
          group: line && name ? 'strip' : group,
          link,
          base,
          start: 0,
          edge,
        };
        if (!transition || p.group !== 'body') wear(p);
        result.push(p);
      };
      for (const [a, b, edge] of points) {
        for (let i = 0; i < scale; i++)
          for (let j = 0; j < scale; j++) add(a * scale + i, b * scale + j, false, edge);
      }
      if (link) for (let i = 0; i < advance * scale; i++) add(i, name ? 8 : 5, true, 0);
    }
  }
  return result;
}

// A resize only moves glyphs. Preserve wear and any navigation animation
// still in progress when the same cells wrap onto different lines.
function reflow() {
  const next = measure();
  if (cells.length === next.length) {
    cells.forEach((cell, index) => {
      cell.x = next[index].x;
      cell.y = next[index].y;
    });
  } else {
    cells = next;
  }
  schedule();
}

function schedule() {
  dirty = true;
  if (!pending) pending = requestAnimationFrame(draw);
}

// Rasterize each letter pixel once as it appears. Keep the original cell
// order for layout, selection and the next release.
const lettering = document.createElement('canvas');
const ink = lettering.getContext('2d');
let queue = [],
  drawn = 0,
  dirty = true,
  left = 0,
  top = 0;

function drawLetters(now) {
  if (dirty) {
    dirty = false;
    queue = cells.slice().sort((a, b) => a.start - b.start);
    drawn = 0;
    left = canvas.width;
    top = canvas.height;
    let right = 0,
      bottom = 0;
    for (const p of cells) {
      left = Math.min(left, p.x - 1);
      top = Math.min(top, p.y);
      right = Math.max(right, p.x + 2);
      bottom = Math.max(bottom, p.y + 2);
    }
    lettering.width = Math.max(1, right - left);
    lettering.height = Math.max(1, bottom - top);
  }
  while (drawn < queue.length && queue[drawn].start <= now) {
    const p = queue[drawn++];
    ink.fillStyle = hover && p.link === hover ? '#70452f' : p.tint;
    ink.fillRect(p.x - left, p.y - top, 1, 1);
    if (p.flake) {
      ink.fillStyle = '#70452f';
      ink.fillRect(p.x - left + (p.u % 2 ? 1 : -1), p.y - top + 1, 1, 1);
    }
  }
  ctx.drawImage(lettering, left, top);
  return drawn < queue.length;
}

function draw(now) {
  pending = 0;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const moving = material(ctx, now);
  const full = dirty;
  const more = drawLetters(now) || moving;
  sediment(ctx, now);
  present(full);
  if (more && !pending) pending = requestAnimationFrame(draw);
  // dev:start
  else if (panel) panel.querySelector('output').value = status();
  // dev:end
}

async function navigate(url, historyMove = false) {
  const current = ++sequence;
  const doc = await read(url);
  if (sequence !== current) return;
  if (!doc) {
    location.assign(url);
    return;
  }
  const previous = cells;
  if (!historyMove) history.pushState(null, '', url);
  document.title = doc.title;
  // Retain the h1 and its text node when adding or removing the home link.
  const h = main.querySelector('h1'),
    a = h.querySelector('a'),
    next = doc.querySelector('h1 a');
  if (next && !a) {
    const anchor = next.cloneNode(false);
    anchor.append(h.firstChild);
    h.append(anchor);
  } else if (!next && a) h.replaceChildren(a.firstChild);
  const incoming = doc.querySelector('section').cloneNode(true);
  const pager = main.querySelector('.pager');
  if (pager && incoming.querySelector('.pager')) {
    main.querySelector('.courses').replaceWith(incoming.querySelector('.courses'));
    for (const slot of ['.prev', '.next', '[aria-current]']) {
      const target = pager.querySelector(slot),
        source = incoming.querySelector(slot);
      if (target.textContent !== source.textContent) target.replaceChildren(...source.childNodes);
      else if (target.firstElementChild)
        target.firstElementChild.href = source.firstElementChild.getAttribute('href');
    }
  } else {
    main.querySelector('section').replaceWith(incoming);
    scrollTo(0, 0);
  }
  getSelection().removeAllRanges();
  hover = null;
  cells = measure(true);
  const old = new Set(previous.map((p) => p.group)),
    fresh = new Set(cells.map((p) => p.group));
  // Keep the exact settled cells, including reused metal and in-progress
  // construction, on every retained pager element.
  const retained = new Map();
  for (const p of previous)
    if (p.group.startsWith('pager:')) {
      if (!retained.has(p.group)) retained.set(p.group, []);
      retained.get(p.group).push(p);
    }
  for (const group of retained.values()) group.reverse();
  cells = cells.map((p) => retained.get(p.group)?.pop() ?? p);
  const now = performance.now();
  release(
    previous.filter((p) => p.group === 'body' || !fresh.has(p.group)),
    now,
  );
  for (const p of cells) if (p.name) wear(p);
  construct(
    cells.filter((p) => p.group === 'body' || !old.has(p.group)),
    now,
  );
  preload();
  schedule();
  save();
}

// dev:start
function development() {
  if (panel) {
    panel.remove();
    panel = null;
    return;
  }
  panel = document.createElement('aside');
  panel.innerHTML = '<strong>Material development</strong><br><output></output>';
  for (const [name, min, max, step] of [
    ['gravity', 600, 9000, 100],
    ['drift', 0, 0.2, 0.005],
    ['staining', 0, 30, 1],
    ['retention', 0, 3, 0.001],
    ['aging', 1, 30, 1],
    ['delay', 0, 500, 10],
    ['build', 10, 2000, 10],
  ]) {
    const label = document.createElement('label');
    label.innerHTML = '<span></span><input type="range">';
    const input = label.lastChild;
    Object.assign(input, { min, max, step, value: settings[name] });
    const showValue = () => {
      label.firstChild.textContent = name + ' ' + settings[name];
    };
    input.oninput = () => {
      settings[name] = +input.value;
      showValue();
    };
    showValue();
    panel.append(label);
  }
  for (const action of [
    '+ Visit',
    'Visit 30',
    '+ Month',
    'Almost full',
    'Reveal',
    'Overflow',
    'Clean up',
    'Reset',
    'Close',
  ]) {
    const b = document.createElement('button');
    b.textContent = action;
    b.onclick = () => (action === 'Close' ? development() : debug(action));
    panel.append(b);
  }
  document.body.append(panel);
  schedule();
}
// dev:end
await document.fonts.load('20px Okrag');
await document.fonts.ready;
cells = measure();
watchDensity();
save();
preload();
document.body.classList.add('on');
main.addEventListener('pointerover', (e) => {
  const link = e.target.closest('a');
  if (hover === link) return;
  hover = link;
  schedule();
});
main.addEventListener('pointerleave', () => {
  hover = null;
  schedule();
});
// An existing selection can survive a normal link click. Only suppress a
// click if this pointer gesture actually dragged out a text selection.
let press;
main.addEventListener('pointerdown', (event) => {
  const selection = getSelection();
  press = {
    x: event.clientX,
    y: event.clientY,
    anchor: selection.anchorNode,
    start: selection.anchorOffset,
    focus: selection.focusNode,
    end: selection.focusOffset,
  };
});
main.addEventListener('pointercancel', () => {
  press = null;
});
main.addEventListener('click', (e) => {
  const start = press;
  press = null;
  const a = e.target.closest('[data-route]');
  if (!a || e.defaultPrevented || e.button || e.ctrlKey || e.shiftKey || e.altKey || e.metaKey)
    return;
  e.preventDefault();
  const selection = getSelection();
  if (
    e.detail &&
    start &&
    !selection.isCollapsed &&
    Math.hypot(e.clientX - start.x, e.clientY - start.y) > 3 &&
    (selection.anchorNode !== start.anchor ||
      selection.anchorOffset !== start.start ||
      selection.focusNode !== start.focus ||
      selection.focusOffset !== start.end)
  )
    return;
  navigate(a.href);
});
addEventListener('popstate', () => navigate(location.href, true));
addEventListener('resize', reflow);
addEventListener('metalchange', () => {
  cells.forEach((p) => {
    p.reused = 0;
    wear(p);
  });
  schedule();
});
addEventListener('pagehide', finishFlight);

// dev:start
addEventListener('keydown', (e) => {
  if ((e.shiftKey && e.code === 'KeyD') || (panel && e.key === 'Escape')) development();
});
// dev:end
