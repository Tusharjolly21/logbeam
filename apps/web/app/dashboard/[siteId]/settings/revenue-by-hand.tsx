"use client";

import type { RevenueProvider } from "@logbeam/sites";
import { useState } from "react";
import { BrandMark } from "@/components/brand-chip";
import { CodeBlock } from "@/components/code-block";
import { Segmented } from "@/components/segmented";

export interface ByHandGuide {
  provider: RevenueProvider;
  name: string;
  visitorNote: string;
  checkout: string;
}

/** The checkout code that puts the visitor id on a payment, one provider at a time. */
export function RevenueByHand({ guides, initial }: { guides: ByHandGuide[]; initial?: RevenueProvider }) {
  const [shown, setShown] = useState<RevenueProvider>(initial ?? guides[0]!.provider);
  const guide = guides.find((g) => g.provider === shown) ?? guides[0]!;
  return (
    <div className="space-y-3">
      <Segmented
        label="Payment provider"
        value={shown}
        onChange={(k) => setShown(k as RevenueProvider)}
        items={guides.map((g) => ({ key: g.provider, label: g.name, icon: <BrandMark id={g.provider} size={13} /> }))}
      />
      <p className="text-xs leading-relaxed text-muted">{guide.visitorNote}</p>
      <CodeBlock label="Checkout" text={guide.checkout} />
    </div>
  );
}
