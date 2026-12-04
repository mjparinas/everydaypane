// App home tabs live in the address hash (#shopping). Shared so sign-in redirects and the
// home shell agree on names without importing the full React tree.

export const APP_TABS = ["notes", "todos", "shopping", "meals", "chores", "more"] as const;
export type AppTab = (typeof APP_TABS)[number];

/** The tab an address hash names, or Notes. */
export function tabFromHash(hash: string): AppTab {
  const name = hash.replace(/^#/, "").toLowerCase();
  return (APP_TABS as readonly string[]).includes(name) ? (name as AppTab) : "notes";
}

/** Path to send through sign-in so the chosen tab comes back. */
export function appPathForTab(tab: AppTab): string {
  return tab === "notes" ? "/app/" : `/app/#${tab}`;
}
