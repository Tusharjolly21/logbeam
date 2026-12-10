import { PURPOSE_LABELS, type CrawlerRow } from "@/lib/crawlers/types";
import { formatCount, formatShortDateTime } from "@/lib/format";
import { EmptyState } from "./card";
import { PURPOSE_COLORS } from "./crawler-chart";
import { BotIcon, InboxIcon } from "./icons";
import { BrandMark } from "./brand-chip";
import { brandForCompany } from "@/lib/icons/brands";
import { ZoneTag } from "./viewer-clock";

/** Requested pages, busiest first: which crawler asked for each page, why, how often and when last. */
export function CrawlerTable({ rows, siteDomain, timeZone }: { rows: CrawlerRow[]; siteDomain: string; timeZone: string }) {
  if (rows.length === 0)
    return (
      <EmptyState icon={<InboxIcon />} title="No crawler requests match">
        Try another purpose or provider, or a longer date range.
      </EmptyState>
    );
  return (
    <div className="tray mt-4 overflow-x-auto">
      <table className="dtable min-w-[680px]">
        <thead>
          <tr>
            <th className="text-left">Page</th>
            <th className="text-left">Crawler</th>
            <th className="text-left">Purpose</th>
            <th className="whitespace-nowrap text-right">
              Last seen
              <ZoneTag />
            </th>
            <th className="w-24 text-right">Requests</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            // The host only adds information when it is not the site's own domain (www, for example).
            const page = r.host && r.host !== siteDomain ? `${r.host}${r.path}` : r.path;
            return (
              <tr key={`${r.host}|${r.path}|${r.crawler}|${r.purpose}`}>
                <td className="max-w-52 truncate font-medium" title={`${r.host}${r.path}`}>
                  {page}
                </td>
                <td>
                  <span className="inline-flex min-w-0 items-center gap-2 whitespace-nowrap">
                    <CompanyMark name={r.provider} />
                    <span>
                      <span className="font-medium">{r.crawler}</span> <span className="text-muted">· {r.provider}</span>
                    </span>
                  </span>
                </td>
                <td>
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: PURPOSE_COLORS[r.purpose] }} />
                    {PURPOSE_LABELS[r.purpose]}
                  </span>
                </td>
                <td className="tabular whitespace-nowrap text-right text-muted">{formatShortDateTime(r.lastSeen, timeZone)}</td>
                <td className="tabular text-right font-medium">{formatCount(r.requests)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** The logo of the company behind a crawler, or a robot when it has none bundled. */
function CompanyMark({ name }: { name: string }) {
  const brand = brandForCompany(name);
  return brand ? <BrandMark id={brand} size={15} /> : <BotIcon width={15} height={15} className="shrink-0 text-muted" />;
}
