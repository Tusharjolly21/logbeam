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
export const CursorIcon = icon(<path d="m3.5 2.5 8 3.4-3.3 1.2-1.2 3.3-3.5-7.9Z" />);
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
export const SunIcon = icon(
  <>
    <circle cx="8" cy="8" r="2.8" />
    <path d="M8 1.5v1.4M8 13.1v1.4M1.5 8h1.4M13.1 8h1.4M3.4 3.4l1 1M11.6 11.6l1 1M12.6 3.4l-1 1M4.4 11.6l-1 1" />
  </>,
);
export const MoonIcon = icon(<path d="M13.2 9.6A5.6 5.6 0 0 1 6.4 2.8a5.6 5.6 0 1 0 6.8 6.8Z" />);
export const ChevronDownIcon = icon(<path d="m4 6 4 4 4-4" />);
export const PlusIcon = icon(<path d="M8 3.2v9.6M3.2 8h9.6" />);
export const CheckIcon = icon(<path d="m3.5 8.5 3 3 6-7" />);
export const ArrowUpIcon = icon(<path d="M8 12.5v-9M4 7l4-4 4 4" />);
export const ArrowDownIcon = icon(<path d="M8 3.5v9M4 9l4 4 4-4" />);
export const SparkleIcon = icon(<path d="M8 2.2c.5 3 1.8 4.3 4.8 4.8-3 .5-4.3 1.8-4.8 4.8-.5-3-1.8-4.3-4.8-4.8 3-.5 4.3-1.8 4.8-4.8ZM12.5 11.5v3M11 13h3" />);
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
