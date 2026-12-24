# Antoni Łuczak

## Upload to the VPS

1. Back up your current web folder. Extract `portfolio-vps.zip` locally.
2. Copy the extracted files **and subdirectories** into the directory that already contains your homepage. Replace `index.html`. The new `index.html` must sit at the same level as the old one.
3. Keep your existing PDFs there. The teaching links still point to files on `mikomath.org/~aluczak/`. The ZIP only contains the website.
4. Refresh the browser. Check the homepage, open Teaching materials, and refresh a numbered page to test direct access.

No VPS startup command, Node installation, database or rewrite rules are required. The server needs its normal static file support, including directory indexes (`about/` serves `about/index.html`) and a JavaScript MIME type such as `text/javascript` for `.js`. The visitor's browser runs the simulation. Without JavaScript, the static text and links still work. Allow same-origin scripts and fonts if you have a restrictive content security policy.

The upload ZIP excludes the development panel. After the development setup below, run `npm run release` locally to rebuild all pages and create a fresh ZIP. The authoring files and tests stay off the server.

## Optional local preview

Run from the unzipped portfolio directory with Python 3.

    python3 -m http.server 3000 --directory site

Open http://localhost:3000/ in a browser. The generated site is included. No package installation is required. With npm and Python 3 installed, npm start also works and binds to all network interfaces. Serve the contents of site/ at the domain root or a subdirectory such as /~aluczak/. Keep directory URLs with trailing slashes.

## Try it

Follow Teaching materials, try Next, then click the name. The letters fall and a small fraction stays. Use Shift+D to toggle the development panel and Escape to close it. Visit 30 shows severe wear. Almost full and Reveal test the final coverage threshold. Choose Overflow to see material cover the page. Close the panel after Reveal or Overflow, then activate the white refresh_ lettering inside the pile. Reset clears local wear, wall marks and sediment. Aging scales the wear from destroyed material and the simulated month increment. Times are milliseconds. Sliders last until reload. The packaging script removes the panel and shortcut from the upload ZIP.

The simulation uses the current browser origin's local storage key aluczak.metal.v3. A new tab session without the session marker or a gap over 30 minutes at load counts as a visit. Normal route changes contribute destroyed material separately. The seed and cumulative wear reconstruct each name cell. Reloading during drainage completes cleanup. Multiple tabs can overwrite each other's state.

## Development setup and formatting

The generated website runs without development dependencies. To edit and rebuild it, run `npm ci` once locally to install the pinned Prettier version. The HTML, responsive CSS and glyph generators format their output automatically.

For the full formatting toolchain on macOS or Linux, run these commands from the project directory.

    npm ci
    python3 -m venv .venv
    source .venv/bin/activate
    python3 -m pip install -r requirements-dev.txt

Use `npm run format` to apply the convention and `npm run format:check` to check without writing changes. Activate the virtual environment in each new shell. Python Playwright and FontTools are separate dependencies for browser testing and font generation.

| Files | Formatter | Indentation | Target line width |
| --- | --- | --- | --- |
| JavaScript, CSS, JSON | Prettier | 2 spaces | 100 |
| HTML | Prettier | 2 spaces | 140 to keep inline links readable |
| Python | Ruff | 4 spaces | 100 |

Use UTF-8, LF line endings and a final newline. JavaScript uses single quotes and semicolons. Python uses double quotes. Keep the paired `// dev:start` and `// dev:end` comments around development-only JavaScript. The release script uses them to omit the panel.

## Edit the text

Open `build.mjs`, change the source, then run `node build.mjs` from the portfolio directory. Reload the browser. The generated HTML files will be overwritten each time you build.

| To change | Edit in `build.mjs` |
| --- | --- |
| Name | The `name` constant, also used in the home link’s accessible label |
| Home introduction | First entry of `pages`, with the empty key |
| Section labels and headings | `sections` values. Keep the keys for the existing URLs. |
| Biography, publication, honors and contacts | `pages.about`, `pages.honors` and `pages.profiles` |
| MIKO link | `miko` |
| Entries per page | `perPage`, currently 4 |

### Teaching materials

Edit only [teaching.json](teaching.json). Copy an entry to the top of the list for a new lecture, keeping a comma between entries. The display order matches the file.

```json
{
  "title": "Ciało na p^2 elementach",
  "file": "fp2",
  "date": "April 2025",
  "venue": "MIKO"
}
```

Use the PDF filename without the extension. For example, `fp2` links to `https://mikomath.org/~aluczak/fp2.pdf`.

Run `npm run build` to preview the changes locally, or `npm run release` to rebuild and package them for upload. The generator groups the entries four at a time, updates the counters and links, reserves space for the tallest page and removes obsolete local pages. If the archive shrinks, remove obsolete numbered pages from the VPS too. Uploading a ZIP over existing files leaves old files in place.

The existing publication and all 13 teaching files responded with PDF data during the original check. Dates follow the source, including January 2023 for Małe Twierdzenie Fermata. Honors awaits real entries. Confirm the biography and social accounts before publication. Discord blocked the automated check of the original link.

## Project structure

| File | Purpose |
| --- | --- |
| `teaching.json` | All teaching materials in display order. |
| `build.mjs` | Content and static HTML generator. Run with Node.js. |
| `site/index.html`, `site/*/index.html` | Generated pages. The links work with JavaScript disabled. |
| `site/style.css` | Layout, typography, underlines, mobile rules and developer panel. Change the main width in `main`, list spacing in `--item-gap`, and navigation spacing in `.pager`. |
| `site/reserve.css` | Generated container queries that reserve space for the tallest teaching page at each width. |
| `site/app.js` | DOM measurements, native selection, canvas drawing, navigation and developer controls. In `navigate()`, the current number and list change while shared links, slash and total keep their original elements and material. |
| `site/metal.js` | Physics, corrosion, sediment, cleanup and browser storage. |
| `site/wall.js` | Wall drag, droplet shape, contact trails and their saved intensity. |
| `release.py` | Creates the static upload archive with the development UI removed. |
| `type.py` | Original bitmap glyph source. Run with Python and FontTools installed to regenerate `site/type.ttf` and `site/atlas.js`, then run `node build.mjs`. |
| `verify.py` | Chromium checks for layout, navigation and material behavior. |

CSS and browser JavaScript changes only need a reload. If the builder reports an unsupported character, add the glyph in `type.py` or change the text. Each atlas entry pairs a pixel advance with integer coordinates relative to the baseline. The font has a 20px em and 15px ascent. Keep those metrics when replacing the type or update `measure()` in `app.js` and the CSS. The physics module accepts positioned cells independently of the font.

## Tune the simulation

Use Shift+D to experiment. To keep a change across reloads, edit `settings` near the top of `site/metal.js`. The slider ranges are in `development()` in `site/app.js`.

| Setting | Default | Effect |
| --- | ---: | --- |
| `gravity` | 3600 | Larger values make drops fall faster. |
| `adhesion` | 1.7 | More wall drag, longer contact and more stretch at higher values. Zero lets drops fall freely. |
| `staining` | 1 | Contact count added per pass. Use 0 to stop adding marks or 15 to preview aging quickly. |
| `retention` | 0.018 | Base fraction of released material kept on the floor. Try 0.1 to see deposits grow faster. |
| `cohesion` | 1 | Controls how quickly cells gather into drops. |
| `aging` | 1 | Multiplies wear from material released and the simulated month increment. |
| `delay` | 200 | Milliseconds before reconstruction begins. |
| `build` | 1000 | Milliseconds over which new cells appear at random. |

For finer changes in `site/metal.js`, edit `wear()` for visit and time sensitivity, `palette` for colors, and `fall()` for sag and drop motion.

### Droplets and the wall

Each fragment gathers into a drop that travels straight down. In `site/wall.js`, `wet()` samples wall grip and contact duration. Some drops slide all the way down. Others break free and accelerate from their current speed. Adjust the radius threshold and probability in `split()` to control how often a stretched drop leaves a smaller, slower bead behind. The two drops share the original sediment budget. `extension()` controls thread length and `slide()` draws the irregular contour and radial reflection. Rust flakes fall independently.

The 640 × 640 contact map stays centered on the name and starts 32 CSS pixels above its heading box. Each row covers two CSS pixels. Older maps are converted once using the page height at first load. The original viewport dimensions were never saved, so that initial alignment is approximate. In `wet()`, the thin name underline leaves four times the usual ink per contact. In `paintStains()`, the last argument to each `spread()` call controls how far the marks diffuse horizontally or vertically. The text, droplets and pile stay sharp.

Resizing and zooming reposition the existing text and wall immediately. Only navigation triggers melting and reconstruction. Resizing leaves wear, deposits and marks intact.

A drop increments counters across its estimated contact width once per row crossed while touching the wall, so frame rate does not control how quickly the page stains. In `drawWall()`, the threshold varies with surface grain. The first few passes remain invisible and repeated contact slowly develops a faint brown trace. Old tracks have slightly lower drag. The map is saved with the pile for this browser and origin. Cleanup washes it away. Reduced motion applies the accumulated contact without animating the fall.

### Shape and cleanup of the pile

Edit the `pile` object near the top of `site/metal.js`. Positions use CSS pixels. Use **Shift+D → Reveal** or **Overflow** after reloading to generate a new pile with the current settings. These presets replace the saved deposit in this browser.

| Parameter | Default | Effect |
| --- | ---: | --- |
| `spread` | 120 | Width of the local scatter around each drop. Larger values spread debris farther from the source. |
| `scatter` | 0.25 | Fraction that scatters across the entire floor. The rest falls near the outgoing text. |
| `roughness` | 3 | Maximum local step before grains roll to a neighboring column. Increase for a more jagged surface. Use a positive integer. |
| `clearance` | 32 | Gap below the main text area to the baseline of `refresh_`. Smaller values move the word higher and delay discovery. |
| `minimumRise` | 44 | Minimum distance of the baseline above the floor on short screens. |
| `skin` | 8 | Number of surface cells whose individual colors are retained per column. |

`deposit()` uses the impact position and neighboring column heights. The word has no influence on where particles land. `resize()` positions it, and `check()` enables the button once all strokes have a dark surround. `sediment()` paints the growing pile over the page and handles the 950ms cleanup animation. The pile can reach the full canvas height. Each column keeps its distance from the page center in CSS pixels. Zooming or resizing crops or reveals the outer columns without resampling the stored material. The clue height is set once per cleanup cycle. Browser zoom still magnifies the page. A pile already damaged by an earlier release retains its saved shape until cleanup or Reset. If an earlier saved surface looks too smooth, use Reset for a fresh start. This clears the current browser's wear and pile.

## Browser verification

With Python Playwright, /usr/bin/chromium and the server on port 3000, run these from the project directory in a second shell.

    mkdir -p test-root
    ln -s ../site test-root/~aluczak
    python3 -m http.server 3031 --directory test-root &
    python3 verify.py

The suite uses isolated browser storage. It tests root and nested paths, history, new tabs, clipboard, idle frames, viewport widths, cleanup, persistence, reduced motion and script-free pages. Viewport sweeps approximate zoom by reducing the available CSS width. Native mobile selection handles and browser-specific zoom behavior still need physical device review.
