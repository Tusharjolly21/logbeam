import { AI_CLIENTS, FRAMEWORKS, PAYMENT_PROVIDERS, type NamedTool } from "@/lib/marketing/content";
import { BrandMark } from "../brand-chip";
import { Reveal } from "./reveal";

const GROUPS: readonly { title: string; tools: readonly NamedTool[] }[] = [
  { title: "Your framework", tools: FRAMEWORKS.filter((f) => f.label !== "SvelteKit" && f.label !== "Nuxt") },
  { title: "Your payments", tools: PAYMENT_PROVIDERS },
  { title: "Your AI assistant", tools: AI_CLIENTS.filter((c) => c.label !== "Claude Code") },
];

/** The tools LogBeam plugs into, as a quiet band of logos under the hero. Not customers: integrations. */
export function WorksWith() {
  return (
    <section aria-labelledby="works-with-title" className="border-y border-line bg-surface-1 py-10">
      <Reveal className="mx-auto max-w-6xl px-4 sm:px-6">
        <h2 id="works-with-title" className="text-center text-xs font-semibold uppercase tracking-[0.08em] text-muted">
          Works with what you already use
        </h2>
        <div className="mt-6 grid gap-6 md:grid-cols-3">
          {GROUPS.map((g) => (
            <div key={g.title} className="text-center">
              <h3 className="text-[0.8125rem] font-medium text-muted">{g.title}</h3>
              <ul className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-2.5 text-sm font-medium">
                {g.tools.map((t) => (
                  <li key={t.label} className="inline-flex items-center gap-1.5">
                    <BrandMark id={t.id} size={16} />
                    {t.label}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Reveal>
    </section>
  );
}
