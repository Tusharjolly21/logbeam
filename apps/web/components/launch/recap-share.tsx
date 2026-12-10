"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useOptimistic, useState, useTransition } from "react";
import { setRecapShared } from "@/app/dashboard/[siteId]/launch/actions";
import { xShareUrl } from "@/lib/launches/format";
import { CopyButton } from "../copy-button";
import { ExternalIcon, ShareIcon } from "../icons";
import { BrandGlyph } from "../row-glyph";
import { Switch } from "../switch";

/**
 * Turns the public recap on or off. On, it shows the link with copy, open and "Post on X" buttons; the panel
 * springs open. Turning it off and on again makes a new link, so an old one stops working.
 */
export function RecapShare({ siteId, launchId, path, text, canEdit }: { siteId: string; launchId: string; /** "/recap/<token>" while shared. */ path: string | null; /** The post text for X. */ text: string; canEdit: boolean }) {
  const reduce = useReducedMotion();
  // The link is built in the browser, so it uses the address the owner is on.
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const url = path && origin ? `${origin}${path}` : null;
  const xUrl = url ? xShareUrl(text, url) : null;
  const [pending, start] = useTransition();
  const [shared, setShared] = useOptimistic(path !== null);
  const toggle = (next: boolean) =>
    start(async () => {
      setShared(next);
      const fd = new FormData();
      fd.set("siteId", siteId);
      fd.set("id", launchId);
      fd.set("shared", next ? "1" : "0");
      await setRecapShared(fd);
    });

  return (
    <div className="border-t border-line px-5 py-4">
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-[10px] border border-accent/20 bg-accent/10 text-accent">
            <ShareIcon width={15} height={15} />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium">Public recap</p>
            <p className="text-xs text-muted">{shared ? "Anyone with the link sees this launch's numbers, with your site's name. Nothing about single visitors." : "A page with this launch's numbers, to post when it's over. Off until you turn it on."}</p>
          </div>
        </div>
        <Switch checked={shared} onChange={toggle} label="Share a public recap" disabled={!canEdit || pending} />
      </div>
      <AnimatePresence initial={false}>
        {shared && url && (
          <motion.div
            key="link"
            initial={reduce ? false : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 380, damping: 32 }}
            className="overflow-hidden"
          >
            <div className="flex flex-wrap items-center gap-2 pt-3">
              <input readOnly value={url} aria-label="Recap link" className="field min-w-48 flex-1 font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
              <CopyButton text={url} label="Copy link" />
              <a href={url} target="_blank" rel="noopener noreferrer" className="btn btn-sm">
                <ExternalIcon width={13} height={13} />
                Open
              </a>
              {xUrl && (
                <a href={xUrl} target="_blank" rel="noopener noreferrer" className="btn btn-sm">
                  <BrandGlyph id="x" size={13} />
                  Post on X
                </a>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
