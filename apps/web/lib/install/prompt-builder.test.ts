import { describe, expect, it } from "vitest";
import { combinedPrompt, listPhrase, type PromptSection, QUEUE_STUB, soloPrompt } from "./prompt-builder";

const site = { domain: "nexus-ui.com", scriptSrc: "https://cdn.logbeam.io/script.js" };

const plain: PromptSection = {
  label: "Do a plain thing",
  lead: (where) => `Do a plain thing on ${where}.`,
  steps: ["First step.", "Second step."],
  rules: ["decide", "nothingElse"],
  report: ["what you did"],
};
const caller: PromptSection = {
  label: "Call the script",
  lead: (where) => `Call the script on ${where}.`,
  steps: ["Call it."],
  needs: { productMode: true, queue: true },
  rules: ["decide", "noPackage", "nothingElse"],
  report: ["where you call it"],
  footer: "Guides: https://logbeam.io/docs",
};
const queueOnly: PromptSection = { ...caller, label: "Queue only", needs: { queue: true }, report: [], footer: undefined };

const optional: PromptSection = { ...plain, label: "Maybe do it", skipIf: "the site has no checkout" };

const count = (text: string, part: string) => text.split(part).length - 1;

describe("skipIf", () => {
  it("alone, says to change nothing and tell me, before any step", () => {
    const p = soloPrompt(optional, site);
    expect(p).toContain("If the site has no checkout, change nothing and tell me so.");
    expect(p.indexOf("change nothing")).toBeLessThan(p.indexOf("1. First step."));
    expect(p).not.toContain("skipped");
  });

  it("in a combined prompt, skips just that part and asks once which parts were skipped", () => {
    const p = combinedPrompt([plain, optional], site);
    expect(p).toContain("If the site has no checkout, skip this part and say so in your report.");
    expect(count(p, "skip this part")).toBe(1);
    expect(p.trimEnd().split("\n").at(-1)).toBe("- which parts you skipped, and why");
  });

  it("asks about skipped parts only when a part can be skipped", () => {
    expect(combinedPrompt([plain, caller], site)).not.toContain("skipped");
  });
});

describe("soloPrompt", () => {
  it("names the site in its lead, numbers the steps and reports the files changed first", () => {
    const p = soloPrompt(plain, site);
    expect(p.startsWith("Do a plain thing on this project (the website nexus-ui.com).")).toBe(true);
    expect(p).toContain("1. First step.\n2. Second step.");
    expect(p).toContain("When you're done, tell me which files you changed and what you did.");
  });

  it("wraps a caller's steps: product mode first, the queue stub last", () => {
    const lines = soloPrompt(caller, site).split("\n");
    expect(lines.find((l) => l.startsWith("1."))).toContain(`Find the LogBeam script tag (src ${site.scriptSrc})`);
    expect(lines.find((l) => l.startsWith("2."))).toBe("2. Call it.");
    expect(lines.find((l) => l.startsWith("3."))).toContain("These calls can run before the LogBeam script has loaded");
    expect(lines.at(-1)).toMatch(/Guides: https:\/\/logbeam\.io\/docs$/);
  });

  it("prints only the rules the section asks for, in a fixed order", () => {
    const p = soloPrompt(caller, site);
    const rules = p.slice(p.indexOf("Rules:")).split("\n").filter((l) => l.startsWith("- "));
    expect(rules).toEqual([
      "- Don't ask me questions unless something truly blocks you. Pick the sensible option and tell me what you chose.",
      "- Don't install a package for this.",
      "- Don't change anything else, and don't commit or push unless I ask.",
    ]);
  });
});

describe("combinedPrompt", () => {
  const p = combinedPrompt([plain, caller, queueOnly], site);

  it("opens with the site and an overview of the parts, in order", () => {
    expect(p.startsWith("Set up LogBeam on this project (the website nexus-ui.com) in one go. There are 4 parts.")).toBe(true);
    expect(p).toContain("1. Do a plain thing\n2. Get the page ready for LogBeam calls\n3. Call the script\n4. Queue only");
    expect(p.indexOf("## Part 1: Do a plain thing")).toBeLessThan(p.indexOf("## Part 2: Get the page ready"));
    expect(p.indexOf("## Part 2: Get the page ready")).toBeLessThan(p.indexOf("## Part 3: Call the script"));
  });

  it("does the shared groundwork once, right before the first part that needs it", () => {
    expect(count(p, QUEUE_STUB)).toBe(1);
    expect(count(p, 'data-mode="product"')).toBe(1);
  });

  it("leaves product mode out when no part needs it", () => {
    const q = combinedPrompt([plain, queueOnly], site);
    expect(q).toContain(QUEUE_STUB);
    expect(q).not.toContain('data-mode="product"');
    expect(combinedPrompt([plain, { ...plain, label: "Again" }], site)).not.toContain("Get the page ready");
  });

  it("states each rule once and reports once, with every part's asks", () => {
    expect(count(p, "Rules:")).toBe(1);
    expect(count(p, "Don't ask me questions")).toBe(1);
    expect(count(p, "When you're done")).toBe(1);
    expect(p).toContain("When you're done, tell me:\n- which files you changed\n- what you did\n- where you call it");
    expect(p.trimEnd().endsWith("Guides: https://logbeam.io/docs")).toBe(true);
  });

  it("uses each part's lead without repeating the site", () => {
    expect(p).toContain("Call the script on this project.");
    expect(count(p, "nexus-ui.com")).toBe(1);
  });

  it("is the solo prompt when there is one section", () => {
    expect(combinedPrompt([caller], site)).toBe(soloPrompt(caller, site));
  });
});

describe("listPhrase", () => {
  it("joins like a sentence", () => {
    expect(listPhrase([])).toBe("");
    expect(listPhrase(["a"])).toBe("a");
    expect(listPhrase(["a", "b"])).toBe("a and b");
    expect(listPhrase(["a", "b", "c"])).toBe("a, b and c");
  });
});
