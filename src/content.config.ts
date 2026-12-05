// The content: one file per item, validated here at build time. A typo in a field fails the build
// with the file's name, instead of breaking a page silently.
//
//   subjects/<slug>.json              a subject's scale, colors, eras and views
//   moments/<slug>/<view>/<id>.md     one moment (frontmatter = data, body = the text)
//   music/waves.json                  the six waves of music
//   music/genres/<id>.md              a genre (body = how it sounds), with its story and beat
//   music/artists/<id>.md             an artist (body = one line about them), with key albums
//
// Links between files (causes, members, genre, wave) are plain ids; src/lib/data.ts checks that
// each one points at something that exists.
import { defineCollection } from "astro:content";
import { file, glob } from "astro/loaders";
import { z } from "astro/zod";

const kind = z.object({ label: z.string(), color: z.string().regex(/^#[0-9a-f]{6}$/i) });
const era = z.object({ id: z.string(), name: z.string(), start: z.number(), end: z.number() });
// [from, to, pixels per year, tick every, label every]
const segment = z.tuple([z.number(), z.number(), z.number().positive(), z.number().positive(), z.number().positive()]);

const subjects = defineCollection({
  loader: glob({ pattern: "*.json", base: "./src/content/subjects" }),
  schema: z.object({
    order: z.number(),
    kinds: z.record(z.string(), kind),
    eras: z.array(era).min(1),
    segments: z.array(segment).min(1),
    views: z
      .array(
        z.object({
          id: z.string(),
          title: z.string(),
          intro: z.string(), // "{n}" becomes the number of moments
          rel: z.tuple([z.string(), z.string()]), // how links read: [earlier → this, this → later]
          one: z.string().optional(), // how one item is named on the other view's cards
        }),
      )
      .min(1)
      .max(2),
  }),
});

const moments = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/moments" }),
  schema: z.object({
    year: z.number(), // where it sits on the line (BC is negative)
    date: z.string(), // how the date is written
    name: z.string(),
    subtitle: z.string().optional(),
    city: z.string(),
    country: z.string(), // always shown with the city
    kind: z.string(),
    causes: z.array(z.string()).default([]),
    members: z.array(z.string()).default([]),
  }),
});

const voice = z.string().regex(/^[x.]{16}$/); // one bar in sixteenths: x = hit, . = rest
const storyMoment = z.object({ when: z.string(), text: z.string() });

const waves = defineCollection({
  loader: file("./src/content/music/waves.json"),
  schema: z.object({ name: z.string(), span: z.string(), start: z.number(), end: z.number(), line: z.string() }),
});

const genres = defineCollection({
  loader: glob({ pattern: "*.md", base: "./src/content/music/genres" }),
  schema: z.object({
    year: z.number(),
    date: z.string(),
    name: z.string(),
    city: z.string(),
    country: z.string(),
    wave: z.string(),
    from: z.array(z.string()), // genre ids (links) or older traditions (plain words)
    people: z.array(z.string()),
    story: z.tuple([storyMoment, storyMoment, storyMoment]), // before / born / after
    beat: z.object({
      bpm: z.number().min(40).max(300),
      note: z.string(),
      steps: z.object({ kick: voice, snare: voice, clap: voice, hat: voice, wood: voice, bass: voice, chord: voice }).partial(),
    }),
  }),
});

const artists = defineCollection({
  loader: glob({ pattern: "*.md", base: "./src/content/music/artists" }),
  schema: z.object({
    year: z.number(),
    date: z.string(),
    name: z.string(),
    city: z.string(),
    country: z.string(),
    genre: z.string(),
    known: z.string(),
    albums: z.array(z.object({ title: z.string(), year: z.number() })).default([]),
  }),
});

export const collections = { subjects, moments, waves, genres, artists };
