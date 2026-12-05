// Build-time only: reads the content collections and returns the plain data each page hands to
// its timeline. Also checks every link between files, so a wrong id fails the build loudly.
import { getCollection } from "astro:content";
import type { Artist, Genre, Moment, Music, Subject } from "./types";

const fail = (msg: string): never => {
  throw new Error(`[content] ${msg}`);
};
const last = (id: string) => id.slice(id.lastIndexOf("/") + 1);
const byYear = <T extends { year: number }>(list: T[]) => list.sort((a, b) => a.year - b.year);

/** All subjects, in menu order (for the menu and the static routes). */
export async function subjectSlugs() {
  const all = await getCollection("subjects");
  return all.sort((a, b) => a.data.order - b.data.order).map((s) => s.id);
}

export async function getSubject(slug: string): Promise<Subject> {
  const entry = (await getCollection("subjects")).find((s) => s.id === slug) ?? fail(`no subject "${slug}"`);
  const { kinds, eras, segments, views } = entry.data;
  const all = await getCollection("moments", (m) => m.id.startsWith(`${slug}/`));

  const built = views.map((v) => ({
    ...v,
    items: byYear(
      all
        .filter((m) => m.id.startsWith(`${slug}/${v.id}/`))
        .map((m): Moment => ({ id: last(m.id), text: (m.body ?? "").trim(), ...m.data })),
    ),
  }));

  // Every kind, cause and member must exist.
  built.forEach((v, i) => {
    const here = new Set(v.items.map((m) => m.id));
    const other = new Set(built[1 - i]?.items.map((m) => m.id) ?? []);
    for (const m of v.items) {
      const where = `${slug}/${v.id}/${m.id}`;
      if (!kinds[m.kind]) fail(`${where}: unknown kind "${m.kind}"`);
      for (const c of m.causes) if (!here.has(c)) fail(`${where}: cause "${c}" not found`);
      for (const c of m.members) if (!other.has(c)) fail(`${where}: member "${c}" not found in the other view`);
    }
    if (!v.items.length) fail(`${slug}/${v.id}: no moments`);
  });

  return { slug, kinds, eras, segments, views: built };
}

export async function getMusic(): Promise<Music> {
  const waves = byYear((await getCollection("waves")).map((w) => ({ id: w.id, ...w.data, year: w.data.start }))).map(
    ({ id, name, span, start, end }) => ({ id, name, span, start, end }),
  );
  const genres: Genre[] = byYear(
    (await getCollection("genres")).map((g) => ({ id: g.id, sound: (g.body ?? "").trim(), ...g.data })),
  );
  const artists: Artist[] = byYear(
    (await getCollection("artists")).map((a) => ({ id: a.id, line: (a.body ?? "").trim(), ...a.data })),
  );

  const waveIds = new Set(waves.map((w) => w.id));
  const genreIds = new Set(genres.map((g) => g.id));
  for (const g of genres) if (!waveIds.has(g.wave)) fail(`music/genres/${g.id}: unknown wave "${g.wave}"`);
  for (const a of artists) if (!genreIds.has(a.genre)) fail(`music/artists/${a.id}: unknown genre "${a.genre}"`);

  return { waves, genres, artists };
}
