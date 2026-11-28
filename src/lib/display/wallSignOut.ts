const WALL_SIGN_OUT = "everydaypane.wall-sign-out";

/** Tell other tabs in this browser to leave the wall after its cookies have been cleared. */
export function notifyWallSignOut(): void {
  try {
    localStorage.setItem(WALL_SIGN_OUT, "1");
    localStorage.removeItem(WALL_SIGN_OUT);
  } catch (error) {
    console.warn("Could not notify other display tabs of sign-out", error);
  }
}

export function onWallSignOut(lock: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === WALL_SIGN_OUT && event.newValue === "1") lock();
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}
