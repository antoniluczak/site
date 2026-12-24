import { writeFileSync, mkdirSync } from 'node:fs';
import { format, resolveConfig } from 'prettier';
import atlas from './site/atlas.js';

async function writeFormatted(file, source) {
  const config = await resolveConfig(file);
  writeFileSync(file, await format(source, { ...config, filepath: file }));
}

const courses = [
  ['Ciało na p^2 elementach', 'fp2', 'April 2025', 'MIKO'],
  ['Geometria w teorii liczb', 'geotl', 'December 2024', 'MIKO'],
  ['Fermat, Euler i Rzędy', 'euler', 'June 2024', 'OMJ camp, OM level'],
  ['Kąty w Okręgach', 'katy', 'June 2024', 'OMJ camp, OM level'],
  ['Równania diofantyczne', 'diofantyki', 'April 2024', 'MIKO'],
  ['Inwolucje', 'inwolucje', 'April 2024', 'MIKO'],
  ['Chińskie Twierdzenie o Resztach', 'CRT', 'January 2024', 'Poręba Wielka'],
  ['Funkcje arytmetyczne', 'sploty', 'January 2024', 'MIKO'],
  ['Trójliść (aka Kleiner, Puma)', 'trójliść', 'December 2023', 'MIKO'],
  ['Okrąg Wpisany i Środki Łuków', 'hiperbola', 'December 2023', 'Hiperbola math circle'],
  ['Nierówności w Teorii Liczb', 'Nierówności_w_Teorii_Liczb', 'November 2023', 'Poręba Wielka'],
  ['Rzędy, Generatory i nie tylko', 'Wykładniki_TL', 'September 2023', 'Poręba Wielka'],
  ['Małe Twierdzenie Fermata', 'hiperbola_2', 'January 2023', 'Hiperbola math circle'],
];

const sections = {
  about: 'About',
  teaching: 'Teaching materials',
  honors: 'Honors and achievements',
  profiles: 'Profiles',
};
const miko = '<a href="https://mikomath.org/">MIKO</a>';
const link = (path, label) => `<a data-route href="${path}/">${label}</a>`;
const navigation = Object.entries(sections)
  .map(([path, label]) => link(path, label))
  .join('\n');

const pages = {
  '': `
    <p>Mathematics and computer science<br>University of Warsaw<br>Co-founder of ${miko}</p>
    <nav>${navigation}</nav>
  `,
  about: `
    <p>I study at the University of Warsaw. <br>I co-founded ${miko}.</p>
    <p>I graduated from Stanisław Staszic <br>High School No. XIV in Warsaw.</p>
    <h2>Publication</h2>
    <a href="https://www.deltami.edu.pl/static/files/kupzm/2024/AntoniLuczak.pdf">O Krzywych Apoloniusza w Trójkącie</a>
  `,
  honors: `
    <ul>
      <li>Event and distinction pending <small>Year pending – placeholder</small></li>
    </ul>
  `,
  profiles: `
    <nav>
      <a href="mailto:antoni.luczak@mikomath.org">antoni.luczak@mikomath.org</a>
      <a href="https://discordapp.com/users/556191034351157280">Discord</a>
      <a href="https://www.facebook.com/profile.php?id=100024762285944">Facebook</a>
    </nav>
  `,
};

const perPage = 4;
const count = Math.ceil(courses.length / perPage);
const slices = Array.from({ length: count }, (_, i) =>
  courses.slice(i * perPage, (i + 1) * perPage),
);
const teachingPath = (index) => (index ? 'teaching-' + (index + 1) : 'teaching');

function courseEntry([title, file, date, place]) {
  const url = `https://mikomath.org/~aluczak/${encodeURIComponent(file)}.pdf`;
  return `
    <li>
      <a href="${url}">${title}</a>
      <small>${date} – ${place}</small>
    </li>
  `;
}

for (const [index, entries] of slices.entries()) {
  const previous = index ? link('../' + teachingPath(index - 1), 'Previous') : '';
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
        (n, [title, , date, venue]) => n + lines(title, w) + lines(date + ' – ' + venue, w),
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
