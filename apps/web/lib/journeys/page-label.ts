/**
 * How a page reads in Journeys: the home page by name, every other page by its path without a
 * trailing slash, so "/" never shows as a lone character people have to decode.
 */
export function pageLabel(path: string): string {
  if (path === "/" || path === "") return "Home page";
  return path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
}
