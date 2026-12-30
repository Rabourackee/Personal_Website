# yuhanwang.net

Yuhan Wang's portfolio, migrated from Cargo to a static site built with [Eleventy](https://www.11ty.dev/). It deploys to GitHub Pages on every push to `main`. The build output is plain HTML, so it also runs on Vercel or Netlify with no changes.

## Run it locally

```sh
npm install
npm start          # http://localhost:8080, reloads on save (apps copied from their local folders)
npm run build      # writes the finished site to _site/ (apps cloned from GitHub)
```

## Where things live

| What | File |
| --- | --- |
| Header nav, contact info, site title | `src/_data/site.js` |
| The four fields (architecture, XR, physical interaction, AI) | `src/_data/disciplines.js` |
| Page frame (head, header, project header, previous / next, footer) | `src/_includes/base.njk` |
| Homepage: selected works, statement, index | `src/index.njk`, `src/assets/css/home.css`, `src/assets/js/home.js` |
| Project cards and the filterable index | `src/_includes/cards.njk`, `src/assets/js/site.js` |
| Projects page (the full index) | `src/project-categories.njk` |
| Tag pages (`/tag/ai/` …) | `src/tag.njk` (generated for every topic) |
| One file per project | `src/projects/<url>.html` |
| About, Vision | `src/about.html`, `src/vision.html` |
| Shared styling (palette, frame, index, standard pages) | `src/assets/css/site.css` |
| Images and videos | `src/media/<project>/` |
| The mark: browser-tab icons, and after "about" in the homepage header | `src/static/icon.svg`, `favicon.ico`, `apple-touch-icon.png`; `src/_includes/mark.svg`; `src/assets/img/mark.svg` (the About page note) |
| PDFs | `src/files/` |

The palette is set at the top of `site.css`: `#f5f5f5` page, `#d2d3d4` panels, `#000` ink, so the colour comes from the project images. The `#ff5722` orange appears only as a mark on action links ("view project →", "open the pdf ↗") and as the text selection. Headings use Geist semibold tracked tight (the `--display` weight); running text stays light or regular.

### A project file

```html
---
title: "Roulettective"
section: "research"        # "research" or "interests" (which homepage grid it's in)
order: 5                   # position in the index
year: "2025"               # shown on its card and in its header ("2022–23" for a span)
topics: ["AI", "Game"]     # tags under the card; they also decide its fields
cover: "/media/roulettective/cover.webp"
---
<div class="column-set" style="--columns: 12; --gutter: 2rem">
  <div class="column-unit" style="--span: 4">…left column…</div>
  <div class="column-unit" style="--span: 8">…right column…</div>
</div>

<div class="gallery-grid" style="--columns: 2; --gutter: 1rem">
  <img class="media" src="/media/roulettective/02.webp" width="2000" height="1333" alt="…">
  …
</div>
```

To show a project in "selected works", the full-width stage at the top of the homepage, add these fields to its front matter. They are ordered by `featured`. Remove the fields to take a project out.

```yaml
featured: 2                                   # position in selected works
summary: "One line under the title."
highlight: "NeurIPS 2025 · UIST 2025"         # award / publication line (optional)
hero: "/media/roulettective/rt-hero.webp"     # large image for the stage (optional, defaults to cover)
heroFocus: "50% 44%"                          # which part of it the stage keeps when it crops (optional; default centre)
```

The file name sets the URL: `src/projects/roulettective.html` is served at `/roulettective/`. To add a project, copy an existing file and change the front matter at the top. It appears on the homepage, the Projects page and its tag pages automatically, and the page gets its header (number, title, year, fields, topics) and the previous / next links from the front matter.

A project's fields come from its topics, using the patterns in `src/_data/disciplines.js` (any "…Architecture" topic counts as architecture; MR, VR and Immersive as XR; Tangible Interface, Haptic, Sensor and Soft Robotics as physical interaction; AI and Computer Vision as AI). The index filters by field, and `/project-categories/?field=ai` opens the Projects page filtered.

These building blocks reproduce Cargo's layout tools:

- `column-set` / `column-unit`: a 12-column grid. Set the width of each column with `--span`. Columns stack on phones (add `no-stack` to the set to keep them side by side).
- `gallery-grid`: an image grid. Use `--columns` and `--gutter`, plus optional `--mobile-columns` and `--mobile-gutter` for phones.
- `<dl class="spec">` with `<div><dt>time</dt><dd>2025</dd></div>` rows: the facts column at the top of a project page.
- `class="caption"`: the grey monospace text style.
- `style="--font-scale: 2"`: makes text 2× its normal size.

### Custom-designed pages

A project can opt out of the standard layout and design its own sections edge to edge. Roulettective, Rubber Ducky, Co-Ideation Across Time, Dream Brush, Mini TRANSFORM, CODEX & SYNTH, Robotecture and FLOAT work this way: each has `src/projects/<name>.html` plus its own `src/assets/css/<name>.css` and `src/assets/js/<name>.js`. The front matter adds:

```yaml
fullBleed: true                                  # no standard page frame; sections span the window
                                                 # (the site header then floats over the first section)
bodyClass: "rt-page"
styles: ["/assets/css/roulettective.css"]        # extra stylesheets for this page only
scripts: ["/assets/js/roulettective.js"]         # extra scripts for this page only
```

Dream Brush self-hosts its fonts in `src/assets/fonts/dreambrush/`: Cormorant Garamond, plus three Chinese faces cut down to just the characters the page uses: two brush scripts, and AR PL UKai, a carved regular script under the Arphic Public License (its text ships beside it as `ARPHICPL.TXT`). If you add a new Chinese character to that page, re-fetch the face it appears in (the steps and the character lists are in the comment at the top of `fonts.css`), or the new character falls back to a system font. Its ink paintings are drawn live by the page script, not stored as images.

### Interactive apps (hosted from their own repositories)

Bigger interactive pieces, like Relativity (Escher), Carceri d'Invenzione (Piranesi) and the Honkaku Trick Atelier (murder mysteries), keep their own GitHub repository and are not copied into this one. `apps.json` lists them. At build time, `scripts/fetch_apps.mjs` takes a copy of each one and publishes it under this domain, for example `Rabourackee/Escher_Simulator` → `yuhanwang.net/play/relativity/`. The deploy clones from GitHub; `npm start` copies from the folder named in `"local"` (`../Escher_Simulator`), so you can preview unpushed changes.

- **To show an update** to an app on the live site, push it to the app's repository, then re-run this site's deploy: **Actions → Deploy to GitHub Pages → Run workflow**. A push to this repository also picks it up.
- **To add an app:** it must be a static site (plain HTML, CSS and JS, or the output of its own build) with relative paths. Add an entry to `apps.json` with a `path` under `play/` (the other fields are explained at the top of `scripts/fetch_apps.mjs`). Then make a project page that embeds it with `<figure class="app" data-app="/play/…/">` (see `src/projects/relativity.html`), plus `scripts: ["/assets/js/embed.js"]`. The page shows a poster and loads the app only when someone presses play.
- **Limits:** GitHub Pages allows a 1 GB site, files under 100 MB and about 100 GB of traffic a month. Small apps like Relativity (under 1 MB) are no trouble. An app with large assets (big 3D models, video, datasets) should be published on its own instead: switch on Pages in its repository (it is then at `rabourackee.github.io/<repo>/`) and point `data-app` at that address.

### Adding images

```sh
python scripts/optimize_media.py ~/Desktop/photo.jpg src/media/roulettective/06
```

This writes a web-sized WebP (or an MP4 loop if the source is an animated GIF) and prints the `<img>` tag to paste. Add `--whiten` for product shots on a light studio backdrop: it pushes the backdrop to pure white, so on a light section with `mix-blend-mode: darken` the object sits directly on the page. It needs Pillow (`pip install pillow`), plus ffmpeg for GIFs.

## Deploying

- **GitHub Pages:** `.github/workflows/deploy.yml` builds and publishes on every push to `main`. One-time setup: repo **Settings → Pages → Source: GitHub Actions**.
- **Custom domain:** add `yuhanwang.net` under **Settings → Pages → Custom domain**, then point the domain's DNS at GitHub Pages ([guide](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site)). The domain is registered with Cloudflare, which also runs its DNS (moved there from Cargo in 2026).
- **Vercel (later):** import the repo. Vercel detects Eleventy on its own (build `npm run build`, output `_site`).

## Migration notes

- `scripts/cargo_import.py` did the one-time import from Cargo's API. Re-running it **overwrites** `src/projects/*.html`, `src/about.html` and `src/vision.html`.
- `_cargo-backup/` (git-ignored, local only) holds the full-resolution originals of every image (~340 MB) and the raw Cargo page data. Keep a copy somewhere safe.
- Fonts: Cargo's Diatype and Monument Grotesk Mono are licensed only for sites hosted on Cargo. This site uses the free [Geist and Geist Mono](https://vercel.com/font) instead. To use the originals, buy web licenses from [Dinamo](https://abcdinamo.com/) and swap the `--font-sans` / `--font-mono` variables in `site.css`.
