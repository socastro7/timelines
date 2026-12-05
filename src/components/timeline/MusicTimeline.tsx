// Music on one line, by where each genre was born. Two ways to fill it:
//   genres  → when and where each genre was born; arcs to its roots (teal) and children (violet)
//   artists → when each artist or band broke through; arcs to others of the same genre (teal)
// A genre's card has three layers, one at a time so it never gets crowded: overview (what, where,
// family), story (before / born / after) and the beat (its rhythm on a tiny drum machine).
// Switching between genres and artists keeps your place in time ("who was around in 1970?").
import { useCallback, useMemo, useState } from "react";
import type { Artist, Genre, Music, Segment } from "@/lib/types";
import BeatPlayer from "./Beat";
import { Arcs, Axis, Brackets, FROM, Head, Links, Marks, Hint, Playhead, Stage, Switch, TO, Unfold, nearest, useArrowKeys, useLine, useScrollLine, useViewport } from "./core";

// One even scale: 1875 (a little before the first genre) to today, 42px a year, a label per decade.
const SEGMENTS: Segment[] = [[1875, 2026, 42, 1, 10]];
const MODES = [
  { id: "genres", label: "genres" },
  { id: "artists", label: "artists & bands" },
] as const;
type Mode = (typeof MODES)[number]["id"];
type Layer = "overview" | "story" | "beat";
type Item = Genre | Artist;
const isArtist = (i: Item): i is Artist => "genre" in i;
const lime = () => "var(--color-lime)";

export default function MusicTimeline({ music }: { music: Music }) {
  const { waves, genres, artists } = music;
  const size = useViewport();
  const [mode, setMode] = useState<Mode>("genres");
  const [layer, setLayer] = useState<Layer>("overview");
  const [picked, setPicked] = useState<string | null>(null);
  const items: Item[] = mode === "genres" ? genres : artists;

  const { axis, top, scale, lanes } = useLine(SEGMENTS, items, size, mode === "artists" ? 6 : 5);
  const { section, track, pos, scrollToPx } = useScrollLine(scale.total);
  const genreById = useMemo(() => new Map(genres.map((g) => [g.id, g])), [genres]);
  const children = useMemo(() => {
    const out = new Map<string, Genre[]>();
    for (const g of genres) for (const p of g.from) out.set(p, [...(out.get(p) ?? []), g]);
    return out;
  }, [genres]);

  const year = Math.round(scale.yearAt(pos));
  const wave = year < waves[0]!.start ? waves[0]! : (waves.find((w) => year >= w.start && year < w.end) ?? waves[waves.length - 1]!);
  const active = nearest(items, pos, scale.X, picked);

  // Relatives of the active item, each with its arc's color. Only recomputed when the active item
  // changes, so the marks (memoized) skip the re-renders that scrolling causes.
  const rel = useMemo(
    (): { it: Item; color: string }[] =>
      isArtist(active)
        ? artists.filter((a) => a.genre === active.genre && a.id !== active.id).map((it) => ({ it, color: FROM }))
        : [...active.from.flatMap((id) => genreById.get(id) ?? []).map((it) => ({ it, color: FROM })), ...(children.get(active.id) ?? []).map((it) => ({ it, color: TO }))],
    [active, artists, genreById, children],
  );
  const colors = useMemo(() => new Map(rel.map((r) => [r.it.id, r.color])), [rel]);

  const go = useCallback(
    (it: Item) => {
      setPicked(it.id);
      scrollToPx(scale.X(it.year));
    },
    [scale, scrollToPx],
  );
  const toGenre = (g: Genre) => {
    setMode("genres");
    go(g);
  };
  useArrowKeys(items, active.id, go);
  const link = (it: Item) => ({ key: it.id, name: it.name, meta: it.country, go: () => go(it) });

  return (
    <Stage
      section={section}
      track={track}
      total={scale.total}
      overlay={
        <>
          <Switch
            options={[...MODES]}
            value={mode}
            onChange={(m) => {
              setMode(m);
              setPicked(null); // stay at the same year; the nearest item of the other list unfolds
            }}
          />
          <Hint visible={pos < 120} />
          <Playhead top={top} axis={axis}>
            {year} <span className="text-ink/60">· {wave.name}</span>
          </Playhead>
          <Unfold id={active.id} axis={axis}>
            {isArtist(active) ? (
              <ArtistCard artist={active} genre={genreById.get(active.genre)} same={rel.map((r) => link(r.it))} onGenre={toGenre} />
            ) : (
              <GenreCard
                genre={active}
                layer={layer}
                onLayer={setLayer}
                from={active.from.map((id) => {
                  const g = genreById.get(id);
                  return g ? link(g) : { key: id, name: id, meta: "" }; // older traditions stay plain words
                })}
                kids={(children.get(active.id) ?? []).map(link)}
              />
            )}
          </Unfold>
        </>
      }
    >
      <Brackets eras={waves} X={scale.X} top={top} />
      <Axis segments={SEGMENTS} X={scale.X} axis={axis} />
      <Arcs links={rel.map(({ it, color }) => ({ id: it.id, color, from: scale.X(it.year), to: scale.X(active.year) }))} axis={axis} total={scale.total} />
      <Marks items={items} lanes={lanes} X={scale.X} axis={axis} activeId={active.id} colors={colors} fill={lime} onPick={go} />
    </Stage>
  );
}

type LinkRow = Parameters<typeof Links>[0]["list"];

function GenreCard({ genre: g, layer, onLayer, from, kids }: { genre: Genre; layer: Layer; onLayer: (l: Layer) => void; from: LinkRow; kids: LinkRow }) {
  return (
    <div className="mx-auto grid max-w-6xl gap-x-12 gap-y-4 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
      <Head date={g.date} name={g.name} city={g.city} country={g.country}>
        <p className="label mt-3 text-ink/50">{g.people.join(" · ")}</p>
      </Head>
      <div className="text-[15px] leading-relaxed sm:text-base">
        <div className="mb-4 flex gap-5 border-b border-ink/15" role="tablist" aria-label="Layers">
          {(["overview", "story", "beat"] as const).map((l) => (
            <button
              key={l}
              type="button"
              role="tab"
              aria-selected={layer === l}
              onClick={() => onLayer(l)}
              className="label -mb-px border-b border-transparent pb-2 text-ink/40 hover:text-ink aria-selected:border-ink aria-selected:text-ink"
            >
              {l === "beat" ? "the beat ♪" : l}
            </button>
          ))}
        </div>
        {layer === "overview" ? (
          <>
            <p>{g.sound}</p>
            <Links label="comes from" color={FROM} list={from} />
            {kids.length > 0 && <Links label="led to" color={TO} list={kids} />}
          </>
        ) : layer === "story" ? (
          <ol className="grid gap-5 sm:grid-cols-3">
            {g.story.map((m, i) => (
              <li key={i}>
                <p className="label text-ink/50">
                  <span className="text-ink">0{i + 1}</span> {["before", "born", "after"][i]} · {m.when}
                </p>
                <p className="mt-1.5 text-[14px] leading-snug">{m.text}</p>
              </li>
            ))}
          </ol>
        ) : (
          <BeatPlayer beat={g.beat} />
        )}
      </div>
    </div>
  );
}

function ArtistCard({ artist: a, genre, same, onGenre }: { artist: Artist; genre: Genre | undefined; same: LinkRow; onGenre: (g: Genre) => void }) {
  return (
    <div className="mx-auto grid max-w-6xl gap-x-12 gap-y-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <Head date={a.date} name={a.name} city={a.city} country={a.country}>
        {genre && (
          <p className="mt-3 text-sm">
            <span className="label text-ink/50">genre </span>
            <button type="button" onClick={() => onGenre(genre)} className="underline decoration-dotted underline-offset-[3px] hover:bg-lime">
              {genre.name}
            </button>{" "}
            <span className="font-mono text-[11px] text-ink/50">
              {genre.city}, {genre.country} · {genre.date}
            </span>
          </p>
        )}
      </Head>
      <div className="text-[15px] leading-relaxed sm:text-base">
        <p>{a.line}</p>
        <p className="mt-3 text-sm">
          <span className="label text-ink/50">start with </span>
          {a.known}
        </p>
        {/* Key albums, in order: one light line of titles and years. Before the LP, a note. */}
        {a.albums.length > 0 ? (
          <p className="mt-3 text-sm leading-relaxed">
            <span className="label mr-2 text-ink/50">albums</span>
            {a.albums.map((al, i) => (
              <span key={al.title + al.year}>
                {i > 0 && <span className="mx-1.5 text-ink/30">·</span>}
                <i>{al.title}</i> <span className="font-mono text-[11px] text-ink/50">{al.year}</span>
              </span>
            ))}
          </p>
        ) : (
          a.year < 1950 && <p className="mt-3 font-mono text-[11px] text-ink/50">Before albums: sheet music, piano rolls and 78 rpm singles.</p>
        )}
        {same.length > 0 && <Links label="same genre" color={FROM} list={same} />}
      </div>
    </div>
  );
}
