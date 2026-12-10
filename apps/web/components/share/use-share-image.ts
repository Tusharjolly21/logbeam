"use client";

import { useEffect, useState } from "react";
import { HEADLINE_HEADER } from "@/lib/share-card/options";

export type ShareImageState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; blob: Blob; url: string; headline: string };

/**
 * Fetches a share image while `href` is set: the bytes (to copy, download or hand to the phone's share sheet), an
 * object URL for the preview and the headline the server drew. A newer href cancels the older fetch.
 */
export function useShareImage(href: string | null): ShareImageState {
  const [state, setState] = useState<ShareImageState>({ status: "loading" });
  useEffect(() => {
    if (!href) return;
    const abort = new AbortController();
    let url: string | null = null;
    setState({ status: "loading" });
    fetch(href, { signal: abort.signal, credentials: "same-origin" })
      .then(async (res) => {
        if (!res.ok) throw new Error(`share image ${res.status}`);
        const blob = await res.blob();
        url = URL.createObjectURL(blob);
        setState({ status: "ready", blob, url, headline: decodeURIComponent(res.headers.get(HEADLINE_HEADER) ?? "") });
      })
      .catch(() => {
        if (!abort.signal.aborted) setState({ status: "error" });
      });
    return () => {
      abort.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [href]);
  return state;
}
