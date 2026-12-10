import type { Channel } from "@/lib/stats/channels";
import { AssistantIcon, FlagIcon, GlobeIcon, LinkIcon, MailIcon, MegaphoneIcon, PeopleIcon, PlayIcon, SearchIcon, TagIcon } from "./icons";

const SIZE = 18;

/** One calm outline per channel. Paid channels share the megaphone; the row label says which one. */
export const CHANNEL_ICONS = {
  paid_search: MegaphoneIcon,
  paid_social: MegaphoneIcon,
  paid_other: MegaphoneIcon,
  email: MailIcon,
  affiliates: TagIcon,
  ai: AssistantIcon,
  organic_search: SearchIcon,
  organic_video: PlayIcon,
  organic_social: PeopleIcon,
  referral: LinkIcon,
  other_campaign: FlagIcon,
  direct: GlobeIcon,
} as const satisfies Record<Channel, typeof GlobeIcon>;

/** The channel's outline in the muted text colour, the same size as brand and device glyphs. */
export function ChannelGlyph({ id }: { id: Channel }) {
  const Icon = CHANNEL_ICONS[id];
  return <Icon width={SIZE} height={SIZE} data-channel={id} className="shrink-0 text-muted" />;
}
