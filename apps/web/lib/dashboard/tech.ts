import type { Dimension } from "../stats/dimensions";
import { dimensionLabel } from "./labels";

export type TechDimension = Extract<Dimension, "browser" | "os" | "device">;

export interface TechPart {
  dimension: TechDimension;
  value: string;
  label: string;
}

/** What a visitor used, as the parts that have a value, in reading order: browser, then OS, then device. */
export function techParts(tech: { browser: string; os: string; device: string }): TechPart[] {
  const parts: [TechDimension, string][] = [
    ["browser", tech.browser],
    ["os", tech.os],
    ["device", tech.device],
  ];
  return parts.flatMap(([dimension, value]) => {
    const label = dimensionLabel(dimension, value);
    return label ? [{ dimension, value, label }] : [];
  });
}
