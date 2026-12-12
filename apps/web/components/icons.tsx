import type { ReactElement, SVGProps } from "react";

/** Small 16px stroke icons for the dashboard. Decorative: always paired with text. */
function icon(paths: ReactElement) {
  return function Icon(props: SVGProps<SVGSVGElement>) {
    return (
      <svg viewBox="0 0 16 16" width={16} height={16} fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden {...props}>
        {paths}
      </svg>
    );
  };
}

export const GlobeIcon = icon(
  <>
    <circle cx="8" cy="8" r="6" />
    <path d="M2 8h12M8 2c2 1.8 3 3.8 3 6s-1 4.2-3 6c-2-1.8-3-3.8-3-6s1-4.2 3-6Z" />
  </>,
);
export const EnterIcon = icon(
  <>
    <path d="M9.5 2.5h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-3" />
    <path d="M2.5 8h7M7 5.2 9.8 8 7 10.8" />
  </>,
);
export const FlagIcon = icon(<path d="M3.5 14V2.5M3.5 3h8l-1.6 2.6L11.5 8h-8" />);
/** This period's line over last period's dashed one: "compare with the previous period". */
export const CompareIcon = icon(
  <>
    <path d="M2 11.5 5.5 7l3 2.5L14 4" />
    <path d="M2 13.5h1.5M5.5 13.5H7M9 13.5h1.5M12.5 13.5H14" />
  </>,
);
export const MonitorIcon = icon(
  <>
    <rect x="2" y="2.5" width="12" height="8.5" rx="1.5" />
    <path d="M5.5 13.5h5M8 11v2.5" />
  </>,
);
export const CalendarIcon = icon(
  <>
    <rect x="2.5" y="3.5" width="11" height="10" rx="1.5" />
    <path d="M2.5 6.5h11M5.5 2v3M10.5 2v3" />
  </>,
);
export const ClockIcon = icon(
  <>
    <circle cx="8" cy="8" r="6" />
    <path d="M8 4.8V8l2.2 1.4" />
  </>,
);
export const CursorIcon = icon(<path d="m4 4.05 8 3.4-3.3 1.2-1.2 3.3-3.5-7.9Z" />);
export const CodeIcon = icon(<path d="m5.5 4.5-3.2 3.5 3.2 3.5M10.5 4.5l3.2 3.5-3.2 3.5" />);
export const PersonIcon = icon(
  <>
    <circle cx="8" cy="5.5" r="2.7" />
    <path d="M2.8 14c.4-2.6 2.5-4.2 5.2-4.2s4.8 1.6 5.2 4.2" />
  </>,
);
export const PeopleIcon = icon(
  <>
    <circle cx="6" cy="5.5" r="2.4" />
    <path d="M1.8 13.5c.4-2.4 2-3.8 4.2-3.8s3.8 1.4 4.2 3.8" />
    <path d="M10.2 3.3a2.4 2.4 0 0 1 0 4.5M12 9.9c1.2.5 2 1.7 2.2 3.6" />
  </>,
);
/** A visitor who has been here before: an arrow that loops back. */
export const ReturnIcon = icon(
  <>
    <path d="M3.2 6.2h6.6a3.1 3.1 0 0 1 0 6.2H6.4" />
    <path d="M5.8 3.6 3.2 6.2l2.6 2.6" />
  </>,
);
/** A first-time visitor: a person with a small plus. */
export const NewPersonIcon = icon(
  <>
    <circle cx="6.4" cy="5.6" r="2.5" />
    <path d="M1.9 13.8c.4-2.5 2.2-3.9 4.5-3.9s4.1 1.4 4.5 3.9" />
    <path d="M12.6 3.4v4.2M10.5 5.5h4.2" />
  </>,
);
export const SunIcon = icon(
  <>
    <circle cx="8" cy="8" r="2.8" />
    <path d="M8 1.5v1.4M8 13.1v1.4M1.5 8h1.4M13.1 8h1.4M3.4 3.4l1 1M11.6 11.6l1 1M12.6 3.4l-1 1M4.4 11.6l-1 1" />
  </>,
);
export const MoonIcon = icon(<path d="M13.2 9.6A5.6 5.6 0 0 1 6.4 2.8a5.6 5.6 0 1 0 6.8 6.8Z" />);
export const ChevronDownIcon = icon(<path d="m4 6 4 4 4-4" />);
export const ChevronsIcon = icon(<path d="m5 6 3-3 3 3M5 10l3 3 3-3" />);
export const MenuIcon = icon(<path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11" />);
export const CloseIcon = icon(<path d="m4 4 8 8M12 4l-8 8" />);
export const PlusIcon = icon(<path d="M8 3.2v9.6M3.2 8h9.6" />);
export const CheckIcon = icon(<path d="m3.5 8.5 3 3 6-7" />);
export const ArrowUpIcon = icon(<path d="M8 12.5v-9M4 7l4-4 4 4" />);
export const ArrowDownIcon = icon(<path d="M8 3.5v9M4 9l4 4 4-4" />);
/** A chat bubble: an AI assistant (Claude, ChatGPT...), AI search and AI access. */
export const AssistantIcon = icon(
  <>
    <path d="M3.5 3h9a1.5 1.5 0 0 1 1.5 1.5v5.5a1.5 1.5 0 0 1-1.5 1.5H8l-3 2.5v-2.5H3.5A1.5 1.5 0 0 1 2 10V4.5A1.5 1.5 0 0 1 3.5 3Z" />
    <path d="M5.4 7.25h.01M8 7.25h.01M10.6 7.25h.01" strokeWidth={1.9} />
  </>,
);
/** A light bulb: something worth knowing, worked out from the numbers (insights, "why did it change"). */
export const BulbIcon = icon(
  <>
    <path d="M6 11.2c0-1.4-2.5-2.5-2.5-5A4.5 4.5 0 0 1 8 1.8a4.5 4.5 0 0 1 4.5 4.4c0 2.5-2.5 3.6-2.5 5" />
    <path d="M6 11.2h4M6.4 13.5h3.2" />
  </>,
);
/** A wrench: "What to improve". Lucide's wrench (ISC), drawn on its 24px grid and scaled to 16 with the same 1.4 line. */
export const WrenchIcon = icon(
  <g transform="scale(0.6667)" strokeWidth={2.1}>
    <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
  </g>,
);
export const BagIcon = icon(
  <>
    <path d="M3 5.5h10l-.8 8H3.8Z" />
    <path d="M5.8 7.5V4.6a2.2 2.2 0 0 1 4.4 0v2.9" />
  </>,
);
export const CardIcon = icon(
  <>
    <rect x="1.8" y="3.2" width="12.4" height="9.6" rx="1.8" />
    <path d="M1.8 6.6h12.4M4.5 10h2.2" />
  </>,
);
export const LogoutIcon = icon(
  <>
    <path d="M6.5 2.5h-3a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h3" />
    <path d="M13.5 8h-7M11 5.2 13.8 8 11 10.8" />
  </>,
);
export const RefreshIcon = icon(<path d="M13.2 6.2A5.4 5.4 0 0 0 3.4 4.6L2.2 6M2.2 2.8V6h3.2M2.8 9.8a5.4 5.4 0 0 0 9.8 1.6l1.2-1.4M13.8 13.2V10h-3.2" />);
export const InboxIcon = icon(
  <>
    <path d="M2.2 9.2 4 3.8a1 1 0 0 1 .95-.7h6.1a1 1 0 0 1 .95.7l1.8 5.4" />
    <path d="M2.2 9.2v2.6a1.2 1.2 0 0 0 1.2 1.2h9.2a1.2 1.2 0 0 0 1.2-1.2V9.2H10a2 2 0 0 1-4 0H2.2Z" />
  </>,
);
export const FilterIcon = icon(<path d="M2.5 3.5h11L9.2 8.6v4l-2.4-1.2V8.6L2.5 3.5Z" />);
export const KeyIcon = icon(
  <>
    <circle cx="5.2" cy="10.8" r="2.7" />
    <path d="m7.2 8.8 6.3-6.3M11 4.9l1.6 1.6M9.2 6.7l1.4 1.4" />
  </>,
);
export const MailIcon = icon(
  <>
    <rect x="2" y="3.5" width="12" height="9" rx="2" />
    <path d="m2.6 4.6 5.4 4 5.4-4" />
  </>,
);
export const SettingsIcon = icon(
  <>
    <circle cx="8" cy="8" r="2.2" />
    <path d="M8 1.8v1.7M8 12.5v1.7M1.8 8h1.7M12.5 8h1.7M3.6 3.6l1.2 1.2M11.2 11.2l1.2 1.2M12.4 3.6l-1.2 1.2M4.8 11.2l-1.2 1.2" />
  </>,
);
export const PhoneIcon = icon(
  <>
    <rect x="4.5" y="1.5" width="7" height="13" rx="1.8" />
    <path d="M7 12.5h2" />
  </>,
);
export const TabletIcon = icon(
  <>
    <rect x="2.5" y="1.5" width="11" height="13" rx="1.8" />
    <path d="M7 12.5h2" />
  </>,
);

/* Navigation, features and section icons, in the same 16px line style. */
export const ChartIcon = icon(<path d="M2.5 13.5h11M4.5 11V8M8 11V4.5M11.5 11V6.5" />);
export const PulseIcon = icon(<path d="M1.5 8.5h2.8l1.6-4.5 3 8.5 1.8-5.5 1 1.5h2.8" />);
export const CoinIcon = icon(
  <>
    <circle cx="8" cy="8" r="6" />
    <path d="M9.9 6c-.35-.6-1-.95-1.9-.95-1.05 0-1.85.55-1.85 1.35 0 1.85 3.85 1 3.85 2.9 0 .85-.85 1.45-2 1.45-.95 0-1.7-.4-2.05-1.05M8 3.9v1.15M8 10.95v1.15" />
  </>,
);
export const TargetIcon = icon(
  <>
    <circle cx="8" cy="8" r="6" />
    <circle cx="8" cy="8" r="3.4" />
    <circle cx="8" cy="8" r="0.6" fill="currentColor" />
  </>,
);
export const FunnelIcon = icon(<path d="M2 3.5h12M4 7h8M6 10.5h4M7.3 13.5h1.4" />);
export const BotIcon = icon(
  <>
    <rect x="2.8" y="5" width="10.4" height="8" rx="2.2" />
    <path d="M8 2.2V5M6 8.6v.8M10 8.6v.8M1.2 8.5v2M14.8 8.5v2" />
  </>,
);
export const ShieldIcon = icon(
  <>
    <path d="M8 1.8 13 3.7v3.9c0 3.1-2.1 5.4-5 6.6-2.9-1.2-5-3.5-5-6.6V3.7Z" />
    <path d="m5.9 8 1.5 1.5 2.8-3" />
  </>,
);
export const BoltIcon = icon(<path d="M8.9 1.6 3.6 9h4l-.7 5.4L12.4 7h-4Z" />);
export const LinkIcon = icon(<path d="M6.8 9.2a2.6 2.6 0 0 0 3.7 0l2.2-2.2a2.6 2.6 0 0 0-3.7-3.7l-.8.8M9.2 6.8a2.6 2.6 0 0 0-3.7 0L3.3 9A2.6 2.6 0 0 0 7 12.7l.8-.8" />);
/** A chain pulled apart: a link that leads nowhere (pages not found). */
export const BrokenLinkIcon = icon(<path d="M6.3 9.7 5 11a2.3 2.3 0 0 1-3.2-3.2l1.3-1.3M9.7 6.3 11 5a2.3 2.3 0 0 1 3.2 3.2l-1.3 1.3M5.5 2.5l.5 1.6M2.5 5.5l1.6.5M10.5 13.5l-.5-1.6M13.5 10.5l-1.6-.5" />);
/** A triangle with an exclamation mark: something on the site needs fixing. */
export const AlertIcon = icon(
  <>
    <path d="M7.1 2.6a1 1 0 0 1 1.8 0l5.2 9.4a1 1 0 0 1-.9 1.5H2.8a1 1 0 0 1-.9-1.5l5.2-9.4Z" />
    <path d="M8 6.3v3M8 11.3v.1" />
  </>,
);
/** A form: two fields and a button. */
export const FormIcon = icon(
  <>
    <rect x="2.5" y="2.5" width="11" height="3" rx="1" />
    <rect x="2.5" y="7" width="11" height="3" rx="1" />
    <path d="M9.5 13h4" />
  </>,
);
/** A pointer with burst lines: clicked again and again. */
export const RageClickIcon = icon(
  <>
    <path d="m6 6.05 7 3-2.9 1.05-1.05 2.9L6 6.05Z" />
    <path d="M3.8 3.8 2.6 2.6M6 3V1.6M3 6H1.6" />
  </>,
);
export const ShareIcon = icon(<path d="M8 10V2.5M5 5.3l3-3 3 3M3.5 8.5v4a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1v-4" />);
export const NoteIcon = icon(
  <>
    <rect x="3" y="2" width="10" height="12" rx="1.6" />
    <path d="M5.5 5.5h5M5.5 8h5M5.5 10.5h2.8" />
  </>,
);
export const RouteIcon = icon(
  <>
    <circle cx="4" cy="4" r="1.6" />
    <circle cx="12" cy="12" r="1.6" />
    <path d="M5.6 4H10a2 2 0 0 1 0 4H6a2 2 0 0 0 0 4h4.4" />
  </>,
);
export const LayersIcon = icon(<path d="M8 2 14 5 8 8 2 5Z M2 8l6 3 6-3M2 11l6 3 6-3" />);
export const SearchIcon = icon(
  <>
    <circle cx="7" cy="7" r="4.4" />
    <path d="m10.3 10.3 3.2 3.2" />
  </>,
);
export const BellIcon = icon(<path d="M4 11V7.3a4 4 0 0 1 8 0V11l1.2 1.4H2.8Z M6.6 14.2h2.8" />);
export const FileIcon = icon(<path d="M4 1.8h5.2L12.5 5v9.2H4Z M9 1.8V5h3.5" />);
export const DownloadIcon = icon(<path d="M8 2.5V10M4.8 7 8 10.2 11.2 7M3 13.5h10" />);
export const UploadIcon = icon(<path d="M8 13.5V6M4.8 9 8 5.8 11.2 9M3 2.5h10" />);
export const HelpIcon = icon(
  <>
    <circle cx="8" cy="8" r="6" />
    <path d="M6.3 6.3a1.8 1.8 0 0 1 3.5.5c0 1.25-1.8 1.4-1.8 2.6M8 11.2v.3" />
  </>,
);
export const ExternalIcon = icon(<path d="M9.5 2.5h4v4M13.5 2.5 7.5 8.5M12 9.5v3a1 1 0 0 1-1 1H3.5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3" />);
export const EyeIcon = icon(
  <>
    <path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8s-2.4 4.5-6.5 4.5S1.5 8 1.5 8Z" />
    <circle cx="8" cy="8" r="2" />
  </>,
);
export const BounceIcon = icon(<path d="M1.8 13c1.6-5.5 3.6-8.5 6.2-8.5s4.6 3 6.2 8.5M11.5 3.2l2.7.3-.3 2.7" />);
export const LockIcon = icon(
  <>
    <rect x="3" y="7" width="10" height="7" rx="1.6" />
    <path d="M5.5 7V5.2a2.5 2.5 0 0 1 5 0V7" />
  </>,
);
export const BranchIcon = icon(
  <>
    <circle cx="4.5" cy="3.5" r="1.6" />
    <circle cx="4.5" cy="12.5" r="1.6" />
    <circle cx="11.5" cy="4.5" r="1.6" />
    <path d="M4.5 5.1v5.8M11.5 6.1c0 2.6-3.2 2.4-5.6 4.2" />
  </>,
);
export const ArrowRightIcon = icon(<path d="M2.5 8h11M9.5 4l4 4-4 4" />);
export const ArrowLeftIcon = icon(<path d="M13.5 8h-11M6.5 4l-4 4 4 4" />);
export const TerminalIcon = icon(
  <>
    <rect x="1.8" y="2.8" width="12.4" height="10.4" rx="1.8" />
    <path d="m4.5 6.2 2 1.8-2 1.8M8.5 10h3" />
  </>,
);
export const SidebarIcon = icon(
  <>
    <rect x="2" y="2.5" width="12" height="11" rx="1.8" />
    <path d="M6 2.5v11" />
  </>,
);
export const TagIcon = icon(
  <>
    <path d="M2.5 2.5h5.2l5.8 5.8-5.2 5.2-5.8-5.8Z" />
    <circle cx="5.3" cy="5.3" r="0.9" />
  </>,
);
export const TrashIcon = icon(
  <>
    <path d="M2.5 4.5h11M6.5 4.5V3a1 1 0 0 1 1-1h1a1 1 0 0 1 1 1v1.5" />
    <path d="M4 4.5l.6 8.1a1.5 1.5 0 0 0 1.5 1.4h3.8a1.5 1.5 0 0 0 1.5-1.4l.6-8.1M6.8 7v4M9.2 7v4" />
  </>,
);
export const ServerIcon = icon(
  <>
    <rect x="2.2" y="2.5" width="11.6" height="4.6" rx="1.3" />
    <rect x="2.2" y="8.9" width="11.6" height="4.6" rx="1.3" />
    <path d="M4.8 4.8h.01M4.8 11.2h.01" />
  </>,
);
export const PinIcon = icon(
  <>
    <path d="M8 14s4.5-4.1 4.5-7.6a4.5 4.5 0 0 0-9 0C3.5 9.9 8 14 8 14Z" />
    <circle cx="8" cy="6.4" r="1.6" />
  </>,
);
export const MapIcon = icon(<path d="M6 2.8 2.5 4.2v9l3.5-1.4 4 1.4 3.5-1.4v-9L10 4.2 6 2.8ZM6 2.8v9M10 4.2v9" />);
export const GridIcon = icon(
  <>
    <rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1" />
    <rect x="9" y="2.5" width="4.5" height="4.5" rx="1" />
    <rect x="2.5" y="9" width="4.5" height="4.5" rx="1" />
    <rect x="9" y="9" width="4.5" height="4.5" rx="1" />
  </>,
);
export const ListIcon = icon(<path d="M5.5 4h8M5.5 8h8M5.5 12h8M2.5 4h.01M2.5 8h.01M2.5 12h.01" />);
export const BanIcon = icon(
  <>
    <circle cx="8" cy="8" r="5.5" />
    <path d="m4.1 4.1 7.8 7.8" />
  </>,
);
export const MoreIcon = icon(
  <>
    <circle cx="3.5" cy="8" r=".6" fill="currentColor" />
    <circle cx="8" cy="8" r=".6" fill="currentColor" />
    <circle cx="12.5" cy="8" r=".6" fill="currentColor" />
  </>,
);
export const CopyIcon = icon(
  <>
    <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
    <path d="M10.5 5.5V4a1.5 1.5 0 0 0-1.5-1.5H4A1.5 1.5 0 0 0 2.5 4v5A1.5 1.5 0 0 0 4 10.5h1.5" />
  </>,
);
export const RocketIcon = icon(
  <>
    <path d="M9.6 2.6c1.7-.9 3.3-.9 3.9-.5.4.6.4 2.2-.5 3.9L9.4 9.6 6.4 6.6l3.2-4Z" />
    <path d="M6.4 6.6 4 6.3 2.5 7.8l2.6 1M9.4 9.6l.3 2.4-1.5 1.5-1-2.6" />
    <path d="M5.1 10.9c-.9.2-1.9 1.2-2 2.6 1.4-.1 2.4-1.1 2.6-2" />
    <circle cx="10.6" cy="5.4" r="1" />
  </>,
);
export const TimerIcon = icon(
  <>
    <circle cx="8" cy="9" r="5" />
    <path d="M8 6.5V9l1.6 1.2M6.5 2h3M8 2v2" />
  </>,
);
export const MegaphoneIcon = icon(
  <>
    <path d="M2.5 6.2v3.6h2.3l5.7 3V3.2l-5.7 3Z" />
    <path d="M4.8 9.8l.9 3.4h1.6l-.7-2.7M12.5 6.3c.6.4.9 1 .9 1.7s-.3 1.3-.9 1.7" />
  </>,
);
export const PlayIcon = icon(
  <>
    <rect x="1.8" y="3.2" width="12.4" height="9.6" rx="2.2" />
    <path d="M6.7 5.9v4.2L10.2 8Z" />
  </>,
);
