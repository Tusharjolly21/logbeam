import type { SVGProps } from "react";
import type { IconName } from "@/lib/marketing/content";
import {
  ArrowRightIcon, AssistantIcon, BulbIcon, BanIcon, BellIcon, BotIcon, BranchIcon, CalendarIcon, CardIcon, ChartIcon, CheckIcon, ClockIcon, CodeIcon, CoinIcon, EnterIcon,
  ExternalIcon, EyeIcon, FileIcon, FilterIcon, FunnelIcon, GlobeIcon, HelpIcon, InboxIcon, KeyIcon, LayersIcon, LinkIcon, LockIcon, MailIcon, NoteIcon,
  PeopleIcon, PersonIcon, PulseIcon, RouteIcon, ServerIcon, SettingsIcon, ShareIcon, ShieldIcon, TagIcon, TargetIcon, TrashIcon,
} from "../icons";

const ICONS = {
  globe: GlobeIcon, code: CodeIcon, pulse: PulseIcon, tag: TagIcon, link: LinkIcon, route: RouteIcon, filter: FilterIcon, note: NoteIcon,
  share: ShareIcon, layers: LayersIcon, server: ServerIcon, bell: BellIcon, calendar: CalendarIcon, check: CheckIcon, shield: ShieldIcon,
  coin: CoinIcon, assistant: AssistantIcon, bulb: BulbIcon, people: PeopleIcon, clock: ClockIcon, help: HelpIcon, chart: ChartIcon, eye: EyeIcon, person: PersonIcon,
  target: TargetIcon, funnel: FunnelIcon, bot: BotIcon, settings: SettingsIcon, branch: BranchIcon, enter: EnterIcon, arrow: ArrowRightIcon,
  card: CardIcon, external: ExternalIcon, mail: MailIcon, lock: LockIcon, key: KeyIcon, file: FileIcon, trash: TrashIcon, ban: BanIcon,
  inbox: InboxIcon,
} satisfies Record<IconName, (p: SVGProps<SVGSVGElement>) => React.ReactElement>;

/** A landing-page icon by name, so copy in lib/marketing/content.ts can say which icon goes with it. */
export function Icon({ name, ...props }: { name: IconName } & SVGProps<SVGSVGElement>) {
  const Svg = ICONS[name];
  return <Svg {...props} />;
}
