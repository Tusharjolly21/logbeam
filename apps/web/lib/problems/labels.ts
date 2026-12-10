/**
 * Plain names for what the problems add-on recorded, for people who don't read HTML: `button "Pay"` reads as
 * "Pay" (a button), `img#hero` as "hero" (an image), `#signup` as "signup". The raw text stays available for a tooltip.
 */

const KINDS: Record<string, string> = {
  a: "Link",
  button: "Button",
  img: "Image",
  svg: "Icon",
  input: "Field",
  select: "Menu",
  textarea: "Text box",
  label: "Label",
  summary: "Toggle",
  video: "Video",
  li: "List item",
  td: "Table cell",
  h1: "Heading",
  h2: "Heading",
  h3: "Heading",
  p: "Text",
};

/** What was clicked: its name and the kind of element ("Button", "Image"; "Area" for a plain box). */
export function targetLabel(target: string): { name: string; kind: string } {
  const m = target.match(/^([a-z][a-z0-9-]*)(?: "(.*)"|#(.+)|\.(.+))?$/i);
  if (!m) return { name: target, kind: "Area" };
  const [, tag, text, id, cls] = m;
  const kind = KINDS[tag!.toLowerCase()] ?? "Area";
  const name = text ?? (id ?? cls)?.replace(/[-_]+/g, " ") ?? kind;
  return { name, kind };
}

/** A form's name without the "#" of an id: "signup", "contact", "form 2". */
export function formLabel(form: string): string {
  return form.startsWith("#") ? form.slice(1).replace(/[-_]+/g, " ") : form;
}
