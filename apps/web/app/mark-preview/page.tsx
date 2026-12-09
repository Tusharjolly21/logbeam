import { GlobeTileMark, HorizonAddMark } from "@/components/add-site-mark";
import { LiveSiteMark } from "@/components/live-site-mark";
import { IconTile } from "@/components/icon-tile";
import { GlobeIcon } from "@/components/icons";

function Card({ label, mark, domain = "" }: { label: string; mark: React.ReactNode; domain?: string }) {
  return (
    <div>
      <p className="mb-3 text-sm font-medium text-muted">{label}</p>
      <div className="card w-[22rem] p-7">
        {mark}
        <h1 className="mt-5 font-display text-[1.6rem] font-semibold leading-tight tracking-tight">Add your first site</h1>
        <p className="mt-1.5 text-sm text-muted">0 of 5 sites used in your workspace.</p>
        <span className="mt-5 block text-sm font-medium">Domain</span>
        <input readOnly value={domain} placeholder="example.com" className="field mt-1.5" />
      </div>
    </div>
  );
}

export default function Preview() {
  return (
    <main className="flex min-h-screen flex-wrap items-start justify-center gap-8 p-12">
      <Card label="Now" mark={<IconTile size="lg" tone="accent"><GlobeIcon /></IconTile>} />
      <Card label="A  Dotted globe" mark={<GlobeTileMark />} />
      <Card label="B  Horizon + plus" mark={<HorizonAddMark />} />
      <Card label="C  Globe → your site (empty)" mark={<LiveSiteMark domain="" />} />
      <Card label="C  …after typing a domain" mark={<LiveSiteMark domain="github.com" />} domain="github.com" />
      <div className="w-full" />
      <div className="flex items-end gap-14 rounded-[28px] border border-line bg-surface-1 px-14 py-10">
        <figure className="text-center"><IconTile size="lg" tone="accent"><GlobeIcon /></IconTile><figcaption className="mt-3 text-xs text-muted">Now</figcaption></figure>
        <figure className="text-center"><GlobeTileMark size={128} /><figcaption className="mt-3 text-xs text-muted">A</figcaption></figure>
        <figure className="text-center"><HorizonAddMark size={128} /><figcaption className="mt-3 text-xs text-muted">B</figcaption></figure>
        <figure className="text-center"><LiveSiteMark domain="github.com" size={128} /><figcaption className="mt-3 text-xs text-muted">C, typed github.com</figcaption></figure>
      </div>
    </main>
  );
}
