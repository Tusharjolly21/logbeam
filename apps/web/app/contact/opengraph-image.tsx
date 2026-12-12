import { CONTACT_PAGE } from "@/lib/marketing/contact-page";
import { pageImage } from "@/lib/og/page-images";
import { OG_SIZE } from "@/lib/og/size";

export const alt = CONTACT_PAGE.title;
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return pageImage({ eyebrow: "Contact", title: "Talk to a person", subtitle: "A person replies within one business day" });
}
