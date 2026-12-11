import { SampleSizeCalculator } from "@/components/tools/sample-size-calculator";
import { ToolPage } from "@/components/tools/tool-page";
import { SAMPLE_SIZE_PAGE, SAMPLE_SIZE_SECTIONS, sampleSizeJsonLd, sampleSizeMetadata } from "@/lib/tools/sample-size-guide";

export const metadata = sampleSizeMetadata();

/** /tools/ab-test-sample-size-calculator: visitors and days a test needs, then what the inputs mean. */
export default function SampleSizeCalculatorPage() {
  return (
    <ToolPage
      info={SAMPLE_SIZE_PAGE}
      jsonLd={sampleSizeJsonLd(process.env)}
      sections={SAMPLE_SIZE_SECTIONS}
      cta={{ title: "Know your traffic before you test", body: "LogBeam shows daily visitors and every goal's rate for any page, so you can plan tests on real numbers. No cookies." }}
    >
      <SampleSizeCalculator />
    </ToolPage>
  );
}
