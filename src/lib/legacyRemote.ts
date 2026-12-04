// The phone once had two shells: the app home at /app/ and a separate "Wall remote" at /m/ (2026-11-29). They were
// folded into one on 2026-12-03 (Melvin: "fix: there are two phone apps"); /m/ addresses now land on the matching
// /app/ tab, so old bookmarks and links keep working. Wall unlock keeps its own page.

const TABS: Record<string, string> = {
  messages: "",
  shopping: "#shopping",
  meals: "#meals",
  chores: "#chores",
  tasks: "#todos",
  timers: "#more",
  whiteboard: "#more",
  events: "#more",
  presence: "#more",
  displays: "#more",
  more: "#more",
};

/** Where an old /m/ address goes in the app. */
export function legacyRemoteTarget(path: readonly string[], code?: string | null): string {
  const first = (path[0] ?? "").toLowerCase();
  if (first === "unlock") return code ? `/signin/phone/?code=${encodeURIComponent(code)}` : "/signin/phone/";
  return Object.hasOwn(TABS, first) ? `/app/${TABS[first]}` : "/app/";
}
