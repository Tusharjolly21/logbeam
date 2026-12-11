import { visitorLabel } from "../journeys/label";
import type { KnownPerson } from "../journeys/who";
import type { Payer } from "./props";

/** How a buyer is shown on Revenue and on their visitor page. */
export interface Buyer {
  /** The name to show: never made up when the provider or the site said who it is. */
  name: string;
  /** A second line: the payer's email, and the account signed in on that device when it is someone else's name. */
  detail: string | null;
  /** Seeds the face: the signed-in person's id (so they look as on People), else the payer, else the visitor name. */
  avatarSeed: string;
  person: KnownPerson | null;
}

/**
 * Who bought: the name typed at checkout (Dodo, Stripe, Polar) first, since that is the person who paid,
 * then the account signed in on that device, then the payer's email. Only a guest the provider said
 * nothing about keeps the friendly visitor name ("Honey Moose").
 */
export function buyerWho(visitorId: string, payer: Payer | null | undefined, person?: KnownPerson | null): Buyer {
  const p = person ?? null;
  const name = payer?.name || p?.name || payer?.email || visitorLabel(visitorId);
  const detail = [
    payer?.email && payer.email !== name ? payer.email : "",
    p && p.name !== name ? `Signed in as ${p.name}` : "",
  ].filter(Boolean);
  return { name, detail: detail.length > 0 ? detail.join(" · ") : null, avatarSeed: p?.id ?? (payer?.email || payer?.name || name), person: p };
}
