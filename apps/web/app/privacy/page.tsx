import { LegalPage } from "@/components/legal/legal-page";
import { PRIVACY } from "@/lib/legal/content";
import { legalMetadata } from "@/lib/marketing/seo";

export const metadata = legalMetadata(PRIVACY);

export default function PrivacyPage() {
  return <LegalPage doc={PRIVACY} />;
}
