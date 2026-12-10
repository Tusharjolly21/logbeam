import { SHARE_CARDS } from "@logbeam/sites";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("./share-actions", () => ({
  enableShare: vi.fn(),
  regenerateShare: vi.fn(),
  disableShare: vi.fn(),
  saveShareOptions: vi.fn(),
  saveSharePassword: vi.fn(),
}));
vi.mock("./warehouse/actions", () => ({ saveExport: vi.fn(), stopExport: vi.fn() }));

const { ShareLinkRow } = await import("./share-form");
const { ShareOptionsForm } = await import("./share-options-form");
const { ExportRows } = await import("./warehouse/export-form");

const render = <P extends object>(c: (p: P) => React.ReactNode, p: P) => renderToStaticMarkup(createElement(c as never, p as never));

describe("Public link rows", () => {
  it("no link yet: one row offering to create it", () => {
    const html = render(ShareLinkRow, { siteId: "s1", token: null });
    expect(html).toContain("No public link yet");
    expect(html).toContain("Create link");
    expect(html).not.toContain("Copy link");
  });

  it("a link: its address, Copy, and open, replace and turn off in the menu", () => {
    const html = render(ShareLinkRow, { siteId: "s1", token: "tok_123" });
    expect(html).toContain("/share/tok_123");
    expect(html).toContain("Copy link");
    expect(html).toContain("Open page");
    expect(html).toContain("Replace link");
    expect(html).toContain("Turn off link");
  });

  it("options: a row per card with how many are shown, and password and embed rows", () => {
    const cards = SHARE_CARDS.slice(0, 2);
    const html = render(ShareOptionsForm, { siteId: "s1", view: { token: "t", all: SHARE_CARDS, cards, hasPassword: false, embed: false } });
    expect(html).toContain(`${cards.length} of ${SHARE_CARDS.length} shown`);
    expect(html).toContain("Add password");
    expect(html).toContain("Embed on your website");
    expect(html).toContain("Anyone with the link can open the page.");
  });

  it("with a password, embedding is off and says why", () => {
    const html = render(ShareOptionsForm, { siteId: "s1", view: { token: "t", all: SHARE_CARDS, cards: [...SHARE_CARDS], hasPassword: true, embed: false } });
    expect(html).toContain("Remove the password first");
    expect(html).toContain(">Change<");
  });
});

describe("Warehouse export rows", () => {
  const view = {
    provider: "r2" as const,
    location: "acc",
    bucket: "analytics",
    prefix: "logbeam",
    format: "parquet" as const,
    destination: "r2://analytics/logbeam",
    keyHint: "…ab12",
    status: "exporting" as const,
    lastExportedDay: "2026-12-09",
    lastRunAt: "2026-12-10T02:00:00Z",
    lastError: null,
    lastDayLabel: "Dec 9, 2026",
    lastRunLabel: "Dec 10, 2:00 AM",
  };

  it("no export: a logo row per storage, each with Set up", () => {
    const html = render(ExportRows, { siteId: "s1", view: null, canEdit: true });
    for (const name of ["Cloudflare R2", "Amazon S3", "Google Cloud Storage"]) expect(html).toContain(name);
    expect(html.match(/>Set up</g)).toHaveLength(3);
  });

  it("viewers without an export see one plain row", () => {
    const html = render(ExportRows, { siteId: "s1", view: null, canEdit: false });
    expect(html).toContain("No export is set up");
    expect(html).not.toContain(">Set up<");
  });

  it("an export: the bucket with a green pill, what it wrote, and change and stop in the menu", () => {
    const html = render(ExportRows, { siteId: "s1", view, canEdit: true });
    expect(html).toContain('data-tone="good"');
    expect(html).toContain(view.destination);
    expect(html).toContain("Dec 9, 2026");
    expect(html).toContain("Dec 10, 2:00 AM");
    expect(html).toContain("…ab12 · Parquet");
    expect(html).toContain("Change keys or place");
    expect(html).toContain("Stop export");
  });

  it("a failing export shows a red pill and the error", () => {
    const html = render(ExportRows, { siteId: "s1", view: { ...view, status: "failing" as const, lastError: "Access denied." }, canEdit: false });
    expect(html).toContain('data-tone="bad"');
    expect(html).toContain("Access denied.");
    expect(html).not.toContain("Stop export");
  });
});
