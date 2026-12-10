"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useId, useMemo, useState } from "react";
import { composeUrl, postText, type Network } from "@/lib/share-card/post";
import { shareFileName, shareImageHref, SHARE_SIZES, type ShareSize } from "@/lib/share-card/options";
import { CLOSE_BUTTON } from "../drawer";
import { CheckIcon, CloseIcon, CopyIcon, DownloadIcon, EyeIcon, ShareIcon } from "../icons";
import { IconTile } from "../icon-tile";
import { Modal } from "../modal";
import { BrandGlyph } from "../row-glyph";
import { Segmented } from "../segmented";
import { Switch } from "../switch";
import { canShareFile, copyImage, downloadImage, shareFile } from "./share-actions";
import type { ShareCardProps } from "./share-card-button";
import { useShareImage } from "./use-share-image";

const SIZES: { key: ShareSize; label: string; hint: string }[] = [
  { key: "wide", label: "Wide", hint: "X, LinkedIn, Threads" },
  { key: "tall", label: "Tall", hint: "Instagram, stories" },
];

const NETWORKS: { id: Network; label: string; brand: "x" | "linkedin" }[] = [
  { id: "x", label: "Post on X", brand: "x" },
  { id: "linkedin", label: "Post on LinkedIn", brand: "linkedin" },
];

/**
 * The share sheet of one card: a live preview of its picture, wide or tall, with or without exact numbers, and the
 * ways out: copy, download, the phone's own share sheet, or straight to X and LinkedIn (the picture is copied first,
 * since neither takes one through a link).
 */
export function ShareSheet({ open, onClose, siteId, domain, card, dimension, title, rangeLabel, range, subject = null }: ShareCardProps & { open: boolean; onClose: () => void }) {
  const titleId = useId();
  const [size, setSize] = useState<ShareSize>("wide");
  const [hideNumbers, setHideNumbers] = useState(false);
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null);
  const href = useMemo(() => shareImageHref(siteId, { card, dimension, size, hideNumbers, subject }, range), [siteId, card, dimension, size, hideNumbers, subject, range]);
  const image = useShareImage(open ? href : null);
  const fileName = shareFileName(domain, title, rangeLabel);
  const ready = image.status === "ready" ? image : null;
  const file = useMemo(() => (ready ? new File([ready.blob], fileName, { type: "image/png" }) : null), [ready, fileName]);
  const [nativeShare, setNativeShare] = useState(false);
  useEffect(() => setNativeShare(file ? canShareFile(file) : false), [file]);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 4000);
    return () => clearTimeout(t);
  }, [note]);
  const text = ready ? postText(ready.headline || `${title} on ${domain}`, rangeLabel) : "";

  const copy = async () => {
    if (!ready) return;
    setNote((await copyImage(ready.blob)) ? { text: "Image copied. Paste it anywhere.", ok: true } : { text: "This browser can't copy images. Download it instead.", ok: false });
  };
  const post = async (network: Network) => {
    if (!ready) return;
    const copied = await copyImage(ready.blob);
    window.open(composeUrl(network, text), "_blank", "noopener,noreferrer");
    setNote(copied ? { text: "Image copied. Paste it into your post.", ok: true } : { text: "Download the image, then add it to your post.", ok: false });
  };
  const share = async () => {
    if (!file) return;
    const result = await shareFile(file, text);
    if (result === "failed") setNote({ text: "Couldn't open the share menu. Download it instead.", ok: false });
  };

  const { width, height } = SHARE_SIZES[size];
  return (
    <Modal open={open} onClose={onClose} labelledBy={titleId} className="max-w-[40rem] p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <IconTile size="sm">
            <ShareIcon />
          </IconTile>
          <div className="min-w-0">
            <h2 id={titleId} className="font-display text-[1.0625rem] font-semibold tracking-tight">
              Share {title}
            </h2>
            <p className="truncate text-sm text-muted">
              {domain} · {rangeLabel}
            </p>
          </div>
        </div>
        <button type="button" onClick={onClose} className={CLOSE_BUTTON} aria-label="Close" title="Close (Esc)">
          <CloseIcon />
        </button>
      </div>

      <div className="mt-5 flex justify-center overflow-hidden rounded-2xl border border-line bg-[#0b0b0c]">
        <div className="relative w-full" style={{ aspectRatio: `${width} / ${height}`, maxWidth: size === "tall" ? `calc(min(52dvh, 30rem) * ${width / height})` : undefined }}>
          <AnimatePresence initial={false}>
            {ready ? (
              <motion.img
                key={ready.url}
                src={ready.url}
                alt={ready.headline ? `Picture of the ${title} card: ${ready.headline}` : `Picture of the ${title} card`}
                className="absolute inset-0 h-full w-full"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
              />
            ) : (
              <motion.div key="wait" className="absolute inset-0 flex items-center justify-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                {image.status === "error" ? (
                  <p className="px-6 text-center text-sm text-[#8e8e93]">Couldn&apos;t draw this picture. Try again in a moment.</p>
                ) : (
                  <span aria-label="Drawing the picture" role="status" className="size-5 animate-spin rounded-full border-2 border-white/15 border-t-white/70" />
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Segmented label="Picture size" items={SIZES.map((s) => ({ key: s.key, label: s.label }))} value={size} onChange={(k) => setSize(k as ShareSize)} />
          <span className="text-xs text-muted">{SIZES.find((s) => s.key === size)!.hint}</span>
        </div>
        <label className="flex items-center gap-2.5 text-sm">
          <EyeIcon className="text-muted" />
          <span>Hide exact numbers</span>
          <Switch checked={hideNumbers} onChange={setHideNumbers} label="Hide exact numbers" />
        </label>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-5">
        {nativeShare && (
          <button type="button" onClick={share} disabled={!ready} className="btn btn-primary" data-autofocus>
            <ShareIcon />
            Share…
          </button>
        )}
        <button type="button" onClick={copy} disabled={!ready} className={nativeShare ? "btn" : "btn btn-primary"} {...(nativeShare ? {} : { "data-autofocus": true })}>
          <CopyIcon />
          Copy image
        </button>
        <button type="button" onClick={() => ready && downloadImage(ready.url, fileName)} disabled={!ready} className="btn">
          <DownloadIcon />
          Download
        </button>
        <span className="hidden flex-1 sm:block" />
        {NETWORKS.map((n) => (
          <button key={n.id} type="button" onClick={() => post(n.id)} disabled={!ready} className="btn" title={`${n.label}: copies the picture and opens a new post`}>
            <BrandGlyph id={n.brand} size={15} />
            {n.label}
          </button>
        ))}
      </div>

      <div aria-live="polite" className="min-h-5">
        <AnimatePresence>
          {note && (
            <motion.p key={note.text} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={`mt-3 flex items-center gap-1.5 text-sm ${note.ok ? "text-ink" : "text-muted"}`}>
              {note.ok && <CheckIcon className="text-good" />}
              {note.text}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </Modal>
  );
}
