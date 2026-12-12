/**
 * One builder for every setup prompt LogBeam hands to a coding agent. Each feature (the tracking script, People,
 * custom events, revenue, AI crawlers...) is a `PromptSection`: what it asks for, its steps, the rules it needs and what
 * the agent should report. `soloPrompt` turns one section into the prompt a feature page copies; `combinedPrompt` turns
 * several into one message with numbered parts, sharing what they have in common (getting the tag ready for calls, the
 * rules, the report) instead of repeating it per feature.
 */

/** Lets calls run before the deferred script has loaded; the script replays them. */
export const QUEUE_STUB = "window.logbeam = window.logbeam || function () { (window.logbeam.q = window.logbeam.q || []).push(arguments) };";

export type RuleId = "decide" | "noPackage" | "keepAttributes" | "noCookies" | "optOut" | "nothingElse";

const RULE_TEXT: Record<RuleId, string> = {
  decide: "Don't ask me questions unless something truly blocks you. Pick the sensible option and tell me what you chose.",
  keepAttributes: "Keep every attribute of the LogBeam tags exactly as written.",
  noPackage: "Don't install a package for this.",
  noCookies: "Don't add cookies, a consent banner or router code: page views on client-side navigation are counted automatically.",
  optOut: "If the site already skips its other analytics for some visits (an opt-out), skip LogBeam the same way.",
  nothingElse: "Don't change anything else, and don't commit or push unless I ask.",
};

/** Rules print in this order, each once, whichever sections asked for them. */
const RULE_ORDER: readonly RuleId[] = ["decide", "keepAttributes", "noPackage", "noCookies", "optOut", "nothingElse"];

export interface PromptSection {
  /** Short name, used for the parts of a combined prompt: "Tracking script". */
  label: string;
  /** The opening sentence. `where` is "this project (the website example.com)" alone, "this project" in a part. */
  lead: (where: string) => string;
  /** Lines before the numbered steps. */
  before?: readonly string[];
  steps?: readonly string[];
  /** Lines after the numbered steps. */
  after?: readonly string[];
  /**
   * When this feature may not apply to a site, as a clause: "the site takes no payments". The default setup prompt
   * holds every feature, so a part that doesn't fit is skipped and named in the report instead of forced in.
   */
  skipIf?: string;
  /** Calls into window.logbeam: the tag must be in Product mode (`productMode`) or calls may run before it loads. */
  needs?: { productMode?: boolean; queue?: boolean };
  rules: readonly RuleId[];
  /** What to tell me besides the files changed, as a phrase: "which user details you send". */
  report?: readonly string[];
  /** A last line, such as where the guides are. */
  footer?: string;
}

/** Making sure the tag can link visits to people: without data-mode="product" the script keeps no id. */
export function productModeStep(scriptSrc: string): string {
  return `Find the LogBeam script tag (src ${scriptSrc}). If it has no data-mode="product" attribute, add it. Keep its other attributes exactly as they are.`;
}

export const QUEUE_STEP = [
  "These calls can run before the LogBeam script has loaded, so add this line once, before the first call (for example in the root layout, right before the script tag):",
  "",
  `   ${QUEUE_STUB}`,
  "",
  "   In TypeScript, declare window.logbeam as an optional function so it compiles.",
].join("\n");

function numbered(steps: readonly string[]): string[] {
  return steps.map((s, i) => `${i + 1}. ${s}`);
}

function rulesOf(sections: readonly PromptSection[]): string[] {
  const wanted = new Set(sections.flatMap((s) => s.rules));
  return ["Rules:", ...RULE_ORDER.filter((r) => wanted.has(r)).map((r) => `- ${RULE_TEXT[r]}`)];
}

/** "a", "a and b", "a, b and c". */
export function listPhrase(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function blank(lines: readonly string[] | undefined): string[] {
  return lines?.length ? [...lines, ""] : [];
}

/** What to do when a section doesn't fit the site: alone there is nothing else to do, in a part the rest goes on. */
export function skipLine(skipIf: string, inPart: boolean): string {
  return inPart ? `If ${skipIf}, skip this part and say so in your report.` : `If ${skipIf}, change nothing and tell me so.`;
}

/** The body of a section: its lines, steps and closing lines, with `extra` steps around its own. */
function body(section: PromptSection, pre: readonly string[] = [], post: readonly string[] = [], inPart = false): string[] {
  const steps = [...pre, ...(section.steps ?? []), ...post];
  const skip = section.skipIf ? [skipLine(section.skipIf, inPart)] : undefined;
  return [...blank(skip), ...blank(section.before), ...blank(steps.length ? numbered(steps) : undefined), ...blank(section.after)];
}

/** One feature's prompt, as a feature page copies it. */
export function soloPrompt(section: PromptSection, { domain, scriptSrc }: { domain: string; scriptSrc: string }): string {
  const pre = section.needs?.productMode ? [productModeStep(scriptSrc)] : [];
  const post = section.needs?.queue ? [QUEUE_STEP] : [];
  const report = section.report ?? [];
  const lines = [
    section.lead(`this project (the website ${domain})`),
    "",
    ...body(section, pre, post),
    ...rulesOf([section]),
    "",
    `When you're done, tell me ${listPhrase(["which files you changed", ...report])}.${section.footer ? ` ${section.footer}` : ""}`,
  ];
  return lines.join("\n");
}

/** Several features as one prompt: an overview, then one part per feature, then the shared rules and one report. */
export function combinedPrompt(sections: readonly PromptSection[], { domain, scriptSrc }: { domain: string; scriptSrc: string }): string {
  if (sections.length === 1) return soloPrompt(sections[0]!, { domain, scriptSrc });
  const needsProduct = sections.some((s) => s.needs?.productMode);
  const needsQueue = sections.some((s) => s.needs?.queue);
  // The shared groundwork goes right before the first part that calls into the script, once.
  const firstCaller = sections.findIndex((s) => s.needs?.productMode || s.needs?.queue);
  const prep: PromptSection | null =
    needsProduct || needsQueue
      ? {
          label: "Get the page ready for LogBeam calls",
          lead: () => "The parts after this one call window.logbeam from the site's code. Set that up once:",
          steps: [...(needsProduct ? [productModeStep(scriptSrc)] : []), ...(needsQueue ? [QUEUE_STEP] : [])],
          rules: [],
        }
      : null;
  const parts = prep ? [...sections.slice(0, firstCaller), prep, ...sections.slice(firstCaller)] : [...sections];
  const skippable = sections.some((s) => s.skipIf);
  const reports = ["which files you changed", ...sections.flatMap((s) => s.report ?? []), ...(skippable ? ["which parts you skipped, and why"] : [])];
  const footers = sections.flatMap((s) => (s.footer ? [s.footer] : []));
  const lines = [
    `Set up LogBeam on this project (the website ${domain}) in one go. There are ${parts.length} parts. Do them in order, then report back once at the end:`,
    "",
    ...numbered(parts.map((p) => p.label)),
    "",
    ...parts.flatMap((p, i) => [`## Part ${i + 1}: ${p.label}`, "", p.lead("this project"), "", ...body(p, [], [], true)]),
    ...rulesOf(sections),
    "",
    "When you're done, tell me:",
    ...reports.map((r) => `- ${r}`),
    ...(footers.length ? ["", ...footers] : []),
  ];
  return lines.join("\n");
}
