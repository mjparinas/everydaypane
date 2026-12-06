"use client";

// Homepage "Try it": a note typed on a phone pops up on the wall the way message pop-ups do (sender's colour, stacked
// in the bottom-right corner, newest by the corner, Dismiss fades it and the rest slide down). Nothing is sent anywhere.
import { useEffect, useRef, useState, type FormEvent } from "react";

const COLOURS = [
  { value: "yellow", label: "Yellow", bg: "#fff3a8" },
  { value: "pink", label: "Pink", bg: "#ffd1dc" },
  { value: "blue", label: "Blue", bg: "#cfe6ff" },
  { value: "green", label: "Green", bg: "#d3f5d0" },
  { value: "purple", label: "Purple", bg: "#e5d8ff" },
] as const;

const IDEAS = [
  "Pizza night! Back by 6 🍕",
  "Sam, piano at 4. Shoes by the door!",
  "Feed Biscuit before school 🐶",
  "Grandma lands at 7:40, let's all go",
  "Proud of you for that test ✨",
];

const MAX_SHOWN = 4;

type Note = { id: number; from: string; text: string; bg: string; leaving: boolean };

export function NoteDemo() {
  const [from, setFrom] = useState("Mom");
  const [colour, setColour] = useState<(typeof COLOURS)[number]["value"]>("yellow");
  const [text, setText] = useState(IDEAS[0]!);
  const [notes, setNotes] = useState<Note[]>([]);
  const nextId = useRef(1);
  const ideaAt = useRef(1);
  const timers = useRef<number[]>([]);

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  const send = (e: FormEvent) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean) return;
    const bg = COLOURS.find((c) => c.value === colour)!.bg;
    setNotes((n) => [...n, { id: nextId.current++, from: from.trim() || "Someone", text: clean, bg, leaving: false }]);
    setText(IDEAS[ideaAt.current++ % IDEAS.length]!);
  };

  const dismiss = (id: number) => {
    setNotes((n) => n.map((x) => (x.id === id ? { ...x, leaving: true } : x)));
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    timers.current.push(window.setTimeout(() => setNotes((n) => n.filter((x) => x.id !== id)), reduced ? 0 : 480));
  };

  const live = notes.filter((n) => !n.leaving);
  const shown = notes.slice(-MAX_SHOWN);
  const hidden = notes.length - shown.length;

  return (
    <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,17rem)_1fr]">
      <form
        onSubmit={send}
        className="mx-auto w-full max-w-[17rem] rounded-[2.4rem] border-[6px] border-[#0b1220] bg-panel p-4 pt-3 shadow-[0_24px_60px_-28px_rgb(15_23_42/0.55)]"
        aria-label="Phone: post a note to the wall"
      >
        <div aria-hidden className="mx-auto mb-3 h-1.5 w-16 rounded-full bg-line" />
        <p className="text-xs font-bold tracking-wide text-brand uppercase">Notes</p>
        <label className="mt-3 block text-sm font-semibold">
          From
          <input value={from} onChange={(e) => setFrom(e.target.value)} maxLength={20} className="field mt-1" />
        </label>
        <fieldset className="mt-3">
          <legend className="text-sm font-semibold">Colour</legend>
          <div className="mt-1.5 flex gap-2">
            {COLOURS.map((c) => (
              <label key={c.value} className="relative">
                <input
                  type="radio"
                  name="note-colour"
                  value={c.value}
                  checked={colour === c.value}
                  onChange={() => setColour(c.value)}
                  className="peer sr-only"
                />
                <span className="sr-only">{c.label}</span>
                <span
                  aria-hidden
                  className="block h-8 w-8 cursor-pointer rounded-full border border-black/10 peer-checked:ring-2 peer-checked:ring-brand peer-checked:ring-offset-2 peer-checked:ring-offset-panel peer-focus-visible:outline-2 peer-focus-visible:outline-brand"
                  style={{ background: c.bg }}
                />
              </label>
            ))}
          </div>
        </fieldset>
        <label className="mt-3 block text-sm font-semibold">
          Note
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={120}
            rows={3}
            className="field mt-1 resize-none py-2"
          />
        </label>
        <button type="submit" className="btn-primary mt-3 w-full" disabled={!text.trim()}>
          Send to the Wall
        </button>
      </form>

      <figure className="pane-mock">
        <div className="pane-bezel">
          <div className="pane-chrome" aria-hidden>
            <span />
            <span />
            <span />
          </div>
          <div className="pane-gallery @container">
            {/* eslint-disable-next-line @next/next/no-img-element -- static marketing shot from /public */}
            <img
              className="pane-shot absolute inset-0 h-full w-full object-cover"
              src="/templates/kitchen-glance.png"
              alt="The kitchen wall"
              width={1280}
              height={720}
              loading="lazy"
              decoding="async"
            />
            <ol
              className="absolute right-[2.5%] bottom-[3.5%] flex w-[max(36%,11.5rem)] flex-col justify-end gap-[0.5em] text-[clamp(10px,1.55cqw,15px)]"
              aria-label="Notes on the wall"
            >
              {hidden > 0 ? (
                <li className="self-end rounded-full bg-black/60 px-[0.8em] py-[0.25em] font-semibold text-white">+{hidden} More</li>
              ) : null}
              {shown.map((n) => (
                <li key={n.id} className={`demo-pop ${n.leaving ? "leaving" : "entering"}`}>
                  <div>
                    <div
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-[0.8em] gap-y-[0.2em] rounded-[0.7em] py-[0.6em] pr-[0.6em] pl-[0.9em] text-[#1d1d1f] shadow-[0_12px_28px_-14px_rgb(0_0_0/0.6)]"
                      style={{ background: n.bg }}
                    >
                      <p className="flex min-w-0 items-baseline gap-[0.6em]">
                        <span className="truncate font-extrabold">{n.from}</span>
                        <span className="shrink-0 text-[0.8em] text-[#1d1d1f]/65">Just now</span>
                      </p>
                      <button
                        type="button"
                        onClick={() => dismiss(n.id)}
                        disabled={n.leaving}
                        className="rounded-[0.5em] bg-black/10 px-[0.7em] py-[0.3em] text-[0.85em] font-bold hover:bg-black/15 focus-visible:outline-2 focus-visible:outline-[#1d1d1f]"
                      >
                        Dismiss
                      </button>
                      <p className="col-span-2 line-clamp-3 font-medium break-words">{n.text}</p>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
        <figcaption className="mt-3 text-center text-sm text-soft" aria-live="polite">
          {live.length === 0
            ? "Send a note from the phone, and it pops up on the wall."
            : `${live.length} ${live.length === 1 ? "note" : "notes"} on the wall, until someone taps Dismiss.`}
        </figcaption>
      </figure>
    </div>
  );
}
