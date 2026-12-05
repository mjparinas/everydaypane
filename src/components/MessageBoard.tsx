"use client";

import { useEffect, useState } from "react";

import { familyAuthError, useFamilyAuth, useFamilyFetch } from "@/components/FamilyAuth";
import { wallAmPm } from "@/display/format";
import { haptic } from "@/lib/haptics";

import { MessageNotesSkeleton } from "./Skeleton";

// The family message board (Melvin, 2026-11-17), for phones: post a note, see what's on the wall, delete your own.
// Admins can also pin a note to the top and delete any. Used by /family/, the admin Messages tab, and `/d/<token>/edit/`.

type Colour = "yellow" | "pink" | "blue" | "green" | "purple";
interface Note {
  id: string;
  author: string;
  text: string;
  colour: Colour;
  pinned: boolean;
  createdAt: number;
  expiresAt: number | null;
  mine: boolean;
  canDelete: boolean;
}

const COLOURS: { value: Colour; label: string; bg: string }[] = [
  { value: "yellow", label: "Yellow", bg: "#fff3a8" },
  { value: "pink", label: "Pink", bg: "#ffd1dc" },
  { value: "blue", label: "Blue", bg: "#cfe6ff" },
  { value: "green", label: "Green", bg: "#d3f5d0" },
  { value: "purple", label: "Purple", bg: "#e5d8ff" },
];
const bgOf = (c: Colour) => COLOURS.find((x) => x.value === c)?.bg ?? "#fff3a8";

const EXPIRY = [
  { value: "", label: "Keep Until Deleted" },
  { value: "12", label: "Keep 12 Hours" },
  { value: "24", label: "Keep 1 Day" },
  { value: "72", label: "Keep 3 Days" },
  { value: "168", label: "Keep 1 Week" },
] as const;

const NAME_KEY = "ep-board-name";

function readName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
}

type Board = { messages: Note[]; admin: boolean };

// "5:13 PM" today, "Nov 27" before, and PM as on the wall rather than en-CA's "p.m." (Melvin, 2026-11-28 edit pass).
function when(ms: number): string {
  const d = new Date(ms);
  if (d.toDateString() !== new Date().toDateString()) return d.toLocaleDateString("en-CA", { month: "short", day: "numeric" });
  return wallAmPm(d.toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit" }));
}
// When it comes down: the time if that's today, else just the day.
function until(ms: number): string {
  const d = new Date(ms);
  if (d.toDateString() === new Date().toDateString())
    return wallAmPm(d.toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit" }));
  return d.toLocaleDateString("en-CA", { weekday: "short" });
}

export function MessageBoard() {
  const familyFetch = useFamilyFetch();
  const { displayToken } = useFamilyAuth();
  const viaDisplay = Boolean(displayToken);
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [admin, setAdmin] = useState(false);
  const [author, setAuthor] = useState("");
  const [text, setText] = useState("");
  const [colour, setColour] = useState<Colour>("yellow");
  const [expiry, setExpiry] = useState<string>("24");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [postedNote, setPostedNote] = useState("");
  // The name this phone posted with last time, and whether its field is open again.
  const [savedName, setSavedName] = useState("");
  const [editingName, setEditingName] = useState(false);

  async function fetchBoard(): Promise<Board | string> {
    try {
      const r = await familyFetch("/api/messages/");
      if (!r.ok) return familyAuthError(r.status, viaDisplay, "Couldn't load the board.");
      return (await r.json()) as Board;
    } catch {
      return "No connection.";
    }
  }

  function show(board: Board | string) {
    if (typeof board === "string") return setError(board);
    setNotes(board.messages);
    setAdmin(board.admin);
    // The name this phone used last time (localStorage only exists in the browser, so it's read once the board loads).
    const remembered = readName();
    setSavedName((n) => n || remembered);
    setAuthor((a) => a || remembered);
  }
  const load = () => fetchBoard().then(show);

  useEffect(() => {
    let live = true;
    void fetchBoard().then((b) => live && show(b));
    return () => {
      live = false;
    };
    // familyFetch identity changes only when the display token does.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once per token
  }, [displayToken]);

  async function post(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setError("");
    setPostedNote("");
    try {
      localStorage.setItem(NAME_KEY, author.trim());
    } catch {
      // Private browsing: the name just isn't remembered.
    }
    setSavedName(author.trim());
    const r = await familyFetch("/api/messages/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ author, text, colour, expiresInHours: expiry ? Number(expiry) : null }),
    });
    setSending(false);
    const body = (await r.json().catch(() => ({}))) as { error?: string; instant?: boolean };
    if (!r.ok) return setError(body.error ?? "Couldn't post that.");
    setText("");
    setEditingName(false);
    // Household walls hear it over the long-poll; Free walls on their 30-second timer.
    setPostedNote(body.instant ? "On the wall" : "On the wall within 30 seconds");
    haptic("success");
    void load();
  }

  async function remove(id: string) {
    setNotes((n) => n?.filter((x) => x.id !== id) ?? null);
    await familyFetch(`/api/messages/${id}/`, { method: "DELETE" });
    void load();
  }

  async function pin(id: string, pinned: boolean) {
    await familyFetch(`/api/messages/${id}/`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pinned }),
    });
    void load();
  }

  return (
    <div className="grid gap-4">
      {/* One box, the colours, then how long and Post (Melvin, 2026-11-28: the family page felt busy). The name this
          phone used last time is kept, so after the first note "From" is one line with Change, not a field. */}
      <form onSubmit={post} className="card grid gap-3 p-4" aria-label="Post a note">
        {editingName || !savedName ? (
          <label className="grid gap-1 text-sm font-medium">
            From
            <input
              className="field"
              value={author}
              maxLength={30}
              required
              autoComplete="given-name"
              placeholder="Your name"
              onChange={(e) => setAuthor(e.target.value)}
            />
          </label>
        ) : (
          <p className="flex items-center gap-2 text-sm text-soft">
            <span className="min-w-0 truncate">
              From <strong className="font-semibold text-ink">{author}</strong>
            </span>
            <button type="button" className="min-h-11 px-2 font-semibold text-brand" onClick={() => setEditingName(true)}>
              Change
            </button>
          </p>
        )}
        <label className="grid gap-1">
          <span className="sr-only">Note</span>
          <textarea
            className="field min-h-24 py-2 text-base"
            value={text}
            maxLength={280}
            required
            placeholder="Soccer moved to 5 pm"
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <fieldset className="flex flex-wrap gap-2">
          <legend className="sr-only">Colour</legend>
          {COLOURS.map((c) => (
            <label key={c.value} className="cursor-pointer">
              <input
                type="radio"
                name="colour"
                className="peer sr-only"
                value={c.value}
                checked={colour === c.value}
                onChange={() => setColour(c.value)}
              />
              <span
                className="block h-11 w-11 rounded-full border-2 border-black/5 peer-checked:border-ink peer-focus-visible:ring-2 peer-focus-visible:ring-brand/40"
                style={{ background: c.bg }}
                title={c.label}
              />
              <span className="sr-only">{c.label}</span>
            </label>
          ))}
        </fieldset>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          <label className="min-w-0">
            <span className="sr-only">Keep It</span>
            <select className="field" value={expiry} onChange={(e) => setExpiry(e.target.value)}>
              {EXPIRY.map((x) => (
                <option key={x.value} value={x.value}>
                  {x.label}
                </option>
              ))}
            </select>
          </label>
          <button className="btn-primary" disabled={sending || !text.trim() || !author.trim()}>
            {sending ? "Posting…" : "Post to the Board"}
          </button>
        </div>
        {error && (
          <p className="text-sm text-bad" role="alert">
            {error}
          </p>
        )}
        {postedNote && !error && (
          <p className="text-sm font-semibold text-good" role="status">
            {postedNote}
          </p>
        )}
      </form>

      <section aria-label="On the board" className="grid gap-3 sm:grid-cols-2">
        {notes === null ? (
          <MessageNotesSkeleton />
        ) : notes.length === 0 ? (
          <p className="text-sm text-soft">Nothing on the board. Notes you post show on the wall.</p>
        ) : (
          notes.map((n) => (
            <article
              key={n.id}
              className="flex flex-col gap-2 rounded-2xl p-4 text-[#1d1d1f] shadow-sm"
              style={{ background: bgOf(n.colour) }}
            >
              <p className="font-semibold break-words whitespace-pre-wrap">{n.text}</p>
              {/* Grid rows stretch a short note to its neighbour's height; the meta line and buttons sit at the bottom
                  at their own height instead of the buttons growing to fill it. */}
              <p className="mt-auto text-xs opacity-70">
                {n.pinned ? "📌 " : ""}
                {n.author} · {when(n.createdAt)}
                {n.expiresAt ? ` · until ${until(n.expiresAt)}` : ""}
              </p>
              <div className="flex flex-wrap items-start gap-2">
                {admin && (
                  <button className="min-h-11 rounded-lg bg-black/10 px-3 text-sm font-medium" onClick={() => void pin(n.id, !n.pinned)}>
                    {n.pinned ? "Unpin" : "Pin"}
                  </button>
                )}
                {n.canDelete && (
                  <button className="min-h-11 rounded-lg bg-black/10 px-3 text-sm font-medium" onClick={() => void remove(n.id)}>
                    Delete
                  </button>
                )}
              </div>
            </article>
          ))
        )}
      </section>
    </div>
  );
}
