import { describe, expect, it } from "vitest";
import { createLogBeam, describeTarget, fieldName, formName, fromOf, observeProblems, saysNotFound, trackProblems, type ClickInfo, type ElementLike, type ProblemsEnv } from "./index";
import { fakeEnv } from "./testing";

describe("saysNotFound", () => {
  it("spots the usual not found titles and headings", () => {
    expect(saysNotFound("404: This page could not be found.", "")).toBe(true);
    expect(saysNotFound("Page not found | Acme", "")).toBe(true);
    expect(saysNotFound("Acme", "Oops! That page can't be found")).toBe(true);
    expect(saysNotFound("Acme", "This page doesn't exist")).toBe(true);
    expect(saysNotFound("Acme", "404")).toBe(true);
  });

  it("leaves ordinary pages alone", () => {
    expect(saysNotFound("Pricing | Acme", "Simple pricing")).toBe(false);
    expect(saysNotFound("Order 14045 | Acme", "Your order")).toBe(false);
    // A long heading is article text, not an error page.
    expect(saysNotFound("Blog", "Why our users never see a page that is not found, and how we fixed the last ones")).toBe(false);
  });
});

describe("fromOf", () => {
  const origin = "https://acme.com";
  it("keeps a path on the same site, without its query", () => {
    expect(fromOf("https://acme.com/blog/post?token=abc", origin)).toBe("/blog/post");
  });
  it("keeps only the host of another site", () => {
    expect(fromOf("https://www.google.com/search?q=acme", origin)).toBe("google.com");
  });
  it("is empty without a referrer", () => {
    expect(fromOf("", origin)).toBeUndefined();
  });
});

/** A minimal element tree for naming tests. */
function el(tag: string, attrs: Record<string, string> = {}, text: string | null = null, parent: ElementLike | null = null): ElementLike {
  const node: ElementLike = {
    tagName: tag.toUpperCase(),
    id: attrs.id ?? "",
    textContent: text,
    getAttribute: (n) => attrs[n] ?? null,
    closest(selector) {
      const tags = selector.split(",");
      const matches = (e: ElementLike) =>
        tags.some((s) => s === e.tagName.toLowerCase() || (s.startsWith("[role=") && e.getAttribute("role") === s.slice(6, -1)));
      return matches(node) ? node : (parent?.closest(selector) ?? null);
    },
  };
  return node;
}

describe("describeTarget", () => {
  it("names a button or link by its text, even when the click lands on an icon inside", () => {
    const button = el("button", {}, "  Buy\n now ");
    expect(describeTarget(button)).toBe('button "Buy now"');
    expect(describeTarget(el("svg", {}, null, button))).toBe('button "Buy now"');
    expect(describeTarget(el("a", { "aria-label": "Close" }, "×"))).toBe('a "Close"');
  });

  it("never reads the text of other elements, which may be a visitor's own data", () => {
    expect(describeTarget(el("div", { class: "hover:bg-x card" }, "jane@example.com"))).toBe("div.card");
    expect(describeTarget(el("img", { id: "hero" }))).toBe("img#hero");
    expect(describeTarget(el("img", { alt: "Product photo" }))).toBe('img "Product photo"');
    expect(describeTarget(el("span"))).toBe("span");
  });

  it("keeps names short", () => {
    expect(describeTarget(el("button", {}, "x".repeat(200))).length).toBeLessThanOrEqual(70);
  });
});

describe("formName and fieldName", () => {
  it("name forms by id, name or label, else by place", () => {
    expect(formName(el("form", { id: "signup" }), 0)).toBe("#signup");
    expect(formName(el("form", { name: "contact" }), 0)).toBe("contact");
    expect(formName(el("form"), 1)).toBe("form 2");
  });
  it("name fields without their value", () => {
    expect(fieldName(el("input", { name: "email", value: "jane@example.com" }))).toBe("email");
    expect(fieldName(el("input", { placeholder: "Your company" }))).toBe("Your company");
    expect(fieldName(el("textarea"))).toBe("textarea");
  });
});

function fakeProblemsEnv(opts: { status?: number; referrer?: string } = {}) {
  let clock = 0;
  let timers: { at: number; fn: () => void }[] = [];
  let path = "/pricing";
  const clues = { title: "Pricing", heading: "Pricing", marked: false };
  let selecting = false;
  const h = { click: (_: ClickInfo) => {}, input: (_k: object, _f: string, _d: string) => {}, submit: (_k: object, _f: string) => {}, leave: () => {}, arrive: () => {} };
  const env: ProblemsEnv = {
    status: () => opts.status,
    clues: () => clues,
    path: () => path,
    referrer: opts.referrer ?? "",
    origin: "https://acme.com",
    now: () => clock,
    later: (fn, ms) => void timers.push({ at: clock + ms, fn }),
    selecting: () => selecting,
    onClick: (fn) => (h.click = fn),
    onInput: (fn) => (h.input = fn),
    onSubmit: (fn) => (h.submit = fn),
    onNavigate: (l, a) => ((h.leave = l), (h.arrive = a)),
  };
  const tick = (ms: number) => {
    clock += ms;
    const due = timers.filter((t) => t.at <= clock);
    timers = timers.filter((t) => t.at > clock);
    for (const t of due) t.fn();
  };
  return {
    env,
    clues,
    tick,
    click: (target: string, x = 10, y = 10, skip = false) => h.click({ x, y, target, skip }),
    input: (key: object, form: string, field: string) => h.input(key, form, field),
    submit: (key: object, form: string) => h.submit(key, form),
    leave: () => h.leave(),
    goTo: (p: string) => (h.leave(), (path = p), h.arrive()),
    select: (on: boolean) => (selecting = on),
  };
}

function watch(opts?: Parameters<typeof fakeProblemsEnv>[0]) {
  const f = fakeProblemsEnv(opts);
  const sent: [string, Record<string, unknown>][] = [];
  observeProblems((name, props) => sent.push([name, props]), f.env);
  return { ...f, sent };
}

describe("not found pages", () => {
  it("reports a 404 answer at once, with the site that linked to it", () => {
    const w = watch({ status: 404, referrer: "https://news.example.org/item?id=1" });
    expect(w.sent).toEqual([["lb:not_found", { from: "news.example.org" }]]);
    w.tick(2000);
    expect(w.sent).toHaveLength(1);
  });

  it("reads the page a moment after it shows when the server said nothing", () => {
    const w = watch({ status: 200 });
    w.clues.title = "Page not found";
    expect(w.sent).toEqual([]);
    w.tick(1000);
    expect(w.sent).toEqual([["lb:not_found", {}]]);
  });

  it("takes the logbeam-404 meta tag as a not found page", () => {
    const w = watch();
    w.clues.marked = true;
    w.tick(1000);
    expect(w.sent).toEqual([["lb:not_found", {}]]);
  });

  it("checks each page of a single-page app, naming the page the visitor came from", () => {
    const w = watch();
    w.tick(1000);
    expect(w.sent).toEqual([]);
    w.goTo("/old-link");
    w.clues.heading = "404";
    w.tick(1000);
    expect(w.sent).toEqual([["lb:not_found", { from: "/pricing" }]]);
  });

  it("forgets a check when the visitor moved on before it ran", () => {
    const w = watch();
    w.goTo("/a");
    w.tick(500);
    w.goTo("/b");
    w.clues.title = "Not found";
    w.tick(500); // /a's check: no longer the page shown
    expect(w.sent).toEqual([]);
    w.tick(500); // /b's check
    expect(w.sent).toEqual([["lb:not_found", { from: "/a" }]]);
  });
});

describe("rage clicks", () => {
  it("reports 3 or more quick clicks on the same spot, once, after the burst", () => {
    const w = watch();
    w.tick(1000);
    for (let i = 0; i < 5; i++) {
      w.click('button "Pay"', 100 + i, 200);
      w.tick(150);
    }
    expect(w.sent).toEqual([]);
    w.tick(1000);
    expect(w.sent).toEqual([["lb:rage_click", { target: 'button "Pay"', clicks: 5 }]]);
  });

  it("ignores a double click, slow clicks and clicks spread out", () => {
    const w = watch();
    w.click("a"), w.click("a");
    w.tick(2000);
    for (let i = 0; i < 3; i++) w.click("b"), w.tick(1500);
    for (let i = 0; i < 3; i++) w.click("c", i * 50, 0);
    w.tick(2000);
    expect(w.sent).toEqual([]);
  });

  it("ignores clicks in text fields and triple clicks that select text", () => {
    const w = watch();
    for (let i = 0; i < 4; i++) w.click("input#q", 0, 0, true);
    w.tick(2000);
    w.click("p.intro"), w.click("p.intro");
    w.select(true); // the third click selected the paragraph
    w.click("p.intro");
    w.select(false); // and the visitor clicked elsewhere before the burst ended
    w.tick(2000);
    expect(w.sent).toEqual([]);
  });

  it("sends a burst still going when the visitor leaves", () => {
    const w = watch();
    for (let i = 0; i < 3; i++) w.click('button "Next"');
    w.leave();
    expect(w.sent).toEqual([["lb:rage_click", { target: 'button "Next"', clicks: 3 }]]);
  });
});

describe("forms", () => {
  const form = {};

  it("counts a started form left without sending, with the last field touched", () => {
    const w = watch();
    w.input(form, "#signup", "email");
    w.input(form, "#signup", "company");
    w.leave();
    w.leave(); // hidden twice: still one
    expect(w.sent).toEqual([["lb:form_left", { form: "#signup", field: "company" }]]);
  });

  it("counts a sent form, and marks it when the visitor came back to send it", () => {
    const w = watch();
    w.input(form, "#signup", "email");
    w.submit(form, "#signup");
    w.leave();
    w.input(form, "#signup", "email");
    w.leave(); // switched tabs
    w.submit(form, "#signup"); // came back and sent it
    expect(w.sent).toEqual([
      ["lb:form_sent", { form: "#signup" }],
      ["lb:form_left", { form: "#signup", field: "email" }],
      ["lb:form_sent", { form: "#signup", returned: true }],
    ]);
  });

  it("ignores forms nobody typed in", () => {
    const w = watch();
    w.submit(form, "#sign-out");
    w.leave();
    expect(w.sent).toEqual([]);
  });

  it("forgets a page's forms after a single-page app moves on", () => {
    const w = watch();
    w.input(form, "#search", "q");
    w.goTo("/results");
    w.leave();
    expect(w.sent.filter(([n]) => n === "lb:form_left")).toHaveLength(1);
  });
});

describe("trackProblems", () => {
  it("sends problems through the tracker as add-on events", () => {
    const { env, events } = fakeEnv();
    const lb = createLogBeam({ projectKey: "lb_test", env, flushDelay: 0 });
    const f = fakeProblemsEnv({ status: 404 });
    trackProblems(lb, f.env);
    lb.flush();
    expect(events()).toMatchObject([{ type: "event", name: "lb:not_found", props: {}, url: "https://example.com/pricing" }]);
  });
});
