# timelines

Live at **https://socastro7.github.io/timelines/**

History on one horizontal line. Scroll down and the line slides sideways under a fixed playhead; whatever sits under it unfolds below: when, where (always a city with its country), what it was, what came before it and what it led to.

Six lines: **music** (genres and artists, with each genre's story and its beat on a tiny synthesized drum machine), **history**, **philosophy** (currents / philosophers), **science**, **literature** (currents / writers / classics) and **art** (currents).

## Stack

- [Astro](https://astro.build): fully static, one HTML page per line, no server, no database.
- React for the one interactive part, the timeline (an Astro island). The corner menu and the loader ship as HTML plus a 0.5 KB script.
- Tailwind CSS 4, with the design tokens in `src/styles/global.css`.
- Web Audio API for the beats: every sound is synthesized in the browser, nothing is recorded.

Each page sends roughly 20–25 KB of gzipped HTML (data included) plus about 10 KB of our own JavaScript, on top of React.

## Content: one file per item

```
src/content/
  subjects/<slug>.json              a line's scale, colors, eras and views
  moments/<slug>/<view>/<id>.md     one moment: data in the frontmatter, the text in the body
  music/waves.json                  the six waves of music
  music/genres/<id>.md              a genre: data, story, beat; the body is how it sounds
  music/artists/<id>.md             an artist: data, key albums; the body is one line about them
```

A moment looks like this:

```md
---
year: -300
date: "from c. 300 BC"
name: "Stoicism"
subtitle: "Zeno, Seneca, Epictetus, Marcus Aurelius"
city: "Athens"
country: "Greece"
kind: "greek"
causes: ["platonism"]
members: ["zeno", "marcus"]
---

Control your judgments, accept the rest.
```

Fields are validated by the schemas in `src/content.config.ts`, and every link between files (`causes`, `members`, a genre's `wave`, an artist's `genre`) is checked in `src/lib/data.ts`. A typo fails the build and names the file.

**To add an item**, add a file in the right folder. **To add a line**, add `src/content/subjects/<slug>.json`, its moments, and its entry in `src/lib/site.ts` (the menu). No new components are needed.

## How the line works

- `src/components/timeline/core.tsx` holds what every line shares: a scale cut into segments (thousands of quiet years and a crowded century can't share an even ruler, so each segment has its own pixels per year, and the line says where the scale changes), the scroll-driven movement, lane packing so names don't overlap, and the drawing pieces.
- The section is as tall as the line is long. Inside it, a sticky box fills the screen, and scrolling moves the line sideways with a transform written straight to the element. React only re-renders every few pixels.
- `SubjectTimeline.tsx` and `MusicTimeline.tsx` add their own cards on top.
- While the line loads, `Loader.astro` runs the years from the line's first year to today.

## Develop

```sh
npm install
npm run dev      # http://localhost:4321
npm run build    # type-check (astro check) and build to dist/
npm run lint
```

Requires Node 22.23.4 or later. Every push to `main` is built and published to GitHub Pages by `.github/workflows/deploy.yml`.

## A note on the texts

The texts are short summaries written for this project. Dates marked "c." are approximate and some attributions are debated. Corrections are welcome as issues or pull requests.
