# Antoni Łuczak

## Publish from GitHub

Keep the Git checkout and backups **outside the web root**. The public directory only needs the release files, your PDFs and any other intentionally public assets. In these examples `$HOME/public_html` is a placeholder for the directory that currently serves `https://mikomath.org/~aluczak/`. Check the actual path before copying anything. Use the account that owns the site.

### First deployment on the VPS

The VPS needs Git, Python 3 and unzip for publishing. It serves ordinary static files. No running application process, Node installation, database or rewrite rules are required. The web server should serve directory indexes and JavaScript modules with a JavaScript MIME type.

1. Back up the current directory, including hidden files. Check that the backup contains the old homepage, PDFs and any server configuration. Keep a second copy off the VPS.

    ```sh
    WEB="$HOME/public_html"
    mkdir -p "$HOME/site-backups"
    cp -a "$WEB" "$HOME/site-backups/before-portfolio-$(date +%Y%m%d-%H%M%S)"
    ```

2. Clone into a separate directory and inspect the release contents before publishing.

    ```sh
    git clone https://github.com/antoniluczak/site.git "$HOME/portfolio-src"
    cd "$HOME/portfolio-src" && python3 release.py && unzip -l portfolio-vps.zip
    ```

3. Check for filename conflicts. Keep the existing PDFs in place, including the original filenames and case. Move obsolete HTML, CSS and scripts that are no longer needed out of the web root once backed up. Preserve any required server configuration. If an old index file has priority over `index.html`, move it to the backup area.

    ```sh
    cd "$HOME/portfolio-src" && unzip -o portfolio-vps.zip -d "$WEB"
    ```

4. Refresh the homepage. Test a direct load of `/~aluczak/teaching-2/`, a PDF link and a return to the homepage. Shift+D should do nothing in production. The ZIP strips the development code. Serving the checkout directly would expose the development panel.

### Subsequent updates

**Locally**, edit `build.mjs` for page content, `teaching.json` for the teaching list or `site/metal.js` for simulation settings. Run `npm ci` once after cloning and again if the lockfile changes. Rebuild and preview with `npm run build && npm start`. After testing, stop the preview with Ctrl+C and commit the source and generated site together.

```sh
git add build.mjs teaching.json site/
git diff --cached --stat
git commit -m "feat: update teaching materials"
git push origin main
```

Upload any new PDF separately to the existing public directory before publishing the links. For example, run `scp fp2.pdf aluczak@your-vps:public_html/` with your own SSH host and path. The current generator links to PDFs at `https://mikomath.org/~aluczak/`.

**On the VPS**, run the following after each push. Adjust the destination once to match your server.

```sh
cd "$HOME/portfolio-src" &&
  git pull --ff-only origin main &&
  python3 release.py &&
  unzip -o portfolio-vps.zip -d "$HOME/public_html"
```

The Python script packages the committed `site/` without the development UI. The ZIP is generated locally on the VPS and ignored by Git. Extraction overwrites matching files and leaves unrelated files alone. If a route disappears, remove its obsolete generated HTML separately after checking for other files. Avoid a blanket sync with deletion because the teaching PDFs live outside Git. To roll back a later update, revert the offending commit locally, push and repeat the same deployment. For the original site, restore the verified backup.

For manual deployment without Git on the VPS, run `npm run release` locally and upload the extracted **contents** of `portfolio-vps.zip`, including subdirectories.

## Optional local preview

Run from the unzipped portfolio directory with Python 3.

    python3 -m http.server 3000 --directory site

Open http://localhost:3000/ in a browser. The generated site is included. No package installation is required. With npm and Python 3 installed, npm start also works and binds to all network interfaces. Serve the contents of site/ at the domain root or a subdirectory such as /~aluczak/. Keep directory URLs with trailing slashes.

## Try it

Follow Teaching materials, try Next, then click the name. The letters fall and a small fraction stays. Use Shift+D to toggle the development panel and Escape to close it. Visit 30 shows severe wear. Almost full and Reveal test the final coverage threshold. Choose Overflow to see material cover the page. Close the panel after Reveal or Overflow, then activate the white “you must be really bored” lettering inside the pile. Reset clears local wear, wall marks and sediment. Aging scales the wear from destroyed material and the simulated month increment. Times are milliseconds. Sliders last until reload. The packaging script removes the panel and shortcut from the upload ZIP.

### Browser state and rust

The simulation saves JSON in `localStorage` under `aluczak.metal.v3`. It includes a random seed, timestamps, visit and wear counters, residual corrosion, the wall map, pile depths, surface colors and cleanup state. Buried layers are reconstructed from their depths. Falling particles and slider values are temporary. Each browser profile and origin (scheme, host and port) has its own state. Paths on the same origin share storage. Nothing is sent to GitHub or the VPS. Concurrent tabs can overwrite each other's changes.

The same key in `sessionStorage` marks the current tab session. At load, a missing marker or a gap of more than 30 minutes since the last save adds a visit. Elapsed days are updated at load. Internal navigation adds wear through destroyed text. A normal refresh does not reset anything.

In `site/metal.js`, `wear()` reconstructs rust from the saved seed, character position and pixel coordinates. Coarse 3 × 3 patches give neighboring pixels similar wear. Finer variation and extra edge wear break up the patches. Each additional visit adds 0.025 to the age factor, time adds 0.046 times the square root of elapsed days, and destroyed cells add up to 0.13. Body text receives 73% of the age contribution applied to the name. Reclaimed grains can bring their own wear. The tint shifts toward brown past 0.38 wear, and some pixels above 0.62 develop flakes. The background marks are a separate effect.

- **Clean up** or the buried **you must be really bored** link drains the pile and clears the wall. It keeps the seed and a small rust residue.
- **Shift+D → Reset** in the development version starts fresh with a new seed. Slider changes last until reload.
- **Production** users can close all tabs for the site, then clear site data for that origin in browser settings. This can affect other pages and sessions on the same host. For a targeted reset, close other portfolio tabs and run this in the console of the open portfolio page. This removes the two simulation keys after the page makes its final save.

```js
window.addEventListener('pagehide', () => {
  localStorage.removeItem('aluczak.metal.v3');
  sessionStorage.removeItem('aluczak.metal.v3');
}, { once: true });
location.reload();
```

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
| `site/wall.js` | Saved wall texture and faint traces from falling ash. |
| `release.py` | Creates the static upload archive with the development UI removed. |
| `type.py` | Original bitmap glyph source. Run with Python and FontTools installed to regenerate `site/type.ttf` and `site/atlas.js`, then run `node build.mjs`. |
| `verify.py` | Chromium checks for layout, navigation and material behavior. |

CSS and browser JavaScript changes only need a reload. If the builder reports an unsupported character, add the glyph in `type.py` or change the text. Each atlas entry pairs a pixel advance with integer coordinates relative to the baseline. The font has a 20px em and 15px ascent. Keep those metrics when replacing the type or update `measure()` in `app.js` and the CSS. The physics module accepts positioned cells independently of the font.

## Tune the simulation

Use Shift+D to experiment. To keep a change across reloads, edit `settings` near the top of `site/metal.js`. The slider ranges are in `development()` in `site/app.js`.

| Setting | Default | Effect |
| --- | ---: | --- |
| `gravity` | 3600 | Larger values make ash fall faster. |
| `drift` | 0.075 | Maximum sideways drift per pixel fallen. Set to 0 for vertical paths. |
| `staining` | 1 | Contact count added per pass. Use 0 to stop adding marks or 15 to preview aging quickly. |
| `retention` | 0.018 | Deposits per released pixel. Try 0.1 for faster growth or 1.018 for a stress test. |
| `aging` | 1 | Multiplies wear from material released and the simulated month increment. |
| `delay` | 200 | Milliseconds before reconstruction begins. |
| `build` | 1000 | Milliseconds over which new cells appear at random. |

### Testing retention

Use Shift+D and set retention **before** following a link. The value is sampled as the outgoing text breaks up. At 0.018 a clean pixel has a 1.8% chance of leaving a grain. At 1.018 each pixel always deposits one grain and has the same 1.8% chance of leaving a second. Rust increases the fractional chance by up to 45%. Reconstruction reclaims some grains, with the reuse chance capped at 0.288% per incoming pixel. Compare the settled count after following the same links and waiting for reconstruction each time. Reloading, adding a visit and the preset pile previews do not simulate ordinary navigation.

### Ash and the wall

In `site/metal.js`, each outgoing text pixel becomes a grain of ash. Edit `release()` to change the spread of release times and air resistance. Adjust `ashColors` for the falling grains, `palette` for the lettering and `wear()` for visit and time sensitivity. The `fall()` function calculates distance from elapsed time so differences in frame rate do not change the speed. Rapid navigation can overlap effects. Above `maxGrains`, excess grains settle immediately and still contribute to the pile.

The renderer draws the moving ash into a reusable pixel buffer, adds new letters as they appear and updates only the pile columns that change. Resizing repositions the existing content. Only navigation triggers disintegration and reconstruction.

A small sample of grains leaves a trace at impact. The name underline has a higher sampling rate because it contains fewer pixels. In `site/wall.js`, `trace()` counts the rows crossed by each sampled grain and `paintStains()` softens the accumulated marks. The saved 640 × 640 wall map stays centered on the name and starts 32 CSS pixels above its heading box. Each row covers two CSS pixels. Cleanup washes the marks away. Reduced motion applies the deposits and traces immediately.

### Shape and cleanup of the pile

Edit the `pile` object near the top of `site/metal.js`. Positions use CSS pixels. Use **Shift+D → Reveal** or **Overflow** after reloading to generate a new pile with the current settings. These presets replace the saved deposit in this browser.

| Parameter | Default | Effect |
| --- | ---: | --- |
| `spread` | 120 | Width of the local scatter around each impact. Larger values spread debris farther from the source. |
| `scatter` | 0.25 | Fraction that scatters across the entire floor. The rest falls near the outgoing text. |
| `roughness` | 3 | Maximum local step before grains roll to a neighboring column. Increase for a more jagged surface. Use a positive integer. |
| `clearance` | 32 | Gap below the main text area to the baseline of the cleanup message. Smaller values move the word higher and delay discovery. |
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
