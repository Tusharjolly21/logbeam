import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  createMemoryRevenueWebhookStore,
  createMemorySiteStore,
  createRevenueWebhookLookup,
  createRevenueWebhookService,
  createSecretBox,
  createSiteService,
  looksLikeWebhookId,
  newWebhookId,
  parseSecretKey,
} from "./index";

const SECRET = "whsec_" + randomBytes(24).toString("base64");

async function setup(mode: "product" | "private" = "product") {
  const sites = createMemorySiteStore();
  const svc = createSiteService(sites);
  const made = await svc.create("w1", { domain: "example.com", mode }, { maxSites: 5 });
  if (!made.ok) throw new Error("setup");
  const box = createSecretBox(randomBytes(32));
  const store = createMemoryRevenueWebhookStore(async (id) => {
    const s = await sites.get("w1", id);
    return s ? { id: s.id, mode: s.mode } : null;
  });
  return { siteId: made.value.id, box, store, webhooks: createRevenueWebhookService(sites, store, box), lookup: createRevenueWebhookLookup(store, box) };
}

describe("secret box", () => {
  it("seals with a fresh nonce and opens only with the same key, untouched", () => {
    const box = createSecretBox(randomBytes(32));
    const a = box.seal("whsec_abc");
    const b = box.seal("whsec_abc");
    expect(a).not.toBe(b);
    expect(a).not.toContain("whsec_abc");
    expect(box.open(a)).toBe("whsec_abc");
    expect(createSecretBox(randomBytes(32)).open(a)).toBeNull();
    const [v, nonce, body] = a.split(".");
    const flipped = body!.slice(0, -2) + (body!.endsWith("AA") ? "BA" : "AA");
    expect(box.open(`${v}.${nonce}.${flipped}`)).toBeNull();
    expect(box.open("v2.x.y")).toBeNull();
    expect(box.open("garbage")).toBeNull();
  });

  it("reads a 32-byte key in base64 or base64url, and nothing else", () => {
    const key = randomBytes(32);
    expect(parseSecretKey(key.toString("base64"))?.equals(key)).toBe(true);
    expect(parseSecretKey(key.toString("base64url"))?.equals(key)).toBe(true);
    expect(parseSecretKey(randomBytes(16).toString("base64"))).toBeNull();
    expect(parseSecretKey(undefined)).toBeNull();
    expect(() => createSecretBox(randomBytes(16))).toThrow();
  });
});

describe("revenue webhooks", () => {
  it("makes endpoint ids that are recognizable and random", () => {
    const id = newWebhookId();
    expect(looksLikeWebhookId(id)).toBe(true);
    expect(newWebhookId()).not.toBe(id);
    expect(looksLikeWebhookId(id + "x")).toBe(false);
    expect(looksLikeWebhookId("lb_rev_" + id.slice(6))).toBe(false);
  });

  it("makes the endpoint first, takes the secret after, looks it up and disconnects", async () => {
    const { siteId, store, webhooks, lookup } = await setup();
    const endpoint = await webhooks.createEndpoint("w1", siteId, "dodo");
    if (!endpoint.ok) throw new Error(endpoint.error);
    expect(endpoint.value).toMatchObject({ provider: "dodo", hasSecret: false });
    expect(looksLikeWebhookId(endpoint.value.webhookId)).toBe(true);
    expect(await lookup(endpoint.value.webhookId)).toBeNull(); // no deliveries before the secret is saved
    const again = await webhooks.createEndpoint("w1", siteId, "dodo");
    expect(again).toMatchObject({ ok: true, value: { webhookId: endpoint.value.webhookId } });

    const saved = await webhooks.saveSecret("w1", siteId, "dodo", `  ${SECRET} `);
    expect(saved).toMatchObject({ ok: true, value: { webhookId: endpoint.value.webhookId, hasSecret: true } });
    expect(await lookup(endpoint.value.webhookId)).toEqual({ site: { id: siteId, mode: "product" }, provider: "dodo", signingSecret: SECRET });
    expect((await store.getByWebhookId(endpoint.value.webhookId))?.sealedSecret).not.toContain(SECRET.slice(6));

    const other = "whsec_" + randomBytes(24).toString("base64");
    await webhooks.saveSecret("w1", siteId, "dodo", other);
    expect((await lookup(endpoint.value.webhookId))?.signingSecret).toBe(other);

    expect(await webhooks.disconnect("w1", siteId, "dodo")).toEqual({ ok: true, value: true });
    expect(await lookup(endpoint.value.webhookId)).toBeNull();
    expect(await webhooks.list("w1", siteId)).toEqual({ ok: true, value: [] });
    const fresh = await webhooks.createEndpoint("w1", siteId, "dodo");
    expect(fresh.ok && fresh.value.webhookId).not.toBe(endpoint.value.webhookId);
  });

  it("refuses a malformed secret, a secret before the endpoint, another workspace's site and Private mode", async () => {
    const { siteId, webhooks } = await setup();
    expect(await webhooks.saveSecret("w1", siteId, "dodo", SECRET)).toEqual({ ok: false, error: "not_created" });
    await webhooks.createEndpoint("w1", siteId, "dodo");
    expect(await webhooks.saveSecret("w1", siteId, "dodo", "sk_live_123")).toEqual({ ok: false, error: "invalid_secret" });
    expect(await webhooks.saveSecret("w1", siteId, "dodo", "whsec_short")).toEqual({ ok: false, error: "invalid_secret" });
    expect(await webhooks.createEndpoint("w2", siteId, "dodo")).toEqual({ ok: false, error: "not_found" });
    expect(await webhooks.saveSecret("w2", siteId, "dodo", SECRET)).toEqual({ ok: false, error: "not_found" });
    expect(await webhooks.list("w2", siteId)).toEqual({ ok: false, error: "not_found" });
    const priv = await setup("private");
    expect(await priv.webhooks.createEndpoint("w1", priv.siteId, "dodo")).toEqual({ ok: false, error: "needs_product_mode" });
  });

  it("finds nothing for ids that are not ours or a secret sealed under another key", async () => {
    const { siteId, store, webhooks } = await setup();
    const made = await webhooks.createEndpoint("w1", siteId, "dodo");
    if (!made.ok) throw new Error(made.error);
    await webhooks.saveSecret("w1", siteId, "dodo", SECRET);
    const rotated = createRevenueWebhookLookup(store, createSecretBox(randomBytes(32)));
    expect(await rotated(made.value.webhookId)).toBeNull();
    const { lookup } = await setup();
    expect(await lookup("not-an-id")).toBeNull();
    expect(await lookup(newWebhookId())).toBeNull();
  });
});
