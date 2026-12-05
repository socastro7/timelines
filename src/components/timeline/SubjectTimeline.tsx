// A subject on one line (history, philosophy, science, literature, art). The moment under the
// playhead unfolds below: when, where, what, what came before (teal) and after (violet).
// Subjects with two views (currents / philosophers) get a switch, and cards link across views:
// a current lists its members, a member names its current; a click switches and travels.
import { useMemo, useState } from "react";
import type { Moment, Subject } from "@/lib/types";
import { Arcs, Axis, Brackets, FROM, Head, Links, Marks, Playhead, Stage, Switch, Title, TO, Unfold, fmtYear, nearest, useArrowKeys, useLine, useScrollLine, useViewport } from "./core";

const MAX_LANES = 6;

export default function SubjectTimeline({ subject }: { subject: Subject }) {
  const { slug, kinds, eras, segments, views } = subject;
  const size = useViewport();
  const [vi, setVi] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const view = views[vi]!;
  const other = views[1 - vi];

  const { axis, top, scale, lanes } = useLine(segments, view.items, size, MAX_LANES);
  const { section, track, pos, scrollToPx } = useScrollLine(scale.total);
  const byId = useMemo(() => new Map(view.items.map((m) => [m.id, m])), [view.items]);

  // The year under the playhead, rounded to what makes sense at this scale.
  const raw = scale.yearAt(pos);
  const ppy = scale.ppyAt(raw);
  const year = ppy < 0.3 ? Math.round(raw / 100) * 100 : ppy < 2 ? Math.round(raw / 10) * 10 : Math.round(raw);
  const era = eras.find((e) => raw >= e.start && raw < e.end) ?? (raw < eras[0]!.start ? eras[0]! : eras[eras.length - 1]!);

  const active = nearest(view.items, pos, scale.X, picked);
  const causes = active.causes.flatMap((id) => byId.get(id) ?? []);
  const effects = view.items.filter((m) => m.causes.includes(active.id));
  const members = other ? active.members.flatMap((id) => other.items.find((o) => o.id === id) ?? []) : [];
  const parents = other ? other.items.filter((o) => o.members.includes(active.id)) : [];
  const colors = new Map<string, string>([...causes.map((c) => [c.id, FROM] as const), ...effects.map((e) => [e.id, TO] as const)]);

  const go = (m: Moment) => {
    setPicked(m.id);
    scrollToPx(scale.X(m.year));
  };
  const cross = (m: Moment) => {
    setVi(1 - vi); // both views share the scale, so the same position works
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
          <Title label={`timeline · ${slug}`} title={view.title} intro={view.intro.replace("{n}", String(view.items.length))} visible={pos < 120} />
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
                {other && parents.length > 0 && <Links label={other.one ?? other.id} color="var(--color-ink)" list={row(parents, cross)} />}
                {other && members.length > 0 && <Links label={other.id} color="var(--color-ink)" list={row(members, cross)} />}
              </div>
            </div>
          </Unfold>
        </>
      }
    >
      <Brackets eras={eras} X={scale.X} top={top} />
      <Axis segments={segments} X={scale.X} axis={axis} />
      <Arcs links={[...colors].map(([id, color]) => ({ id, color, from: scale.X(byId.get(id)!.year), to: scale.X(active.year) }))} axis={axis} total={scale.total} />
      <Marks items={view.items} lanes={lanes} X={scale.X} axis={axis} activeId={active.id} colors={colors} fill={(m) => kinds[m.kind]?.color ?? "var(--color-lime)"} onPick={go} />
    </Stage>
  );
}
