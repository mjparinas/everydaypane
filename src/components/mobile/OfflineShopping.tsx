"use client";

// Kept as a no-op until `/m/` is retired: ShoppingList now handles its own offline cache,
// tick/add queue and status line without patching window.fetch globally.
export function OfflineShoppingHint() {
  return null;
}
