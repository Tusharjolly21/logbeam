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
