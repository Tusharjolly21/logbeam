"use client";

import type { ShareCard } from "@logbeam/sites";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { CodeIcon, LockIcon, ShareIcon } from "@/components/icons";
import { CopyButton } from "@/components/copy-button";
import { Segmented } from "@/components/segmented";
import { Switch } from "@/components/switch";
import { embedSnippet, MIN_SHARE_PASSWORD, SHARE_CARD_INFO, type EmbedTheme } from "@/lib/share-ui";
import { saveShareOptions, saveSharePassword, type ShareOptionsState } from "./share-actions";

export interface ShareOptionsView {
  token: string;
  /** Every card a link can show, in page order (SHARE_CARDS, passed in so the package stays on the server). */
  all: readonly ShareCard[];
  cards: ShareCard[];
  hasPassword: boolean;
  embed: boolean;
}

/**
 * What the public link shows and who can open it: a switch per card (saved as it flips), an optional password,
 * and embedding with a ready-to-paste snippet. A password and embedding exclude each other.
 */
export function ShareOptionsForm({ siteId, view }: { siteId: string; view: ShareOptionsView }) {
  const [cards, setCards] = useState<ShareCard[]>(view.cards);
  const [embed, setEmbed] = useState(view.embed);
  const [saved, save] = useActionState<ShareOptionsState, FormData>(saveShareOptions, {});
  const [pw, savePassword, savingPassword] = useActionState<ShareOptionsState, FormData>(saveSharePassword, {});
  const [, startTransition] = useTransition();
  const [changing, setChanging] = useState(false);
  const [theme, setTheme] = useState<EmbedTheme>("auto");
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  // The server's word wins after each save (a password turns embedding off).
  useEffect(() => {
    setCards(view.cards);
    setEmbed(view.embed);
  }, [view.cards, view.embed]);
  const pwForm = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (pw.saved) {
      setChanging(false);
      pwForm.current?.reset();
    }
  }, [pw.saved]);

  const submit = (next: { cards: ShareCard[]; embed: boolean }) => {
    const fd = new FormData();
    fd.set("siteId", siteId);
    for (const c of next.cards) fd.append("cards", c);
    if (next.embed) fd.set("embed", "on");
    startTransition(() => save(fd));
  };
  const toggleCard = (card: ShareCard, on: boolean) => {
    const next = view.all.filter((c) => (c === card ? on : cards.includes(c)));
    if (next.length === 0) return;
    setCards(next);
    submit({ cards: next, embed });
  };
  const toggleEmbed = (on: boolean) => {
    setEmbed(on);
    submit({ cards, embed: on });
  };

  return (
    <div className="mt-5 space-y-6">
      <div>
        <h3 className="flex items-center gap-2 text-sm font-medium">
          <ShareIcon width={14} height={14} className="text-muted" />
          On the page
        </h3>
        <ul className="tray mt-2">
          <li className="tray-body divide-y divide-[var(--border)]">
            {view.all.map((card) => {
              const on = cards.includes(card);
              return (
                <div key={card} className="flex items-center justify-between gap-4 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-sm">{SHARE_CARD_INFO[card].label}</p>
                    <p className="text-xs text-muted">{SHARE_CARD_INFO[card].hint}</p>
                  </div>
                  <Switch checked={on} onChange={(next) => toggleCard(card, next)} label={`Show ${SHARE_CARD_INFO[card].label}`} disabled={on && cards.length === 1} />
                </div>
              );
            })}
          </li>
        </ul>
        <p className="mt-2 text-xs text-muted" role="status">
          {saved.error ?? (saved.saved ? "Saved. The page shows this now." : "Changes save as you flip them. Keep at least one card on.")}
        </p>
      </div>

      <div>
        <h3 className="flex items-center gap-2 text-sm font-medium">
          <LockIcon width={14} height={14} className="text-muted" />
          Password
        </h3>
        {view.hasPassword && !changing ? (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="chip">
              <LockIcon width={12} height={12} />
              Visitors need a password
            </span>
            <button type="button" className="btn btn-sm" onClick={() => setChanging(true)}>
              Change
            </button>
            <form action={savePassword}>
              <input type="hidden" name="siteId" value={siteId} />
              <input type="hidden" name="remove" value="1" />
              <button type="submit" disabled={savingPassword} className="btn btn-sm">
                Remove password
              </button>
            </form>
          </div>
        ) : (
          <form ref={pwForm} action={savePassword} className="mt-2 flex flex-wrap items-center gap-2">
            <input type="hidden" name="siteId" value={siteId} />
            <input name="password" type="password" autoComplete="new-password" minLength={MIN_SHARE_PASSWORD} required placeholder={`At least ${MIN_SHARE_PASSWORD} characters`} className="field max-w-xs" aria-label="New password" />
            <button type="submit" disabled={savingPassword} className="btn btn-sm">
              {savingPassword ? "Saving…" : view.hasPassword ? "Save password" : "Set password"}
            </button>
            {changing && (
              <button type="button" className="btn btn-sm" onClick={() => setChanging(false)}>
                Cancel
              </button>
            )}
          </form>
        )}
        <p className={`mt-2 text-xs ${pw.error ? "text-critical" : "text-muted"}`} role={pw.error ? "alert" : "status"}>
          {pw.error ?? "Changing or removing it signs out everyone who opened the page with the old one."}
        </p>
      </div>

      <div>
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-medium">
              <CodeIcon width={14} height={14} className="text-muted" />
              Embed on your website
            </h3>
            <p className="mt-0.5 text-xs text-muted">{view.hasPassword ? "Remove the password to embed the page: a frame cannot ask for one." : "Show these numbers on your own site, as a live frame."}</p>
          </div>
          <Switch checked={embed} onChange={toggleEmbed} label="Allow embedding" disabled={view.hasPassword} />
        </div>
        {embed && !view.hasPassword && (
          <div className="mt-3 space-y-2">
            <Segmented
              label="Embed theme"
              value={theme}
              onChange={(k) => setTheme(k as EmbedTheme)}
              items={[
                { key: "auto", label: "Match visitor" },
                { key: "light", label: "Light" },
                { key: "dark", label: "Dark" },
              ]}
            />
            <div className="flex items-start gap-2">
              <code className="inset min-w-0 flex-1 break-all px-3 py-2 font-mono text-xs leading-relaxed">{origin ? embedSnippet(origin, view.token, theme) : "…"}</code>
              <CopyButton text={origin ? embedSnippet(origin, view.token, theme) : ""} label="Copy code" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
