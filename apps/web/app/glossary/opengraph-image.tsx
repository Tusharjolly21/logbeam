import { GLOSSARY_HUB } from "@/lib/glossary/terms";
import { pageImage } from "@/lib/og/page-images";
import { OG_SIZE } from "@/lib/og/size";

export const alt = `${GLOSSARY_HUB.title} · LogBeam`;
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return pageImage({ eyebrow: "Glossary", title: GLOSSARY_HUB.title, subtitle: "What each number means, and how it is counted." });
}
