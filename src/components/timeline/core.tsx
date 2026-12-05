// What every timeline shares: the scale, the scroll-driven movement, the lanes, and the pieces
// that draw the line (brackets, axis, arcs, marks, playhead). The music line and the subject
// lines only add their own cards on top.
//
// How the sideways movement works: the section is as tall as the line is long. Inside it, a
// sticky box fills the screen; as you scroll through the section, the line moves left by the same
// number of pixels. The transform is written straight to the element, so scrolling never
// re-renders React by itself; state only changes every few pixels (`pos`).
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Era, Segment } from "@/lib/types";
import { fmtYear } from "@/lib/years";

export const FROM = "#00866b"; // what came before (roots, causes)
export const TO = "#5b3df5"; // what came after
export const LANE = 30; // vertical step between lanes of names
const PICK_RADIUS = 40; // a clicked item stays open while the playhead is this close (px)

export { fmtYear } from "@/lib/years";

/**
 * Year ↔ pixels, along a line cut into segments with their own pixels per year
 * (thousands of quiet years and one crowded century can't share an even ruler).
 * `k` scales everything down a little on phones.
 */
export function makeScale(segments: Segment[], k: number) {
  const starts: number[] = [];
  let total = 0;
  for (const [a, b, ppy] of segments) {
    starts.push(total);
    total += (b - a) * ppy * k;
  }
  const start = segments[0]![0];
  const end = segments[segments.length - 1]![1];
  const index = (y: number) => {
    if (y < start) return 0;
    const i = segments.findIndex(([a, b]) => y >= a && y < b);
    return i === -1 ? segments.length - 1 : i;
  };
  return {
    total,
    start,
    end,
    X: (y: number) => {
      const i = index(y);
      const [a, , ppy] = segments[i]!;
      return starts[i]! + (Math.min(Math.max(y, start), end) - a) * ppy * k;
    },
    yearAt: (px: number) => {
      for (let i = 0; i < segments.length; i++) {
        const [a, b, ppy] = segments[i]!;
        const w = (b - a) * ppy * k;
        if (px <= starts[i]! + w) return a + (px - starts[i]!) / (ppy * k);
      }
      return end;
    },
    /** pixels per year where `y` falls: decides how to round the year under the playhead */
    ppyAt: (y: number) => segments[index(y)]![2] * k,
  };
}
export type Scale = ReturnType<typeof makeScale>;

/** The window's size, kept in state (the line's length and layout depend on it). */
export function useViewport() {
  const [size, setSize] = useState({ w: 1200, h: 800 }); // server render: a laptop guess
  useEffect(() => {
    const onResize = () => setSize({ w: innerWidth, h: innerHeight });
    onResize();
    addEventListener("resize", onResize);
    return () => removeEventListener("resize", onResize);
  }, []);
  return size;
}

/** Scroll → line position. Also tells the page loader that the line is ready. */
export function useScrollLine(total: number, step = 8) {
  const section = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState(0);

  useEffect(() => {
    // Browsers already fire scroll at most once per frame, so the work runs right in the handler:
    // one measurement and one transform write.
    const update = () => {
      const s = section.current;
      const t = track.current;
      if (!s || !t) return;
      const x = Math.min(total, Math.max(0, -s.getBoundingClientRect().top));
      t.style.transform = `translateX(${innerWidth / 2 - x}px)`;
      setPos(Math.round(x / step) * step);
    };
    update(); // also re-runs when the line's length changes (resize)
    addEventListener("scroll", update, { passive: true });
    addEventListener("resize", update);
    return () => {
      removeEventListener("scroll", update);
      removeEventListener("resize", update);
    };
  }, [total, step]);

  // Hydrated and measured: the loader (components/Loader.astro) can step aside.
  useEffect(() => {
    document.documentElement.dataset["lineReady"] = "";
    dispatchEvent(new Event("line:ready"));
  }, []);

  // Stable, so the memoized marks don't re-render when the position changes.
  const scrollToPx = useCallback((px: number) => {
    const s = section.current;
    if (s) scrollTo({ top: s.offsetTop + px });
  }, []);
  return { section, track, pos, scrollToPx };
}

/** Phone or not, the axis height and how many lanes fit. */
export function useLayout(size: { w: number; h: number }, maxLanes: number) {
  const phone = size.w < 640;
  const axis = Math.round(size.h * (phone ? 0.46 : 0.5)); // phones: below the menu column
  return { phone, k: phone ? 0.75 : 1, axis, top: axis - 36 - maxLanes * LANE - 22 };
}

/**
 * Lanes: items close together hang at different heights so their names don't overlap.
 * Left to right, each name takes the lowest lane already free (greedy interval packing).
 */
export function packLanes(items: { id: string; year: number; name: string }[], X: (y: number) => number, max: number) {
  const ends: number[] = [];
  const out: Record<string, number> = {};
  for (const it of items) {
    const x = X(it.year);
    let lane = ends.findIndex((end) => end < x - 6);
    if (lane === -1) lane = ends.length < max ? ends.length : ends.indexOf(Math.min(...ends));
    ends[lane] = x + it.name.length * 7.6 + 18;
    out[it.id] = lane;
  }
  return out;
}

/** The item under the playhead: the one you clicked while it's still near, otherwise the nearest. */
export function nearest<T extends { id: string; year: number }>(items: T[], pos: number, X: (y: number) => number, picked: string | null): T {
  const p = picked ? items.find((i) => i.id === picked) : undefined;
  if (p && Math.abs(X(p.year) - pos) < PICK_RADIUS) return p;
  let best = items[0]!;
  for (const it of items) if (Math.abs(X(it.year) - pos) < Math.abs(X(best.year) - pos)) best = it;
  return best;
}

/** ← → step from one item to the next. */
export function useArrowKeys<T extends { id: string }>(items: T[], activeId: string, go: (it: T) => void) {
  const latest = useRef(go);
  useEffect(() => {
    latest.current = go;
  });
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const i = items.findIndex((it) => it.id === activeId);
      const next = items[i + (e.key === "ArrowRight" ? 1 : -1)];
      if (next) {
        e.preventDefault();
        latest.current(next);
      }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [items, activeId]);
}

// ——— Pieces of the drawing ———

/** The sticky stage and the moving track. */
export function Stage({
  section,
  track,
  total,
  children,
  overlay,
}: {
  section: React.RefObject<HTMLElement | null>;
  track: React.RefObject<HTMLDivElement | null>;
  total: number;
  children: ReactNode;
  overlay: ReactNode;
}) {
  return (
    <section ref={section} data-timeline className="relative bg-page" style={{ height: `calc(${total}px + 100dvh)` }}>
      <div className="sticky top-0 h-dvh overflow-hidden">
        <div ref={track} className="absolute top-0 left-0 h-full will-change-transform" style={{ width: total + 1 }}>
          {children}
        </div>
        {overlay}
        <p className="label pointer-events-none absolute right-4 bottom-4 text-ink/40 sm:right-6 sm:bottom-5">scroll · ← →</p>
      </div>
    </section>
  );
}

/** Eras (or waves): a thin bracket over their years. */
export const Brackets = memo(function Brackets({ eras, X, top }: { eras: (Era & { span?: string })[]; X: (y: number) => number; top: number }) {
  return eras.map((e, i) => (
    <div key={e.id} className="absolute border-l border-ink/30 pl-2" style={{ left: X(e.start), width: X(e.end) - X(e.start), top }}>
      <p className="label whitespace-nowrap text-ink/50">
        {String(i + 1).padStart(2, "0")} {e.name} {e.span && <span className="text-ink/30">{e.span}</span>}
      </p>
      <div className="mt-1 h-px bg-ink/15" />
    </div>
  ));
});

/** The axis with its ticks and year labels, segment by segment; scale changes are said out loud. */
export const Axis = memo(function Axis({ segments, X, axis }: { segments: Segment[]; X: (y: number) => number; axis: number }) {
  const ticks: { y: number; size: 0 | 1 | 2 }[] = [];
  for (const [a, b, , every, label] of segments)
    for (let y = a; y < b; y += every) ticks.push({ y, size: y % label === 0 ? 2 : y % (label / 2) === 0 ? 1 : 0 });
  return (
    <>
      <div className="absolute right-0 left-0 h-px bg-ink" style={{ top: axis }} />
      {ticks.map(({ y, size }) => (
        <div key={y} className={`absolute w-px ${["h-1 bg-ink/25", "h-2 bg-ink/50", "h-3 bg-ink"][size]}`} style={{ left: X(y), top: axis }} />
      ))}
      {ticks
        .filter((t) => t.size === 2)
        .map(({ y }) => (
          <span key={y} className="absolute -translate-x-1/2 font-mono text-[11px] whitespace-nowrap text-ink/50" style={{ left: X(y), top: axis + 16 }}>
            {y === 0 ? "1 AD" : fmtYear(y)}
          </span>
        ))}
      {segments.slice(1).map(([a, , ppy], i) => (
        <span key={a} className="absolute font-mono text-[9px] whitespace-nowrap text-ink/35" style={{ left: X(a) + 4, top: axis + 32 }} title="From here on, each year takes more space on the line">
          ↔ scale ×{Math.round(ppy / segments[i]![2])}
        </span>
      ))}
    </>
  );
});

/** Shallow arcs under the axis, from the active item to its relatives. */
export function Arcs({ links, axis, total }: { links: { id: string; from: number; to: number; color: string }[]; axis: number; total: number }) {
  return (
    <svg className="pointer-events-none absolute left-0" style={{ top: axis, width: total + 1, height: 48 }} aria-hidden="true">
      {links.map(({ id, from: a, to: b, color }) => {
        const depth = Math.min(40, Math.abs(b - a) * 0.15 + 14); // shallow: never reaches the text below
        return <path key={id} d={`M${a} 0 Q${(a + b) / 2} ${depth * 2} ${b} 0`} fill="none" stroke={color} strokeWidth={1.25} />;
      })}
    </svg>
  );
}

/**
 * Items on the line: a dot, a thin stem, the name at its lane's height. Memoized: scrolling changes
 * the position every few pixels, but the marks only change when the active item does (callers
 * pass stable `colors`, `fill` and `onPick`).
 */
export const Marks = memo(function Marks<T extends { id: string; year: number; name: string }>({
  items,
  lanes,
  X,
  axis,
  activeId,
  colors,
  fill,
  onPick,
}: {
  items: T[];
  lanes: Record<string, number>;
  X: (y: number) => number;
  axis: number;
  activeId: string;
  colors: Map<string, string>;
  fill: (it: T) => string;
  onPick: (it: T) => void;
}) {
  return items.map((it) => {
    const self = it.id === activeId;
    const color = colors.get(it.id);
    const top = axis - 36 - (lanes[it.id] ?? 0) * LANE;
    return (
      <div key={it.id} className="absolute" style={{ left: X(it.year), top: 0 }}>
        <div className="absolute w-px" style={{ top: top + 22, height: axis - top - 22, background: color ?? "var(--color-ink)", opacity: self || color ? 1 : 0.25 }} />
        <span
          className="absolute -left-[4.5px] size-[10px] rounded-full border border-ink"
          style={{ top: axis - 5, borderColor: color, background: self ? fill(it) : "var(--color-page)" }}
        />
        <button
          type="button"
          onClick={() => onPick(it)}
          aria-current={self ? "true" : undefined}
          className={`absolute -left-1 z-10 px-1 py-0.5 text-[13px] whitespace-nowrap transition-[color,background-color] duration-200 hover:bg-lime hover:text-ink ${
            self ? "bg-ink font-medium text-page" : color ? "bg-page" : "bg-page text-ink/45 hover:text-ink"
          }`}
          style={{ top, color }}
        >
          {it.name}
        </button>
      </div>
    );
  });
}) as <T extends { id: string; year: number; name: string }>(props: {
  items: T[];
  lanes: Record<string, number>;
  X: (y: number) => number;
  axis: number;
  activeId: string;
  colors: Map<string, string>;
  fill: (it: T) => string;
  onPick: (it: T) => void;
}) => ReactNode;

/** Fixed in the middle; the line slides under it. */
export function Playhead({ top, axis, children }: { top: number; axis: number; children: ReactNode }) {
  return (
    <div className="pointer-events-none absolute left-1/2 z-10 w-px bg-ink/60" style={{ top: top + 28, height: axis - top - 4 }}>
      <span className="absolute -top-6 -translate-x-1/2 bg-lime px-1.5 py-0.5 font-mono text-[12px] whitespace-nowrap">{children}</span>
    </div>
  );
}

/** The one line of help at the start; fades once you start traveling (hidden on phones, where the switch sits). */
export function Hint({ visible }: { visible: boolean }) {
  return (
    <p className="pointer-events-none absolute top-24 left-6 z-10 hidden text-sm text-ink/60 transition-opacity duration-500 sm:block" style={{ opacity: visible ? 1 : 0 }}>
      Scroll to travel in time →
    </p>
  );
}

/** Views of the same span (genres / artists, currents / writers / classics): top center. */
export function Switch<V extends string>({ options, value, onChange }: { options: { id: V; label: string }[]; value: V; onChange: (v: V) => void }) {
  return (
    <div className="label absolute top-12 left-4 z-20 flex gap-4 whitespace-nowrap sm:top-14 sm:left-1/2 sm:-translate-x-1/2" role="group" aria-label="Show on the line">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className="text-ink/40 hover:text-ink aria-pressed:bg-lime aria-pressed:px-1 aria-pressed:text-ink"
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** What unfolds under the line: re-mounted per item so it rises in. */
export function Unfold({ id, axis, children }: { id: string; axis: number; children: ReactNode }) {
  return (
    <article key={id} aria-live="polite" className="absolute right-0 bottom-12 left-0 overflow-y-auto px-4 motion-safe:animate-[rise_.35s_both] sm:px-6" style={{ top: axis + 56 }}>
      {children}
    </article>
  );
}

/** The left half of a card: when, what, where. */
export function Head({ date, name, subtitle, city, country, children }: { date: ReactNode; name: string; subtitle?: string | undefined; city: string; country: string; children?: ReactNode }) {
  return (
    <div>
      <p className="font-mono text-sm">{date}</p>
      <h2 className="mt-1 font-display text-[clamp(2rem,5vw,4.25rem)] leading-[0.92] font-medium tracking-[-0.05em]">{name}</h2>
      {subtitle && <p className="mt-2 text-base text-ink/70 sm:text-lg">{subtitle}</p>}
      <p className="mt-3 flex items-center gap-2 text-base sm:text-lg">
        <span className="size-2 shrink-0 rounded-full bg-ink" aria-hidden="true" />
        <span>
          {city}, <span className="text-ink/60">{country}</span>
        </span>
      </p>
      {children}
    </div>
  );
}

/** A row of related items: buttons travel; entries without `go` are plain words. */
export function Links({ label, color, list }: { label: string; color: string; list: { key: string; name: string; meta: string; go?: () => void }[] }) {
  return (
    <p className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
      <span className="label" style={{ color }}>
        {label}
      </span>
      {list.map((l) =>
        l.go ? (
          <button key={l.key} type="button" onClick={l.go} className="underline decoration-dotted underline-offset-[3px] hover:bg-lime" style={{ color }}>
            {l.name} <span className="font-mono text-[11px] text-ink/50">{l.meta}</span>
          </button>
        ) : (
          <span key={l.key} className="text-ink/60">
            {l.name}
          </span>
        ),
      )}
    </p>
  );
}

/** Memoized scale + lanes for a list. */
export function useLine<T extends { id: string; year: number; name: string }>(segments: Segment[], items: T[], size: { w: number; h: number }, maxLanes: number) {
  const layout = useLayout(size, maxLanes);
  const scale = useMemo(() => makeScale(segments, layout.k), [segments, layout.k]);
  const lanes = useMemo(() => packLanes(items, scale.X, maxLanes), [items, scale, maxLanes]);
  return { ...layout, scale, lanes };
}
