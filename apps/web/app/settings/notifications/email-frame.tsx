"use client";

import { useRef, useState } from "react";

/**
 * The real email HTML in a sandboxed frame (no scripts; links open in a new tab), grown to the
 * height of the email so the drawer scrolls, not the frame.
 */
export function EmailFrame({ html, title }: { html: string; title: string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(900);
  const doc = html.replace("<head>", `<head><base target="_blank">`);
  return (
    <iframe
      ref={ref}
      title={title}
      srcDoc={doc}
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      onLoad={() => {
        const h = ref.current?.contentDocument?.documentElement.scrollHeight;
        if (h) setHeight(h);
      }}
      style={{ height }}
      className="block w-full rounded-[14px] bg-[#f5f5f7]"
    />
  );
}
