/**
 * A friendly, stable name for a visitor id, like "Teal Fox": easy to remember while reading a feed
 * or a list, and built only from the hashed id, so it says nothing about who the person is. It is
 * for display only: two ids can share a name, so links always carry the real id.
 */
const COLOURS = [
  "Amber", "Apricot", "Azure", "Birch", "Blush", "Cedar", "Cobalt", "Copper",
  "Coral", "Denim", "Ember", "Fern", "Frost", "Ginger", "Hazel", "Honey",
  "Indigo", "Ivory", "Jade", "Juniper", "Lilac", "Maple", "Mint", "Moss",
  "Ochre", "Olive", "Pebble", "Plum", "Saffron", "Sage", "Slate", "Teal",
] as const;

const ANIMALS = [
  "Badger", "Bear", "Beaver", "Bison", "Crane", "Deer", "Dolphin", "Eagle",
  "Falcon", "Finch", "Fox", "Gecko", "Hare", "Hawk", "Heron", "Ibis",
  "Koala", "Lark", "Lemur", "Lion", "Llama", "Lynx", "Marten", "Mole",
  "Moose", "Newt", "Otter", "Owl", "Panda", "Pelican", "Penguin", "Puffin",
  "Quail", "Rabbit", "Raven", "Robin", "Seal", "Sparrow", "Squirrel", "Stork",
  "Swan", "Tiger", "Toucan", "Turtle", "Walrus", "Whale", "Wolf", "Wren",
] as const;

/** Number of different names visitorLabel can give (32 colours times 48 animals). */
export const VISITOR_NAME_COUNT = COLOURS.length * ANIMALS.length;

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h;
}

export function visitorLabel(visitorId: string): string {
  const h = hash(visitorId);
  return `${COLOURS[h % COLOURS.length]} ${ANIMALS[Math.floor(h / COLOURS.length) % ANIMALS.length]}`;
}
