// A tiny drum machine: plays a genre's 16-step pattern with the Web Audio API and draws it as a
// grid (one row per sound, one column per sixteenth), the playing column lit in lime. Every sound
// is synthesized on the spot (oscillators and filtered noise): no audio files, no recordings.
//
// Timing: JavaScript timers are not precise enough for music, so we use a "lookahead" scheduler:
// every 25ms, book the notes of the next 100ms on the audio clock (ctx.currentTime), which is
// exact. The grid follows with requestAnimationFrame, reading the same clock.
import { useEffect, useRef, useState } from "react";
import type { Beat, Voice } from "@/lib/types";

const ORDER: Voice[] = ["kick", "snare", "clap", "hat", "wood", "bass", "chord"];
const LABEL: Record<Voice, string> = { kick: "kick", snare: "snare", clap: "clap", hat: "hi-hat", wood: "clave / bell", bass: "bass", chord: "chord" };
const VOLUME = 0.22; // quiet by default: it's a sketch, not a party

// One audio graph for the whole page, made on first use (browsers allow only a few contexts):
// the context, one second of white noise (for snares, claps, hats) and the master volume.
let kit: { ctx: AudioContext; noise: AudioBuffer; out: GainNode } | null = null;
function getKit() {
  if (!kit) {
    const ctx = new AudioContext();
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const out = ctx.createGain();
    out.gain.value = VOLUME;
    out.connect(ctx.destination);
    kit = { ctx, noise, out };
  }
  if (kit.ctx.state === "suspended") void kit.ctx.resume();
  return kit;
}

// One synthesized hit of a sound at audio time t, into `bus`.
function play(voice: Voice, t: number, bus: AudioNode) {
  const { ctx, noise } = getKit();
  const env = (g: GainNode, peak: number, len: number) => {
    g.gain.setValueAtTime(peak, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + len);
  };
  const tone = (type: OscillatorType, f0: number, f1: number, peak: number, len: number) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + len);
    env(g, peak, len);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + len + 0.02);
  };
  const hiss = (type: BiquadFilterType, freq: number, peak: number, len: number) => {
    const s = ctx.createBufferSource();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    s.buffer = noise;
    f.type = type;
    f.frequency.value = freq;
    env(g, peak, len);
    s.connect(f).connect(g).connect(bus);
    s.start(t);
    s.stop(t + len + 0.02);
  };
  switch (voice) {
    case "kick":
      return tone("sine", 120, 50, 0.6, 0.18);
    case "snare":
      hiss("highpass", 1800, 0.3, 0.1);
      return tone("triangle", 190, 150, 0.25, 0.08);
    case "clap":
      return hiss("bandpass", 1500, 0.4, 0.08);
    case "hat":
      return hiss("highpass", 8000, 0.1, 0.03);
    case "wood":
      return tone("sine", 2300, 2000, 0.35, 0.05);
    case "bass":
      return tone("sine", 98, 82, 0.35, 0.18);
    case "chord": // a short A-minor stab: three soft triangle waves
      for (const f of [220, 261.6, 329.6]) tone("triangle", f, f, 0.07, 0.1);
      return;
  }
}

export default function BeatPlayer({ beat }: { beat: Beat }) {
  const [playing, setPlaying] = useState(false);
  const [step, setStep] = useState(-1);
  const stopRef = useRef<(() => void) | null>(null);
  const rows = ORDER.filter((v) => beat.steps[v]);

  function start() {
    const { ctx, out } = getKit();
    const bus = ctx.createGain(); // this loop's own outlet: disconnecting it silences at once
    bus.connect(out);
    const sixteenth = 60 / beat.bpm / 4;
    const queue: { t: number; s: number }[] = [];
    let next = ctx.currentTime + 0.06;
    let i = 0;
    const schedule = setInterval(() => {
      while (next < ctx.currentTime + 0.1) {
        const s = i % 16;
        for (const v of rows) if (beat.steps[v]![s] === "x") play(v, next, bus);
        queue.push({ t: next, s });
        next += sixteenth;
        i++;
      }
    }, 25);
    let frame = requestAnimationFrame(function draw() {
      let s = -1;
      while (queue.length && queue[0]!.t <= ctx.currentTime) s = queue.shift()!.s;
      if (s >= 0) setStep(s);
      frame = requestAnimationFrame(draw);
    });
    stopRef.current = () => {
      clearInterval(schedule);
      cancelAnimationFrame(frame);
      bus.disconnect();
      setStep(-1);
    };
    setPlaying(true);
  }
  function stop() {
    stopRef.current?.();
    stopRef.current = null;
    setPlaying(false);
  }

  // Stop when the card changes (another genre unfolds) or the page goes away.
  useEffect(() => () => stopRef.current?.(), []);

  // One hit of a single sound when the pointer touches its row name. Browsers keep audio muted
  // until the visitor has clicked on the page, so the very first hover may stay silent; a click works.
  const hit = (v: Voice) => {
    const { ctx, out } = getKit();
    play(v, ctx.currentTime + 0.01, out);
  };

  return (
    <div>
      <div className="flex items-baseline gap-4">
        <button
          type="button"
          onClick={playing ? stop : start}
          aria-pressed={playing}
          className="label border border-ink px-3 py-1.5 hover:bg-lime aria-pressed:bg-ink aria-pressed:text-lime"
        >
          {playing ? "■ stop" : "▶ play the beat"}
        </button>
        <span className="font-mono text-[11px] text-ink/50">{beat.bpm} bpm · one bar, 16 steps</span>
      </div>

      <div className="mt-3 grid grid-cols-[5.5rem_repeat(16,minmax(0,1fr))] gap-y-1" aria-label="The pattern, step by step">
        {rows.map((v) => (
          <div key={v} className="contents">
            <button type="button" onMouseEnter={() => hit(v)} onClick={() => hit(v)} title={`hear one ${LABEL[v]}`} className="text-left font-mono text-[10px] leading-4 text-ink/50 hover:text-ink">
              {LABEL[v]}
            </button>
            {[...beat.steps[v]!].map((c, s) => (
              <span
                key={s}
                className={`mx-px h-4 border ${s % 4 === 0 ? "border-ink/40" : "border-ink/15"} ${c === "x" ? (s === step ? "bg-lime" : "bg-ink") : s === step ? "bg-lime/40" : ""}`}
              />
            ))}
          </div>
        ))}
      </div>
      <p className="mt-3 text-sm leading-snug">{beat.note}</p>
      <p className="mt-1 font-mono text-[10px] text-ink/40">A drum-machine sketch of the rhythm, not a recording.</p>
    </div>
  );
}
