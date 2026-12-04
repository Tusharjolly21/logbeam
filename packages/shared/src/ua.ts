export interface DeviceInfo {
  device: "desktop" | "mobile" | "tablet" | "";
  browser: string;
  os: string;
}

// Order matters: Edge and Opera include "Chrome", Chrome includes "Safari".
const BROWSERS: [RegExp, string][] = [
  [/Edg(e|A|iOS)?\//, "Edge"],
  [/OPR\/|Opera/, "Opera"],
  [/SamsungBrowser\//, "Samsung Internet"],
  [/Firefox\/|FxiOS\//, "Firefox"],
  [/Chrome\/|CriOS\//, "Chrome"],
  [/Safari\//, "Safari"],
];

const OSES: [RegExp, string][] = [
  [/iPhone|iPad|iPod/, "iOS"],
  [/Android/, "Android"],
  [/CrOS/, "ChromeOS"],
  [/Windows/, "Windows"],
  [/Mac OS X|Macintosh/, "macOS"],
  [/Linux/, "Linux"],
];

/** Coarse device, browser and OS from a user agent. The user agent itself is never stored. */
export function parseUserAgent(ua: string): DeviceInfo {
  if (!ua) return { device: "", browser: "", os: "" };
  const browser = BROWSERS.find(([re]) => re.test(ua))?.[1] ?? "Other";
  const os = OSES.find(([re]) => re.test(ua))?.[1] ?? "Other";
  const device = /iPad|Tablet/.test(ua) || (/Android/.test(ua) && !/Mobile/.test(ua))
    ? "tablet"
    : /Mobi|iPhone|iPod/.test(ua)
      ? "mobile"
      : "desktop";
  return { device, browser, os };
}
