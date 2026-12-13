"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import { CloseIcon } from "@/components/icons";
import { DISMISS_MAX_AGE_S, dismissCookieName, withDismissed } from "@/lib/site-health/dismiss";
import { noticeHiddenOn, type SiteHealthNotice } from "@/lib/site-health/notice";
import { SiteHealthNoticeView } from "./site-health-notice";

function readCookie(name: string): string | undefined {
  const hit = document.cookie.split("; ").find((c) => c.startsWith(`${name}=`));
  return hit?.slice(name.length + 1);
}

/** Remembers that this notice was closed, for this site in this browser, so the server leaves it out from now on. */
export function rememberDismissed(siteId: string, key: string): void {
  const name = dismissCookieName(siteId);
  const value = withDismissed(readCookie(name), key);
  document.cookie = `${name}=${value}; Path=/dashboard; Max-Age=${DISMISS_MAX_AGE_S}; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
}

/** The site health notice with an X that closes it until a different problem comes up. */
export function DismissibleSiteHealthNotice({ siteId, notice }: { siteId: string; notice: SiteHealthNotice }) {
  const [closed, setClosed] = useState(false);
  const pathname = usePathname();
  if (closed || noticeHiddenOn(notice, pathname)) return null;
  const close = (
    <button
      type="button"
      className="icon-btn -mr-1.5 shrink-0 rounded-full text-muted [&>svg]:size-4"
      aria-label="Close this notice"
      title="Close. It comes back only if something new goes wrong."
      onClick={() => {
        rememberDismissed(siteId, notice.key);
        setClosed(true);
      }}
    >
      <CloseIcon />
    </button>
  );
  return <SiteHealthNoticeView notice={notice} closeButton={close} />;
}
