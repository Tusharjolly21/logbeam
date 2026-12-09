import { HeroCopy } from "./hero-copy";
import { FiguresCard, LiveVisitsCard } from "./hero-cards";
import { WorldGlobe } from "./world-globe";

/** Fades the globe out towards the bottom of the hero. */
const FADE_DOWN = "linear-gradient(to bottom, #000 55%, transparent)";

/**
 * The top of the landing page: the words centred, then the dotted globe rising from the bottom
 * edge like the half-sun in the logo, turning, with live visits and two figures resting on it.
 * No app window, no glow: the product's own parts on sample data, labelled as such.
 */
export function Hero({ trialDays }: { trialDays: number }) {
  return (
    <section className="relative overflow-hidden pt-14 sm:pt-20">
      <div className="px-5">
        <HeroCopy trialDays={trialDays} align="center" />
      </div>
      <div className="anim-rise relative mx-auto mt-14 h-[26rem] max-w-6xl [--delay:300ms] sm:h-[32rem]">
        <div className="absolute left-1/2 top-0 w-[min(62rem,170vw)] -translate-x-1/2" style={{ maskImage: FADE_DOWN, WebkitMaskImage: FADE_DOWN }}>
          <WorldGlobe tone="blue" />
        </div>
        <LiveVisitsCard
          count={3}
          sampleNote="md:hidden"
          className="absolute left-1/2 top-28 w-[min(20rem,calc(100%-2.5rem))] -translate-x-1/2 md:left-5 md:top-16 md:w-72 md:translate-x-0 lg:left-6"
        />
        <FiguresCard className="absolute right-5 top-28 hidden w-64 md:block lg:right-6" />
      </div>
    </section>
  );
}
