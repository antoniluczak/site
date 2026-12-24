import atlas from './atlas.js';
import {
  resize,
  reduced,
  finishFlight,
  save,
  wear,
  construct,
  release,
  material,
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

function present() {
  // Copy replaces the previous frame, including transparent cells. Nearest
  // sampling gives each device pixel the exact color of one grid cell.
  output.globalCompositeOperation = 'copy';
  output.imageSmoothingEnabled = false;
  output.drawImage(canvas, 0, 0, display.width, display.height);
}

function watchDensity() {
  const ratio = window.devicePixelRatio || 1;
  if (ratio !== layoutDensity) reflow();
  matchMedia(`(resolution: ${ratio}dppx)`).addEventListener('change', watchDensity, { once: true });
}

const main = document.querySelector('main');
let layoutDensity = window.devicePixelRatio || 1;
let layoutTop = 0;
let reflowTimer;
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
  layoutTop = Math.round(main.querySelector('h1').getBoundingClientRect().top + scrollY);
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

// Keep the old shapes anchored to the heading while the viewport changes.
// Only a different layout or zoom level needs new material. Adjacent integer
// grid origins can differ by one pixel when centering an odd-width line.
function reflow() {
  clearTimeout(reflowTimer);
  const oldCenter = Math.floor(canvas.width / 2);
  const oldTop = layoutTop;
  const next = measure();
  const dx = Math.floor(canvas.width / 2) - oldCenter;
  const dy = layoutTop - oldTop;
  for (const p of cells) {
    p.x += dx;
    p.y += dy;
  }
  const density = window.devicePixelRatio || 1;
  const changed =
    density !== layoutDensity ||
    cells.length !== next.length ||
    cells.some((p, i) => Math.abs(p.x - next[i].x) > 1 || Math.abs(p.y - next[i].y) > 1);
  if (reduced.matches && changed) {
    layoutDensity = density;
    cells = next;
  } else if (!changed) {
    // Retain original wear, reclaimed metal and any ongoing construction.
    cells.forEach((p, i) => {
      p.x = next[i].x;
      p.y = next[i].y;
    });
  } else {
    // One transition per resize gesture, even when crossing several breakpoints.
    reflowTimer = setTimeout(() => {
      const now = performance.now();
      release(
        cells.filter((p) => !p.name),
        now,
        true,
      );
      construct(
        next.filter((p) => !p.name),
        now,
        true,
      );
      cells = next;
      layoutDensity = density;
      schedule();
    }, 85);
  }
  schedule();
}

function schedule() {
  if (!pending) pending = requestAnimationFrame(draw);
}

function draw(now) {
  pending = 0;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  let more = material(ctx, now);
  for (const p of cells) {
    if (p.start > now) {
      more = true;
      continue;
    }
    ctx.fillStyle = hover && p.link === hover ? '#70452f' : p.tint;
    ctx.fillRect(p.x, p.y, 1, 1);
    if (p.flake) {
      ctx.fillStyle = '#70452f';
      ctx.fillRect(p.x + (p.u % 2 ? 1 : -1), p.y + 1, 1, 1);
    }
  }
  sediment(ctx, now);
  present();
  if (more) schedule();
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
  clearTimeout(reflowTimer);
  layoutDensity = window.devicePixelRatio || 1;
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
    ['adhesion', 0, 1.5, 0.05],
    ['staining', 0, 30, 1],
    ['retention', 0, 0.3, 0.001],
    ['cohesion', 0, 1.5, 0.05],
    ['aging', 1, 30, 1],
    ['delay', 0, 500, 10],
    ['build', 10, 500, 10],
  ]) {
    const label = document.createElement('label');
    label.innerHTML = '<span></span><input type="range">';
    const input = label.lastChild;
    Object.assign(input, { min, max, step, value: settings[name] });
    input.oninput = () => {
      settings[name] = +input.value;
      label.firstChild.textContent = name + ' ' + input.value;
    };
    input.oninput();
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
  hover = e.target.closest('a');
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
