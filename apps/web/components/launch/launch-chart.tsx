"use client";

import type { Point } from "@/lib/stats/types";
import { bucketLabel, bucketTitle } from "@/lib/format";
import { LineChart } from "../line-chart";

/** Visitors per hour through the launch, in the site's time zone. */
export function LaunchChart({ series, timeZone, height = 260 }: { series: Point[]; timeZone: string; height?: number }) {
  return (
    <LineChart
      series={series}
      metric="visitors"
      height={height}
      description=", per hour of the launch"
      label={(i) => bucketLabel(series[i]!.t, "hour", timeZone)}
      title={(i) => bucketTitle(series[i]!.t, "hour", timeZone)}
    />
  );
}
