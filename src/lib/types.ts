// The plain shapes the timelines receive. Built at build time (src/lib/data.ts) from the content
// files and handed to the React islands as props, so they hold data only: no functions.

export type Kind = { label: string; color: string };
export type Era = { id: string; name: string; start: number; end: number };
/** [from, to, pixels per year, tick every, label every] */
export type Segment = [number, number, number, number, number];

export type Moment = {
  id: string;
  year: number;
  date: string;
  name: string;
  subtitle?: string | undefined;
  city: string;
  country: string;
  kind: string;
  text: string;
  causes: string[];
  members: string[];
};

/** One view of a subject: its moments and how its links read. */
export type View = {
  id: string;
  title: string;
  intro: string;
  rel: [string, string];
  one?: string | undefined;
  items: Moment[];
};

export type Subject = {
  slug: string;
  kinds: Record<string, Kind>;
  eras: Era[];
  segments: Segment[];
  views: View[]; // one, or two that share the scale (e.g. currents / philosophers)
};

export type Voice = "kick" | "snare" | "clap" | "hat" | "wood" | "bass" | "chord";
export type Beat = { bpm: number; note: string; steps: Partial<Record<Voice, string | undefined>> };

export type Wave = { id: string; name: string; span: string; start: number; end: number };

export type Genre = {
  id: string;
  year: number;
  date: string;
  name: string;
  city: string;
  country: string;
  wave: string;
  from: string[];
  people: string[];
  sound: string;
  story: { when: string; text: string }[];
  beat: Beat;
};

export type Artist = {
  id: string;
  year: number;
  date: string;
  name: string;
  city: string;
  country: string;
  genre: string;
  known: string;
  line: string;
  albums: { title: string; year: number }[];
};

export type Music = { waves: Wave[]; genres: Genre[]; artists: Artist[] };
