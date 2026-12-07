export interface EmailContent {
  heading: string;
  /** Plain text; escaped for HTML. */
  paragraphs: string[];
  /** One primary button. Shown as a button in HTML and as a bare URL in text. */
  action?: { label: string; url: string };
  /** Small print under the button, e.g. when a link expires. */
  footnote?: string;
}

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ESCAPES[c]!);

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Helvetica,Arial,sans-serif";

/** Renders the one LogBeam email layout: a heading, paragraphs, an optional button, small print. */
export function renderEmail(c: EmailContent): { html: string; text: string } {
  if (c.action && !/^https?:\/\//i.test(c.action.url)) throw new Error("Email links must be http(s) URLs");

  const p = (s: string) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.55;color:#1d1d1f">${escapeHtml(s)}</p>`;
  const button = c.action
    ? `<p style="margin:24px 0"><a href="${escapeHtml(c.action.url)}" style="display:inline-block;background:#1d1d1f;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 20px;border-radius:10px">${escapeHtml(c.action.label)}</a></p>` +
      `<p style="margin:0 0 16px;font-size:13px;line-height:1.5;color:#6e6e73">Or paste this link into your browser:<br><span style="word-break:break-all">${escapeHtml(c.action.url)}</span></p>`
    : "";
  const foot = c.footnote ? `<p style="margin:16px 0 0;font-size:13px;line-height:1.5;color:#6e6e73">${escapeHtml(c.footnote)}</p>` : "";
  const html =
    `<!doctype html><html><body style="margin:0;padding:0;background:#f5f5f7">` +
    `<div style="max-width:520px;margin:0 auto;padding:32px 20px;font-family:${FONT}">` +
    `<p style="margin:0 0 24px;font-size:15px;font-weight:600;color:#1d1d1f">LogBeam</p>` +
    `<div style="background:#ffffff;border-radius:16px;padding:28px 24px">` +
    `<h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;color:#1d1d1f">${escapeHtml(c.heading)}</h1>` +
    c.paragraphs.map(p).join("") +
    button +
    foot +
    `</div></div></body></html>`;

  const text = [
    c.heading,
    "",
    ...c.paragraphs.flatMap((s) => [s, ""]),
    ...(c.action ? [`${c.action.label}: ${c.action.url}`, ""] : []),
    ...(c.footnote ? [c.footnote, ""] : []),
    "LogBeam",
  ].join("\n");

  return { html, text };
}
