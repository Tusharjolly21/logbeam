import { visitorLabel } from "./label";

/** A signed-in person behind a visitor, as the People page names them. */
export interface KnownPerson {
  id: string;
  name: string;
}

/**
 * How to show a visitor: their real name when the site has signed them in, otherwise their
 * friendly visitor name. The face follows the same choice, so a person looks the same on People.
 */
export function visitorWho(visitorId: string, person?: KnownPerson | null): { name: string; avatarSeed: string; person: KnownPerson | null } {
  if (person) return { name: person.name, avatarSeed: person.id, person };
  const label = visitorLabel(visitorId);
  return { name: label, avatarSeed: label, person: null };
}
