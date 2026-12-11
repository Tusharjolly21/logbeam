import { AbTestCalculator } from "@/components/tools/ab-test-calculator";
import { ToolPage } from "@/components/tools/tool-page";
import { AB_TEST_PAGE, AB_TEST_SECTIONS, abTestJsonLd, abTestMetadata } from "@/lib/tools/ab-test-guide";

export const metadata = abTestMetadata();

/** /tools/ab-test-calculator: a two-proportion significance test, then how to read it and what fakes a winner. */
export default function AbTestCalculatorPage() {
  return (
    <ToolPage
      info={AB_TEST_PAGE}
      jsonLd={abTestJsonLd(process.env)}
      sections={AB_TEST_SECTIONS}
      cta={{ title: "Read every version's numbers", body: "Send the version as an event property and filter LogBeam by it to see each version's visitors and goals. No cookies." }}
    >
      <AbTestCalculator />
    </ToolPage>
  );
}
