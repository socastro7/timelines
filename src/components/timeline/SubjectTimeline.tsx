// A subject on one line (history, philosophy, science, literature, art). The moment under the
// playhead unfolds below: when, where, what, what came before (teal) and after (violet).
// Subjects with several views (currents / writers / classics) get a switch, and cards link across
// views: a current lists its members, a member names its current; a click switches and travels.
import { useCallback, useMemo, useState } from "react";
import type { Moment, Subject } from "@/lib/types";
import { Arcs, Axis, Brackets, FROM, Head, Links, Marks, Hint, Playhead, Stage, Switch, TO, Unfold, fmtYear, nearest, useArrowKeys, useLine, useScrollLine, useViewport } from "./core";

const MAX_LANES = 6;

export default function SubjectTimeline({ subject }: { subject: Subject }) {
  const { kinds, eras, segments, views } = subject;
  const size = useViewport();
  const [vi, setVi] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const view = views[vi]!;

  const { axis, top, scale, lanes } = useLine(segments, view.items, size, MAX_LANES);
  const { section, track, pos, scrollToPx } = useScrollLine(scale.total);
  const byId = useMemo(() => new Map(view.items.map((m) => [m.id, m])), [view.items]);

  // The year under the playhead, rounded to what makes sense at this scale.
  const raw = scale.yearAt(pos);
  const ppy = scale.ppyAt(raw);
  const year = ppy < 0.3 ? Math.round(raw / 100) * 100 : ppy < 2 ? Math.round(raw / 10) * 10 : Math.round(raw);
  const era = eras.find((e) => raw >= e.start && raw < e.end) ?? (raw < eras[0]!.start ? eras[0]! : eras[eras.length - 1]!);

  const active = nearest(view.items, pos, scale.X, picked);
  const causes = useMemo(() => active.causes.flatMap((id) => byId.get(id) ?? []), [active, byId]);
  const effects = useMemo(() => view.items.filter((m) => m.causes.includes(active.id)), [active, view.items]);
  // Across views, one row per view: the items this one lists (its members), then those that list it.
  const across = views.flatMap((w, wi) => {
    if (wi === vi) return [];
    const members = w.items.filter((o) => active.members.includes(o.id));
    const parents = w.items.filter((o) => o.members.includes(active.id));
    return [
      ...(parents.length ? [{ key: `p${wi}`, label: w.one ?? w.id, wi, list: parents }] : []),
      ...(members.length ? [{ key: `m${wi}`, label: w.id, wi, list: members }] : []),
    ];
  });
  // Stable between scroll steps, so the memoized marks only re-render when the active item changes.
  const colors = useMemo(() => new Map<string, string>([...causes.map((c) => [c.id, FROM] as const), ...effects.map((e) => [e.id, TO] as const)]), [causes, effects]);
  const fill = useCallback((m: Moment) => kinds[m.kind]?.color ?? "var(--color-lime)", [kinds]);
  const go = useCallback(
    (m: Moment) => {
      setPicked(m.id);
      scrollToPx(scale.X(m.year));
    },
    [scale, scrollToPx],
  );
  const cross = (wi: number) => (m: Moment) => {
    setVi(wi); // all views share the scale, so the same position works
    go(m);
  };
  useArrowKeys(view.items, active.id, go);

  const row = (list: Moment[], to: (m: Moment) => void) => list.map((m) => ({ key: m.id, name: m.name, meta: m.date, go: () => to(m) }));
  const kind = kinds[active.kind];

  return (
    <Stage
      section={section}
      track={track}
      total={scale.total}
      overlay={
        <>
          {views.length > 1 && (
            <Switch
              options={views.map((v, i) => ({ id: String(i), label: v.id }))}
              value={String(vi)}
              onChange={(v) => {
                setVi(Number(v));
                setPicked(null);
              }}
            />
          )}
          <Hint visible={pos < 120} />
          <Playhead top={top} axis={axis}>
            {fmtYear(year)} <span className="text-ink/60">· {era.name}</span>
          </Playhead>
          <Unfold id={`${vi}-${active.id}`} axis={axis}>
            <div className="mx-auto grid max-w-6xl gap-x-12 gap-y-4 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
              <Head
                date={
                  <>
                    {active.date} {kind && <span className="ml-2" style={{ color: kind.color }}>{kind.label}</span>}
                  </>
                }
                name={active.name}
                subtitle={active.subtitle}
                city={active.city}
                country={active.country}
              />
              <div className="text-[15px] leading-relaxed sm:text-base">
                <p>{active.text}</p>
                {causes.length > 0 && <Links label={view.rel[0]} color={FROM} list={row(causes, go)} />}
                {effects.length > 0 && <Links label={view.rel[1]} color={TO} list={row(effects, go)} />}
                {across.map((a) => (
                  <Links key={a.key} label={a.label} color="var(--color-ink)" list={row(a.list, cross(a.wi))} />
                ))}
              </div>
            </div>
          </Unfold>
        </>
      }
    >
      <Brackets eras={eras} X={scale.X} top={top} />
      <Axis segments={segments} X={scale.X} axis={axis} />
      <Arcs links={[...colors].map(([id, color]) => ({ id, color, from: scale.X(byId.get(id)!.year), to: scale.X(active.year) }))} axis={axis} total={scale.total} />
      <Marks items={view.items} lanes={lanes} X={scale.X} axis={axis} activeId={active.id} colors={colors} fill={fill} onPick={go} />
    </Stage>
  );
}
