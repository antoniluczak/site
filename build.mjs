import {
  mkdirSync,
  readdirSync,
  readFileSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { format, resolveConfig } from 'prettier';
import atlas from './site/atlas.js';

async function writeFormatted(file, source) {
  const config = await resolveConfig(file);
  writeFileSync(file, await format(source, { ...config, filepath: file }));
}

const courses = JSON.parse(readFileSync('teaching.json', 'utf8'));

const sections = {
  about: 'About',
  honors: 'Selected Achievements',
  teaching: 'Teaching materials (in polish)',
  profiles: 'Contact',
};
const miko = '<a href="https://mikomath.org/">MIKO</a>';
const link = (path, label) => `<a data-route href="${path}/">${label}</a>`;
const navigation = Object.entries(sections)
  .map(([path, label]) => link(path, label))
  .join('\n');

function pdfPath(file) {
  const name = file + '.pdf';
  if (
    /[/\\]/.test(name) ||
    !readFileSync('site/' + name)
      .toString('ascii', 0, 5)
      .startsWith('%PDF-')
  ) {
    throw new Error('Invalid PDF: ' + name);
  }
  return '../' + encodeURIComponent(name);
}

const pages = {
  '': `
    <p>Math & CS<br>University of Warsaw<br>Co-founder of ${miko}</p>
    <nav>${navigation}</nav>
  `,
  about: `
    <p>I'm a second year student of the joint studies in computer science and mathematics at the University of Warsaw</p>
    <p>During high school I mostly did math competitions and research on Euclidean geometry. Here is a funny paper I wrote:</p>
    <p><a href="${pdfPath('eucys')}">On Apollonian Cubics in a Triangle</a></p>
    <p>Right now I mostly enjoy tinkering with computers and making pretty things </p>
  `,
  honors: `
    <ul>
      <li>36th EUCYS - First place</li>
      <li>76th Polish Math Olympiad - Laureate</li>
      <li>National round of 36th EUCYS - First place</li>
      <li>46th Polish Math Research Contest for High School Students - First place</li>
      <li>75th Polish Math Olympiad - Finalist</li>
      <li>74th Polish Math Olympiad - Laureate</li>
      <li>16th Polish Junior Math Olympiad - Laureate</li>
    </ul>
  `,
  profiles: `
    <nav>
      <a href="mailto:antoni.luczak@mikomath.org">antoni.luczak@mikomath.org</a>
      <a href="https://www.linkedin.com/in/antoni-luczak/">Linkedin</a>
    </nav>
  `,
};

const perPage = 4;
const count = Math.max(1, Math.ceil(courses.length / perPage));
const slices = Array.from({ length: count }, (_, i) =>
  courses.slice(i * perPage, (i + 1) * perPage),
);
const teachingPath = (index) => (index ? 'teaching-' + (index + 1) : 'teaching');

function courseEntry({ title, file, date, venue }) {
  const url = pdfPath(file);
  return `
    <li>
      <a href="${url}">${title}</a>
      <small>${date} – ${venue}</small>
    </li>
  `;
}

for (const [index, entries] of slices.entries()) {
  const previous = index ? link('../' + teachingPath(index - 1), 'Prev') : '';
  const next = index < count - 1 ? link('../' + teachingPath(index + 1), 'Next') : '';

  pages[teachingPath(index)] = `
    <ul class="courses">${entries.map(courseEntry).join('\n')}</ul>
    <nav class="pager" aria-label="Teaching pages">
      <span class="prev">${previous}</span>
      <span class="counter">
        <span aria-current="page">${index + 1}</span> <span>/</span> <span>${count}</span>
      </span>
      <span class="next">${next}</span>
    </nav>
  `;
}

// Reserve the tallest slice at each wrapping breakpoint, even without JS.
function lines(text, width) {
  let used = 0,
    n = 1;
  for (const word of text.split(' ')) {
    const size = [...word].reduce((w, c) => w + atlas[c][0], 0);
    if (used && used + atlas[' '][0] + size > width) {
      n++;
      used = 0;
    }
    if (used) used += atlas[' '][0];
    used += size;
  }
  return n;
}
let rules = '',
  last = 0;
for (let w = 180; w <= 600; w++) {
  const rows = Math.max(
    ...slices.map((entries) =>
      entries.reduce(
        (n, { title, date, venue }) => n + lines(title, w) + lines(date + ' – ' + venue, w),
        0,
      ),
    ),
  );
  if (rows !== last) {
    rules += `
      @container (min-width: ${w}px) {
        .courses {
          min-height: calc(${rows}lh + ${perPage} * (var(--item-gap) + 3px));
        }
      }
    `;
  }
  last = rows;
}
await writeFormatted('site/reserve.css', rules);

const name = 'Antoni Łuczak';

for (const [path, body] of Object.entries(pages)) {
  const prefix = path ? '../' : './';
  const title = sections[path.split('-')[0]];
  const heading = path ? `<a href="../" aria-label="${name}, home" data-route>${name}</a>` : name;
  const main = `
    <main>
      <h1>${heading}</h1>
      <section class="${path ? 'inner' : 'home'}">
        ${title ? `<h2>${title}</h2>` : ''}
        ${body}
      </section>
    </main>
  `;

  for (const char of main.replace(/<[^>]+>|\n/g, '')) {
    if (!atlas[char]) throw Error(`Missing glyph: ${char}`);
  }

  mkdirSync('site/' + path, { recursive: true });
  await writeFormatted(
    'site/' + path + '/index.html',
    `<!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width,initial-scale=1">
        <title>${title ? title + ' – ' : ''}${name}</title>
        <link rel="preload" href="${prefix}type.ttf" as="font" crossorigin>
        <link rel="stylesheet" href="${prefix}style.css">
        <script type="module" src="${prefix}app.js"></script>
      </head>
      <body>
        ${main}
        <canvas aria-hidden="true"></canvas>
      </body>
    </html>`,
  );
}

// Remove obsolete archive pages when the list shrinks. Keep unrelated files.
for (const dir of readdirSync('site', { withFileTypes: true })) {
  if (!dir.isDirectory() || !/^teaching-[1-9]\d*$/.test(dir.name) || dir.name in pages) continue;

  const folder = `site/${dir.name}`;
  if (!readdirSync(folder).includes('index.html')) continue;

  const file = folder + '/index.html';
  const html = readFileSync(file, 'utf8');
  if (!html.includes('<ul class="courses"') || !html.includes('aria-label="Teaching pages"'))
    continue;

  unlinkSync(file);
  if (!readdirSync(folder).length) rmdirSync(folder);
}
