import type { SVGProps } from "react";
import type { IconName } from "@/lib/marketing/content";
import {
  ArrowRightIcon, BellIcon, BotIcon, BranchIcon, CalendarIcon, CardIcon, ChartIcon, CheckIcon, ClockIcon, CodeIcon, CoinIcon, EnterIcon, ExternalIcon,
  EyeIcon, FilterIcon, FunnelIcon, GlobeIcon, HelpIcon, LayersIcon, LinkIcon, NoteIcon, PeopleIcon, PersonIcon, PulseIcon, RouteIcon, ServerIcon,
  SettingsIcon, ShareIcon, ShieldIcon, SparkleIcon, TagIcon, TargetIcon,
} from "../icons";

const ICONS = {
  globe: GlobeIcon, code: CodeIcon, pulse: PulseIcon, tag: TagIcon, link: LinkIcon, route: RouteIcon, filter: FilterIcon, note: NoteIcon,
  share: ShareIcon, layers: LayersIcon, server: ServerIcon, bell: BellIcon, calendar: CalendarIcon, check: CheckIcon, shield: ShieldIcon,
  coin: CoinIcon, sparkle: SparkleIcon, people: PeopleIcon, clock: ClockIcon, help: HelpIcon, chart: ChartIcon, eye: EyeIcon, person: PersonIcon,
  target: TargetIcon, funnel: FunnelIcon, bot: BotIcon, settings: SettingsIcon, branch: BranchIcon, enter: EnterIcon, arrow: ArrowRightIcon,
  card: CardIcon, external: ExternalIcon,
} satisfies Record<IconName, (p: SVGProps<SVGSVGElement>) => React.ReactElement>;

/** A landing-page icon by name, so copy in lib/marketing/content.ts can say which icon goes with it. */
export function Icon({ name, ...props }: { name: IconName } & SVGProps<SVGSVGElement>) {
  const Svg = ICONS[name];
  return <Svg {...props} />;
}
