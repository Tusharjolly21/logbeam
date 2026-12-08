import { INTER_500, INTER_700, INTER_800 } from "./inter-fonts.generated";

const buf = (b64: string): ArrayBuffer => {
  const bytes = Buffer.from(b64, "base64");
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
};

/** Inter at the weights the share images use, for ImageResponse's `fonts`. Bundled, so no request at render time. */
export function ogFonts() {
  return [
    { name: "Inter", data: buf(INTER_500), weight: 500 as const, style: "normal" as const },
    { name: "Inter", data: buf(INTER_700), weight: 700 as const, style: "normal" as const },
    { name: "Inter", data: buf(INTER_800), weight: 800 as const, style: "normal" as const },
  ];
}
