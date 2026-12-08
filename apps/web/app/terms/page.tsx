import { LegalPage } from "@/components/legal/legal-page";
import { TERMS } from "@/lib/legal/content";
import { legalMetadata } from "@/lib/marketing/seo";

export const metadata = legalMetadata(TERMS);

export default function TermsPage() {
  return <LegalPage doc={TERMS} />;
}
