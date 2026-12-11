import { ConversionRateCalculator } from "@/components/tools/conversion-rate-calculator";
import { ToolPage } from "@/components/tools/tool-page";
import { CONVERSION_RATE_PAGE, CONVERSION_RATE_SECTIONS, conversionRateJsonLd, conversionRateMetadata } from "@/lib/tools/conversion-rate-guide";

export const metadata = conversionRateMetadata();

/** /tools/conversion-rate-calculator: the rate with its confidence range, then how to count it well. */
export default function ConversionRateCalculatorPage() {
  return (
    <ToolPage
      info={CONVERSION_RATE_PAGE}
      jsonLd={conversionRateJsonLd(process.env)}
      sections={CONVERSION_RATE_SECTIONS}
      cta={{ title: "Your rates, counted for you", body: "LogBeam shows every goal's rate for any period, source or campaign, and purchase rate from your real payments. No cookies." }}
    >
      <ConversionRateCalculator />
    </ToolPage>
  );
}
