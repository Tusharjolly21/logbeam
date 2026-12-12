import { LegalPage } from "@/components/legal/legal-page";
import { REFUNDS } from "@/lib/legal/content";
import { legalMetadata } from "@/lib/marketing/seo";

export const metadata = legalMetadata(REFUNDS);

export default function RefundsPage() {
  return <LegalPage doc={REFUNDS} />;
}
