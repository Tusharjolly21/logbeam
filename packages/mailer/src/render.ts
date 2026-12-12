export interface EmailStat {
  label: string;
  /** Already formatted, e.g. "1,204" or "2m 18s". */
  value: string;
  /** Change against the previous period, e.g. "12%", with the tone it is shown in. */
  change?: { text: string; direction: "up" | "down" | "flat"; tone: "good" | "bad" | "neutral" };
}

export interface EmailListRow {
  label: string;
  /** Already formatted. */
  value: string;
  /** 0..1, the length of the bar behind the row (the row's value against the top row's). */
  share: number;
}

export interface EmailList {
  title: string;
  /** Heading of the number column, e.g. "Visitors". */
  valueLabel: string;
  rows: EmailListRow[];
  /** Shown instead of the table when there are no rows. */
  empty: string;
}

export interface EmailContent {
  /** Small line above the heading, e.g. "Weekly report · Nov 30 – Dec 6, 2026". */
  eyebrow?: string;
  heading: string;
  /** Plain text; escaped for HTML. */
  paragraphs: string[];
  /** Headline numbers, two to a row, after the paragraphs. */
  stats?: EmailStat[];
  /** Ranked lists with bars (top pages, top sources), after the numbers. */
  lists?: EmailList[];
  /** One primary button. Shown as a button in HTML and as a bare URL in text. */
  action?: { label: string; url: string };
  /** Small print under the button, e.g. when a link expires. */
  footnote?: string;
  /** Small links under the card, e.g. "Manage email reports" and "Unsubscribe". */
  links?: { label: string; url: string }[];
  /**
   * The LogBeam mark shown before the name at the top: an http(s) PNG (email clients do not show SVG)
   * and its size in CSS pixels. Without it, or when the client blocks images, the name stands alone.
   */
  logo?: EmailLogo;
}

export interface EmailImage {
  url: string;
  /** Size in CSS pixels. */
  width: number;
  height: number;
}

/**
 * The ink mark, plus an optional white one for mail apps that turn emails dark. The white one should
 * have a thin pure black outline: see DARK_MODE_CSS for where it shows and why.
 */
export interface EmailLogo extends EmailImage {
  dark?: EmailImage;
}

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ESCAPES[c]!);

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Helvetica,Arial,sans-serif";
const INK = "#1d1d1f";
const MUTED = "#6e6e73";
const TRAY = "#f0f0f3";
const LINE = "#e5e5ea";
const TONES = { good: "#1f8a3b", bad: "#d92d20", neutral: MUTED } as const;
const ARROWS = { up: "&#9650;", down: "&#9660;", flat: "" } as const;
const WORDS = { up: "up", down: "down", flat: "no change" } as const;

const isHttp = (url: string) => /^https?:\/\//i.test(url);

// Tables, not flexbox or grid: Outlook and Gmail only lay out tables reliably.
function statsHtml(stats: EmailStat[]): string {
  // Gaps between tiles only, so the tiles line up with the lists below.
  const cell = (s: EmailStat | undefined, left: boolean) => {
    const pad = left ? "padding:5px 5px 5px 0" : "padding:5px 0 5px 5px";
    if (!s) return `<td width="50%" style="${pad}"></td>`;
    const change = s.change
      ? `<div style="margin-top:6px;font-size:12px;font-weight:600;color:${TONES[s.change.tone]}">${ARROWS[s.change.direction]} ${escapeHtml(s.change.text)}</div>`
      : `<div style="margin-top:6px;font-size:12px;color:${MUTED}">&nbsp;</div>`;
    return (
      `<td width="50%" valign="top" style="${pad}">` +
      `<div style="background:${TRAY};border-radius:14px;padding:4px">` +
      `<div style="padding:4px 10px 6px;font-size:12px;font-weight:500;color:${MUTED};white-space:nowrap">${escapeHtml(s.label)}</div>` +
      `<div style="background:#ffffff;border-radius:11px;padding:12px 12px">` +
      `<div style="font-size:24px;line-height:1.1;font-weight:600;letter-spacing:-0.02em;color:${INK}">${escapeHtml(s.value)}</div>` +
      change +
      `</div></div></td>`
    );
  };
  let rows = "";
  for (let i = 0; i < stats.length; i += 2) rows += `<tr>${cell(stats[i], true)}${cell(stats[i + 1], false)}</tr>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0">${rows}</table>`;
}

function listHtml(list: EmailList): string {
  const head =
    `<tr><td style="padding:0 0 8px;font-size:13px;font-weight:600;color:${INK}">${escapeHtml(list.title)}</td>` +
    `<td align="right" style="padding:0 0 8px;font-size:12px;font-weight:500;color:${MUTED}">${escapeHtml(list.valueLabel)}</td></tr>`;
  if (list.rows.length === 0) {
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0 0">${head}<tr><td colspan="2" style="padding:10px 0;font-size:13px;color:${MUTED}">${escapeHtml(list.empty)}</td></tr></table>`;
  }
  const rows = list.rows
    .map((r) => {
      const pct = Math.max(2, Math.min(100, Math.round(r.share * 100)));
      return (
        `<tr><td colspan="2" style="padding:0 0 4px">` +
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:linear-gradient(90deg,rgba(0,113,227,0.10) ${pct}%,transparent ${pct}%);border-radius:8px">` +
        `<tr><td style="padding:7px 10px;font-size:13px;color:${INK};word-break:break-all">${escapeHtml(r.label)}</td>` +
        `<td align="right" style="padding:7px 10px;font-size:13px;font-weight:600;color:${INK};white-space:nowrap">${escapeHtml(r.value)}</td></tr>` +
        `</table></td></tr>`
      );
    })
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0 0">${head}${rows}</table>`;
}

function statText(s: EmailStat): string {
  const change = s.change ? (s.change.direction === "flat" ? ` (${WORDS.flat})` : ` (${WORDS[s.change.direction]} ${s.change.text})`) : "";
  return `${s.label}: ${s.value}${change}`;
}

const NAME_STYLE = `font-size:15px;font-weight:600;letter-spacing:-0.01em;color:${INK}`;

/** Class names the dark mode rules in DARK_MODE_CSS look for. */
export const LOGO_CLASSES = { ink: "lb-mark-ink", dark: "lb-mark-dark" } as const;

/**
 * Mail apps darken emails in different ways, and the ink mark (an image, which no app recolours) would
 * vanish on a page they turned dark. So the white mark replaces it where we can tell:
 *
 * - Gmail (web, iOS, Android) turns the page dark itself and offers no dark mode media query. Its
 *   one hook is the <u></u> it puts before the body (`u + .body`), true in light and dark mode alike.
 *   There the white mark is drawn with `mix-blend-mode: difference`, which paints it as the opposite
 *   of whatever is behind it: near black on a light page, near white on a page Gmail turned dark.
 *   Its black outline blends to exactly the colour behind it, so it disappears; if blending were
 *   ever missing, the outline keeps the white mark visible on a light page.
 * - Outlook.com and the Outlook apps mark every element they recolour with data-ogsc / data-ogsb.
 *   That only happens in dark mode, so there the white mark is shown as it is.
 * - Everywhere else (Apple Mail, Outlook for Windows, Yahoo) the email stays light, as the
 *   color-scheme meta asks, and keeps the ink mark. Apps that drop <style> also keep the ink mark.
 */
const DARK_MODE_CSS = [
  `u + .body .${LOGO_CLASSES.ink}{display:none !important}` +
    `u + .body .${LOGO_CLASSES.dark}{display:block !important;mix-blend-mode:difference}`,
  // A block of its own: Gmail does not support attribute selectors and drops any <style> that has one.
  `[data-ogsc] .${LOGO_CLASSES.ink},[data-ogsb] .${LOGO_CLASSES.ink}{display:none !important}` +
    `[data-ogsc] .${LOGO_CLASSES.dark},[data-ogsb] .${LOGO_CLASSES.dark}{display:block !important}`,
] as const;

function imgHtml(image: EmailImage, className: string, hidden: boolean): string {
  const w = Math.round(image.width);
  const h = Math.round(image.height);
  return `<img class="${className}" src="${escapeHtml(image.url)}" width="${w}" height="${h}" alt="" style="display:${hidden ? "none" : "block"};border:0;width:${w}px;height:${h}px">`;
}

/** The name at the top of every email, after the mark when there is one. The alt text is empty: the name is right there. */
function brandHtml(logo: EmailLogo | undefined): string {
  if (!logo) return `<p style="margin:0 0 24px;${NAME_STYLE}">LogBeam</p>`;
  // Outlook for Windows can show images that are display:none, so it never sees the white mark.
  const dark = logo.dark ? `<!--[if !mso]><!-->${imgHtml(logo.dark, LOGO_CLASSES.dark, true)}<!--<![endif]-->` : "";
  return (
    `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 24px"><tr>` +
    `<td style="vertical-align:middle;padding:0 9px 0 0">${imgHtml(logo, LOGO_CLASSES.ink, false)}${dark}</td>` +
    `<td style="vertical-align:middle;${NAME_STYLE}">LogBeam</td>` +
    `</tr></table>`
  );
}

/** Renders the one LogBeam email layout: a heading, paragraphs, optional numbers and lists, a button, small print. */
export function renderEmail(c: EmailContent): { html: string; text: string } {
  if (c.action && !isHttp(c.action.url)) throw new Error("Email links must be http(s) URLs");
  if (c.links?.some((l) => !isHttp(l.url))) throw new Error("Email links must be http(s) URLs");
  if (c.logo && [c.logo, c.logo.dark].some((i) => i && !isHttp(i.url))) throw new Error("Email images must be http(s) URLs");

  const p = (s: string) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.55;color:${INK}">${escapeHtml(s)}</p>`;
  const eyebrow = c.eyebrow ? `<p style="margin:0 0 6px;font-size:12px;font-weight:600;letter-spacing:0.01em;color:${MUTED}">${escapeHtml(c.eyebrow)}</p>` : "";
  const stats = c.stats?.length ? statsHtml(c.stats) : "";
  const lists = (c.lists ?? []).map(listHtml).join("");
  const button = c.action
    ? `<p style="margin:24px 0"><a href="${escapeHtml(c.action.url)}" style="display:inline-block;background:${INK};color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 20px;border-radius:10px">${escapeHtml(c.action.label)}</a></p>` +
      `<p style="margin:0 0 16px;font-size:13px;line-height:1.5;color:${MUTED}">Or paste this link into your browser:<br><span style="word-break:break-all">${escapeHtml(c.action.url)}</span></p>`
    : "";
  const foot = c.footnote ? `<p style="margin:16px 0 0;font-size:13px;line-height:1.5;color:${MUTED}">${escapeHtml(c.footnote)}</p>` : "";
  const links = c.links?.length
    ? `<p style="margin:16px 0 0;text-align:center;font-size:12px;line-height:1.6;color:${MUTED}">` +
      c.links.map((l) => `<a href="${escapeHtml(l.url)}" style="color:${MUTED};text-decoration:underline">${escapeHtml(l.label)}</a>`).join(" &nbsp;·&nbsp; ") +
      `</p>`
    : "";
  const html =
    // The doctype and the body's "body" class are what Gmail's `u + .body` hook needs (DARK_MODE_CSS).
    `<!doctype html><html><head><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">` +
    (c.logo?.dark ? DARK_MODE_CSS.map((css) => `<style>${css}</style>`).join("") : "") +
    `</head>` +
    `<body class="body" style="margin:0;padding:0;background:#f5f5f7">` +
    // Colour and background here too, so Outlook's data-ogsc / data-ogsb land on an ancestor of the mark.
    `<div style="background:#f5f5f7;color:${INK}">` +
    `<div style="max-width:520px;margin:0 auto;padding:32px 20px;font-family:${FONT}">` +
    brandHtml(c.logo) +
    `<div style="background:#ffffff;border:1px solid ${LINE};border-radius:16px;padding:28px 24px">` +
    eyebrow +
    `<h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;color:${INK}">${escapeHtml(c.heading)}</h1>` +
    c.paragraphs.map(p).join("") +
    stats +
    lists +
    button +
    foot +
    `</div>` +
    links +
    `</div></div></body></html>`;

  const text = [
    ...(c.eyebrow ? [c.eyebrow] : []),
    c.heading,
    "",
    ...c.paragraphs.flatMap((s) => [s, ""]),
    ...(c.stats?.length ? [...c.stats.map(statText), ""] : []),
    ...(c.lists ?? []).flatMap((l) => [`${l.title} (${l.valueLabel.toLowerCase()})`, ...(l.rows.length ? l.rows.map((r) => `  ${r.label}  ${r.value}`) : [`  ${l.empty}`]), ""]),
    ...(c.action ? [`${c.action.label}: ${c.action.url}`, ""] : []),
    ...(c.footnote ? [c.footnote, ""] : []),
    ...(c.links ?? []).map((l) => `${l.label}: ${l.url}`),
    ...(c.links?.length ? [""] : []),
    "LogBeam",
  ].join("\n");

  return { html, text };
}
