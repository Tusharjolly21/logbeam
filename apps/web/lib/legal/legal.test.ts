import { DEFAULT_CATALOG } from "@logbeam/billing";
import { sanitizeUrl } from "@logbeam/shared";
import { describe, expect, it } from "vitest";
import { K_ANON, K_SESSION } from "@logbeam/script/src/core";
import { THEME_KEY } from "@/components/theme-toggle";
import { SESSION_COOKIE } from "../auth-core";
import { DEMO_COOKIE } from "../demo/demo-gate";
import { SHARE_UNLOCK_COOKIE } from "../share-access";
import { SOURCE_PUBLIC } from "../marketing/content";
import { SUPPORT_EMAIL } from "../marketing/company";
import { MERCHANTS, SELLER } from "../marketing/merchant";
import { publicPages } from "../marketing/public-pages";
import { formatLegalDate, LEGAL_DOCS, LEGAL_EMAIL, LEGAL_UPDATED, parseInline, PRIVACY, REFUND_WINDOW_DAYS, REFUNDS, SUBPROCESSORS, TERMS, type LegalDoc } from "./content";

/** Every piece of text in a document, flattened. */
const texts = (doc: LegalDoc): string[] => [
  doc.title,
  doc.lead,
  ...doc.summary.map((s) => s.text),
  ...doc.sections.flatMap((s) => [s.title, ...s.blocks.flatMap((b) => (b.kind === "p" ? [b.text] : b.kind === "list" ? b.items : [...b.head, ...b.rows.flat()]))]),
];
const section = (doc: LegalDoc, id: string) => doc.sections.find((s) => s.id === id);

describe("parseInline", () => {
  it("splits bold, code and links and keeps the rest as text", () => {
    expect(parseInline("A **b** `c` [d](/e) f")).toEqual([
      { kind: "text", text: "A " },
      { kind: "bold", text: "b" },
      { kind: "text", text: " " },
      { kind: "code", text: "c" },
      { kind: "text", text: " " },
      { kind: "link", text: "d", href: "/e" },
      { kind: "text", text: " f" },
    ]);
  });

  it("leaves text without marks alone", () => {
    expect(parseInline("plain * text [no link]")).toEqual([{ kind: "text", text: "plain * text [no link]" }]);
  });
});

describe("legal documents", () => {
  it("shows the update date in words, without shifting a day", () => {
    expect(formatLegalDate("2026-12-08")).toBe("8 December 2026");
    expect(LEGAL_UPDATED).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("gives every section a unique anchor, an icon and some text", () => {
    for (const doc of LEGAL_DOCS) {
      const ids = doc.sections.map((s) => s.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const s of doc.sections) {
        expect(s.id).toMatch(/^[a-z-]+$/);
        expect(s.icon).toBeTruthy();
        expect(s.blocks.length).toBeGreaterThan(0);
      }
      expect(doc.summary.length).toBeGreaterThanOrEqual(3);
    }
  });

  it("links only to pages and sections that exist", () => {
    const targets = new Set([...LEGAL_DOCS.flatMap((d) => [d.path, ...d.sections.map((s) => `${d.path}#${s.id}`)]), ...publicPages().map((p) => p.path)]);
    const links = LEGAL_DOCS.flatMap(texts).flatMap((t) => parseInline(t).filter((r) => r.kind === "link"));
    expect(links.length).toBeGreaterThan(0);
    for (const l of links) expect(targets).toContain((l as { href: string }).href);
    // The footer and sign-up page link here too.
    expect(section(PRIVACY, "cookies")).toBeDefined();
  });

  it("names the real cookies and browser storage the app uses", () => {
    const cookieRows = section(PRIVACY, "cookies")!.blocks.flatMap((b) => (b.kind === "table" ? b.rows.map((r) => r[0]) : []));
    expect(cookieRows).toEqual([SESSION_COOKIE, SHARE_UNLOCK_COOKIE, DEMO_COOKIE, `${THEME_KEY} (local storage)`, `${K_ANON}, ${K_SESSION} (local storage)`]);
  });

  it("lists exactly the query parameters the collector keeps", () => {
    const kept = sanitizeUrl("https://shop.example/p?utm_source=a&ref=b&source=c&email=x%40y.z&token=t#frag");
    expect(kept.path).toBe("/p");
    expect(Object.keys(kept.utm)).toEqual(["utm_source"]);
    expect(kept.ref).toBe("c"); // ref and source share one slot, the last wins
    const visitors = texts(PRIVACY).join(" ");
    expect(visitors).toContain("(`utm_*`, `ref`, `source`)");
  });

  it("states the retention periods the plans really have", () => {
    const months = [...new Set(DEFAULT_CATALOG.plans.map((p) => p.retentionMonths))].sort((a, b) => a - b);
    expect(months).toEqual([12, 24, 48]);
    expect(texts(PRIVACY).join(" ")).toContain("(12, 24 or 48 months)");
  });

  it("lists every provider in the privacy policy's table and gives one contact address", () => {
    const where = section(PRIVACY, "where")!.blocks.find((b) => b.kind === "table");
    expect(where && where.kind === "table" && where.rows.map((r) => r[0])).toEqual(SUBPROCESSORS.map((s) => s.name));
    for (const doc of [PRIVACY, TERMS]) expect(texts(doc).join(" ")).toContain(LEGAL_EMAIL);
    for (const doc of [PRIVACY, TERMS]) {
      const all = [...texts(doc), ...doc.summary.map((s) => s.text)].join(" ");
      if (SOURCE_PUBLIC) expect(texts(TERMS).join(" ")).toContain("MIT License");
      else expect(all).not.toMatch(/open source|\bMIT\b/i);
    }
  });
});

describe("refund and cancellation policy", () => {
  const all = texts(REFUNDS).join(" ");

  it("is one of the legal documents and is linked from the terms", () => {
    expect(LEGAL_DOCS).toContain(REFUNDS);
    expect(texts(TERMS).join(" ")).toContain("[Refund and cancellation policy](/refunds)");
    expect(publicPages().map((p) => p.path)).toContain("/refunds");
  });

  it("states the trial length the billing catalog gives and the same refund window everywhere", () => {
    expect(all).toContain(`${DEFAULT_CATALOG.trial.days}-day trial`);
    expect(all).toContain(`**${DEFAULT_CATALOG.trial.days} days**`);
    expect(all).toContain(`${REFUND_WINDOW_DAYS} days`);
    expect(texts(TERMS).join(" ")).toContain(`within ${REFUND_WINDOW_DAYS} days`);
  });

  it("names the seller as merchant of record, never the provider LogBeam no longer sells through, and says where to write", () => {
    const other = Object.values(MERCHANTS).find((m) => m.id !== SELLER.id)!;
    expect(SELLER).toBe(MERCHANTS.dodo);
    expect(all).toContain("**Dodo Payments** (Dodo Payments Inc.)");
    expect(all).toContain("merchant of record");
    expect(all).toContain(SUPPORT_EMAIL);
    expect(all).toContain("support@dodopayments.com");
    // Everything about LogBeam's own billing names the seller only (customers' own Polar and Dodo webhooks stay).
    const billing = [
      ...texts(REFUNDS),
      ...section(TERMS, "plans")!.blocks.flatMap((b) => (b.kind === "list" ? b.items : [])),
      ...section(PRIVACY, "customers")!.blocks.flatMap((b) => (b.kind === "list" ? b.items : [])),
    ].join(" ");
    expect(billing).toContain(SELLER.name);
    expect(billing).not.toContain(other.name);
    expect(billing).not.toContain(other.supportEmail);
    expect(SUBPROCESSORS.map((s) => s.name)).toContain(SELLER.name);
    expect(SUBPROCESSORS.map((s) => s.name)).not.toContain(other.name);
  });

  it("uses the real names of the Billing page's buttons", () => {
    expect(all).toContain("Cancel plan");
    expect(all).toContain("Cancel trial");
  });
});

describe("Google data in the privacy policy", () => {
  it("says what Search Console data is read and kept, and carries Google's Limited Use statement", () => {
    const google = PRIVACY.sections.find((s) => s.id === "google");
    const text = JSON.stringify(google?.blocks ?? []);
    expect(text).toContain("read-only");
    expect(text).toContain("Disconnect");
    expect(text).toContain("will adhere to the Google API Services User Data Policy, including the Limited Use requirements.");
  });
});
