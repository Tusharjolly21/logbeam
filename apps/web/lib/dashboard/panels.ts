import type { Dimension } from "../stats/dimensions";

export interface PanelTab {
  dimension: Dimension;
  label: string;
  /** Column header for the value. */
  keyLabel: string;
  /** Shown for the "" value. */
  emptyLabel: string;
}

export interface Panel {
  /** Also the URL search param that holds the selected tab, e.g. ?sources=utm_source. */
  id: "pages" | "sources" | "devices" | "countries";
  title: string;
  tabs: readonly [PanelTab, ...PanelTab[]];
}

/** The breakdown cards on the overview page, in display order. */
export const PANELS: readonly Panel[] = [
  {
    id: "pages",
    title: "Pages",
    tabs: [
      { dimension: "page", label: "Top pages", keyLabel: "Page", emptyLabel: "(unknown)" },
      { dimension: "entry_page", label: "Entry", keyLabel: "Entry page", emptyLabel: "(unknown)" },
      { dimension: "exit_page", label: "Exit", keyLabel: "Exit page", emptyLabel: "(unknown)" },
      { dimension: "hostname", label: "Hostnames", keyLabel: "Hostname", emptyLabel: "(unknown)" },
    ],
  },
  {
    id: "sources",
    title: "Sources",
    tabs: [
      { dimension: "source", label: "Referrers", keyLabel: "Source", emptyLabel: "Direct / none" },
      { dimension: "channel", label: "Channels", keyLabel: "Channel", emptyLabel: "Direct" },
      { dimension: "ai_source", label: "AI referrals", keyLabel: "AI assistant", emptyLabel: "(none)" },
      { dimension: "utm_source", label: "UTM source", keyLabel: "Source", emptyLabel: "(no UTM source)" },
      { dimension: "utm_medium", label: "Medium", keyLabel: "Medium", emptyLabel: "(no UTM medium)" },
      { dimension: "utm_campaign", label: "Campaign", keyLabel: "Campaign", emptyLabel: "(no UTM campaign)" },
    ],
  },
  {
    id: "devices",
    title: "Devices",
    tabs: [
      { dimension: "device", label: "Device", keyLabel: "Device", emptyLabel: "(unknown)" },
      { dimension: "browser", label: "Browser", keyLabel: "Browser", emptyLabel: "(unknown)" },
      { dimension: "os", label: "OS", keyLabel: "OS", emptyLabel: "(unknown)" },
    ],
  },
  { id: "countries", title: "Countries", tabs: [{ dimension: "country", label: "Countries", keyLabel: "Country", emptyLabel: "(unknown)" }] },
];

export type PanelSelection = { panel: Panel; tab: PanelTab }[];

/** The selected tab of each panel, from search params. Unknown values fall back to the first tab. */
export function selectTabs(params: Record<string, string | undefined>, panels: readonly Panel[] = PANELS): PanelSelection {
  return panels.map((panel) => ({ panel, tab: panel.tabs.find((t) => t.dimension === params[panel.id]) ?? panel.tabs[0] }));
}
