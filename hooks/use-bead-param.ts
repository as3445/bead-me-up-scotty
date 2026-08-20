"use client";
import * as React from "react";

const PARAM = "bead";

function readParam(): string | null {
  return new URLSearchParams(window.location.search).get(PARAM);
}

function writeParam(id: string | null): void {
  const url = new URL(window.location.href);
  if (id) url.searchParams.set(PARAM, id);
  else url.searchParams.delete(PARAM);
  if (url.href === window.location.href) return; // already correct — don't churn history
  window.history.replaceState(window.history.state, "", url);
}

/**
 * Mirrors the open bead into the URL as `?bead=<id>` so a single bead can be
 * linked to and shared. Without this the deepest addressable thing in the app
 * is `/p/<projectId>`, which is the same URL for every bead.
 *
 * Reads `window.location` directly rather than Next's `useSearchParams()`: that
 * hook forces every consumer under a `<Suspense>` boundary, and nothing in this
 * app uses one today.
 *
 * Writes with `replaceState`, not `pushState`. The drawer already owns a back
 * trail (`openStack`), so pushing would give the browser Back button a second,
 * conflicting meaning for the same gesture — Back would sometimes walk the
 * trail and sometimes leave the page.
 *
 * @param openId The currently visible bead, or null when the drawer is closed.
 * @param apply Opens the given bead (or closes the drawer when passed null).
 */
export function useBeadParam(openId: string | null, apply: (id: string | null) => void): void {
  // URL -> state. Covers the deep link on first load and Back/Forward between
  // whole pages. Declared as a mount effect rather than a reactive mirror of
  // the param: a mirror fights the writer below on the first commit.
  React.useEffect(() => {
    const sync = () => apply(readParam());
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
    // `apply` is expected to be stable (useCallback); re-subscribing on every
    // render would re-seed the drawer and fight the user's navigation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // state -> URL. Skips its very first run: on mount `openId` is still null
  // while the effect above is applying `?bead=`, so writing here would erase
  // the deep link before it ever opened.
  const first = React.useRef(true);
  React.useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    writeParam(openId);
  }, [openId]);
}
