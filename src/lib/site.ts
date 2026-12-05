// Site-wide constants shared by the menu, the pages and the loader.

/** The menu, in order. Music lives at the root; each subject has its page (src/pages/[subject].astro). */
export const SUBJECTS = [
  { path: "/", name: "music" },
  { path: "/history/", name: "history" },
  { path: "/philosophy/", name: "philosophy" },
  { path: "/science/", name: "science" },
  { path: "/literature/", name: "literature" },
  { path: "/art/", name: "art" },
] as const;

/** A path inside the site, respecting the base URL (e.g. when served from /timelines/). */
export const href = (path: string) => `${import.meta.env.BASE_URL.replace(/\/$/, "")}${path}`;
