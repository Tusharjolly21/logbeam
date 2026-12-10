/** Where a share image can be posted straight from the share sheet. */
export type Network = "x" | "linkedin";

/**
 * The words that go with the picture: its headline, the period, and where it was made. Kept short, so X's limit is
 * never near and the picture does the talking.
 */
export function postText(headline: string, range: string): string {
  // "Last 30 days" reads as "last 30 days" mid-sentence; a date ("Dec 1 – Dec 5") keeps its capital.
  const period = /^(Last|Today|Yesterday|Right now)\b/.test(range) ? range.charAt(0).toLowerCase() + range.slice(1) : range;
  // "12 people on the site right now", "800 visitors in the last 30 days" and "$1,315 earned in 30 days" already say when.
  const h = headline.toLowerCase();
  const said = h.includes(period.toLowerCase()) || (/^last /i.test(period) && h.includes(`in ${period.slice(5).toLowerCase()}`));
  return `${said ? headline : `${headline}, ${period}`}.\n\nTracked with LogBeam · logbeam.io`;
}

/**
 * The network's own "new post" page with the text filled in. Neither network takes a picture through a link, so the
 * sheet copies the image first and the person pastes it into the post.
 */
export function composeUrl(network: Network, text: string): string {
  const t = encodeURIComponent(text);
  return network === "x" ? `https://x.com/intent/post?text=${t}` : `https://www.linkedin.com/feed/?shareActive=true&text=${t}`;
}
