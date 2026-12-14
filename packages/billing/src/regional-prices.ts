/**
 * Local-currency prices. The payment provider charges each customer in their own currency when the product has a
 * price in it, falling back to US dollars. LogBeam prices in up to 116 currencies (every one Polar can charge in but
 * ten; Dodo charges in the 80 of them in DODO_CURRENCIES), derived from the catalog's dollar price:
 *
 *   local = dollars x the exchange rate on PRICE_RATES_DATE x the currency's price level, then rounded to a clean amount
 *
 * Price levels follow what a dollar buys there (purchasing power), so a plan costs less in India or Brazil than in
 * Germany. Everything is computed from the constants below, never from live rates, so the setup script, the
 * checkout and the pricing page always agree, and a price only changes when this file does.
 *
 * Plain node runs this file (the Polar and Dodo setup CLIs), so it has no runtime imports.
 */
import type { BillingInterval, PlanCatalog } from "./plans.ts";

/** The day the exchange rates below were taken (market mid rates). */
export const PRICE_RATES_DATE = "2026-12-11";

/**
 * Units of each currency for one US dollar on PRICE_RATES_DATE. The keys are the currencies LogBeam prices in: every
 * one Polar can charge in except ten where the biggest plan would pass the largest price Polar accepts (99,999,999
 * hundredths; 140,000,000 for the Argentine peso): ARS, CDF, COP, KHR, LAK, MNT, MWK, TZS, UGX, UZS. A currency has to be
 * on every product or on none, because a plan change needs the new product to have the subscription's currency, so
 * buyers there pay in US dollars.
 */
const USD_RATES = {
  aed: 3.6725, all: 82.8896, amd: 359.286, aoa: 917.26, aud: 1.53298, awg: 1.79, azn: 1.7,
  bam: 1.81051, bbd: 2, bdt: 124.57, bif: 3006.94, bmd: 1, bnd: 1.29695, bob: 12.0075, brl: 5.7482, bsd: 1,
  bwp: 14.2742, bzd: 2.01429, cad: 1.43688, chf: 0.860892, clp: 1031.25, cny: 6.68179,
  crc: 443.858, cve: 102.077, czk: 22.6702, djf: 178.498, dkk: 6.92001, dop: 61.8262, dzd: 138.968, egp: 54.238,
  etb: 161.219, eur: 0.925702, fjd: 2.31527, fkp: 0.772933, gbp: 0.772933, gel: 2.58532, gip: 0.772933, gmd: 74.6268,
  gnf: 8918.17, gtq: 7.65662, gyd: 209.213, hkd: 7.8309, hnl: 26.9324, htg: 131.877, huf: 340.686, idr: 18375.9,
  ils: 3.33118, inr: 92.3961, isk: 126.449, jmd: 158.715, jpy: 161.186, kes: 130.174, kgs: 87.4599,
  kmf: 455.415, krw: 1326.2, kyd: 0.82919, kzt: 470.432, lkr: 332.695, lrd: 163.082, lsl: 17.4906,
  mad: 10.1959, mdl: 18.4654, mga: 4606.48, mkd: 56.9855, mop: 8.06583, mur: 46.7689, mvr: 15.4468,
  mxn: 19.9165, myr: 4.17138, mzn: 63.7681, nad: 17.4906, ngn: 1371.83, nio: 36.893, nok: 9.95266,
  npr: 147.903, nzd: 1.85654, pab: 1, pen: 3.4662, pgk: 4.57982, php: 64.0212, pkr: 276.269, pln: 4.13662,
  pyg: 6260.24, qar: 3.64, ron: 4.95104, rsd: 109.032, rwf: 1483.75, sar: 3.75, sbd: 8.17236, scr: 14.6605,
  sek: 10.4385, sgd: 1.29695, shp: 0.772933, sos: 575.286, srd: 37.4494, szl: 17.4906, thb: 33.9784, tjs: 9.27156,
  top: 2.42665, try: 51.2098, ttd: 6.78038, twd: 33.0919, uah: 45.301, usd: 1,
  uyu: 41.4816, vnd: 26145.9, vuv: 122.103, wst: 2.85364, xaf: 607.22, xcd: 2.70667, xcg: 1.80259,
  xof: 607.22, xpf: 110.466, yer: 236.585, zar: 17.4906, zmw: 21.5986,

} as const;

export type PriceCurrency = keyof typeof USD_RATES;

/** Every currency LogBeam prices in, US dollars first. */
export const PRICE_CURRENCIES: readonly PriceCurrency[] = ["usd", ...(Object.keys(USD_RATES) as PriceCurrency[]).filter((c) => c !== "usd")];

/** Units of `currency` for one US dollar on PRICE_RATES_DATE. */
export const usdRate = (currency: PriceCurrency): number => USD_RATES[currency];

export const isPriceCurrency = (v: string): v is PriceCurrency => Object.prototype.hasOwnProperty.call(USD_RATES, v);

/** A set of currencies one payment provider can charge in (always including US dollars). */
export type ChargeCurrencies = ReadonlySet<PriceCurrency>;

/** Polar charges in every currency LogBeam prices in. */
export const POLAR_CURRENCIES: ChargeCurrencies = new Set(PRICE_CURRENCIES);

/**
 * The currencies Dodo charges in (its Adaptive Currency list) that LogBeam prices in, plus US dollars, the products'
 * own currency. Dodo's list also has MWK and TZS, which LogBeam does not price in, so buyers there pay in dollars.
 */
export const DODO_CURRENCIES: ChargeCurrencies = new Set<PriceCurrency>([
  "usd", "aed", "all", "amd", "aud", "awg", "azn", "bam", "bdt", "bmd", "bnd", "bob", "brl", "bsd", "bwp", "bzd", "cad", "chf",
  "clp", "cny", "crc", "czk", "dkk", "dop", "egp", "etb", "eur", "fjd", "gbp", "gel", "gmd", "gtq", "gyd", "hkd", "hnl", "huf",
  "idr", "ils", "inr", "jpy", "krw", "kzt", "lkr", "lrd", "lsl", "mad", "mkd", "mop", "mur", "mvr", "mxn", "myr", "ngn", "nok",
  "npr", "nzd", "pen", "pgk", "php", "pln", "pyg", "qar", "ron", "rsd", "sar", "sbd", "scr", "sek", "sgd", "szl", "thb", "top",
  "try", "twd", "uyu", "vnd", "wst", "xaf", "xof", "zar", "zmw",
]);

/**
 * Share of the dollar price charged, by what money buys there:
 * - full: high-income economies and dollar-pegged financial centres
 * - high (80%): high-income economies with lower wages (Central Europe, Korea, Taiwan, Chile, Uruguay)
 * - mid (60%): upper-middle-income economies (Brazil, Mexico, China, Turkey, South Africa, Thailand)
 * - low (45%): lower-middle and low-income economies (India, Indonesia, Philippines, Vietnam, Nigeria, Egypt)
 * 45% is the floor: below it Polar's fixed 50 cent fee would take over a fifth of the smallest plan.
 */
export const PRICE_LEVELS = { full: 1, high: 0.8, mid: 0.6, low: 0.45 } as const;
export type PriceLevel = keyof typeof PRICE_LEVELS;

const LEVEL_OF: Record<Exclude<PriceLevel, "full">, readonly PriceCurrency[]> = {
  high: ["krw", "twd", "czk", "pln", "huf", "ron", "clp", "uyu", "pab", "crc", "ttd", "scr", "mur"],
  mid: [
    "brl", "mxn", "pen", "dop", "gtq", "cny", "thb", "myr", "try", "zar", "rsd", "bam", "mkd", "all", "mdl",
    "gel", "amd", "azn", "kzt", "bwp", "nad", "jmd", "bzd", "fjd", "mvr", "xcd", "srd", "pyg", "gyd", "top",
  ],
  low: [
    "inr", "idr", "php", "vnd", "pkr", "bdt", "lkr", "npr", "egp", "mad", "dzd", "ngn", "kes", "etb", "uah",
    "kgs", "tjs", "bob", "nio", "hnl", "htg", "xaf", "xof", "mga", "mzn", "zmw",
    "rwf", "bif", "gnf", "gmd", "lrd", "sos", "yer", "sbd", "vuv", "wst", "pgk", "aoa", "djf", "kmf", "cve", "lsl", "szl",
  ],
};

export function priceLevel(currency: PriceCurrency): PriceLevel {
  for (const level of ["high", "mid", "low"] as const) if (LEVEL_OF[level].includes(currency)) return level;
  return "full";
}

/**
 * Currencies with no minor unit: Polar, like Stripe, takes their amounts in whole units (1400 is 1,400 yen).
 * Every other currency here is sent with two decimals, so its amounts are in cents. That includes the Icelandic
 * krona, which has no minor unit but which Stripe (and Polar) take in hundredths, as they do the Ugandan shilling.
 */
const ZERO_DECIMAL: ReadonlySet<PriceCurrency> = new Set(["bif", "clp", "djf", "gnf", "jpy", "kmf", "krw", "mga", "pyg", "rwf", "vnd", "vuv", "xaf", "xof", "xpf"]);

/** The largest price Polar accepts, in minor units. */
export const maxAmount = (currency: PriceCurrency) => (currency === "idr" ? 1_600_000_000 : 99_999_999);

/** How many minor units make one whole unit of the currency: 1 for yen, 100 for rupees. */
export const minorUnits = (currency: PriceCurrency) => (ZERO_DECIMAL.has(currency) ? 1 : 100);

/**
 * A clean price near `amount` (whole units), at most 6% off from 10 up: whole numbers under 100, then two significant
 * figures less one (119, 229, 369, 979), then two significant figures (1,400, 59,000, 140,000).
 */
export function cleanAmount(amount: number): number {
  if (amount < 99.5) return Math.max(1, Math.round(amount));
  const magnitude = 10 ** (Math.floor(Math.log10(amount)) - 1);
  const rounded = Math.round(amount / magnitude) * magnitude;
  return rounded < 1000 ? rounded - 1 : rounded;
}

/**
 * The monthly price of a plan in `currency`, in that currency's minor units (what Polar's price_amount takes).
 * Dollars stay exactly the catalog's price.
 */
export function localMonthlyAmount(usdCents: number, currency: PriceCurrency): number {
  if (currency === "usd") return usdCents;
  const whole = cleanAmount((usdCents / 100) * USD_RATES[currency] * PRICE_LEVELS[priceLevel(currency)]);
  return whole * minorUnits(currency);
}

/**
 * A plan's price for one interval in `currency`, in minor units. Yearly keeps the catalog's ratio to monthly
 * (10 months for 12), applied to the clean local monthly price, so "2 months free" stays exact everywhere.
 */
export function localPrice(priceCents: Record<BillingInterval, number>, interval: BillingInterval, currency: PriceCurrency): number {
  if (currency === "usd") return priceCents[interval];
  const monthly = localMonthlyAmount(priceCents.month, currency);
  if (interval === "month") return monthly;
  const ratio = priceCents.year / priceCents.month;
  return Number.isInteger(ratio) ? monthly * ratio : localMonthlyAmount(priceCents.year, currency);
}

/** Every currency's price for one plan and interval, US dollars first. */
export function localPrices(priceCents: Record<BillingInterval, number>, interval: BillingInterval): { currency: PriceCurrency; amount: number }[] {
  return PRICE_CURRENCIES.map((currency) => ({ currency, amount: localPrice(priceCents, interval, currency) }));
}

/** The price a plan shows in `currency`, for the pricing page. */
export function planLocalPrice(catalog: PlanCatalog, planId: string, interval: BillingInterval, currency: PriceCurrency): number | null {
  const plan = catalog.plans.find((p) => p.id === planId);
  return plan ? localPrice(plan.priceCents, interval, currency) : null;
}

/**
 * The currency Polar charges in each country (ISO 3166 alpha-2), for the countries whose own currency is one of
 * PRICE_CURRENCIES. Any other country pays in US dollars, as at Polar's checkout.
 */
const COUNTRY_CURRENCY: Record<string, PriceCurrency> = {
  AD: "eur", AE: "aed", AG: "xcd", AI: "xcd", AL: "all", AM: "amd", AO: "aoa", AT: "eur", AU: "aud",
  AW: "awg", AX: "eur", AZ: "azn", BA: "bam", BB: "bbd", BD: "bdt", BE: "eur", BF: "xof", BG: "eur", BI: "bif",
  BJ: "xof", BL: "eur", BM: "bmd", BN: "bnd", BO: "bob", BR: "brl", BS: "bsd", BV: "nok", BW: "bwp", BZ: "bzd",
  CA: "cad", CC: "aud", CF: "xaf", CG: "xaf", CH: "chf", CI: "xof", CK: "nzd", CL: "clp", CM: "xaf",
  CN: "cny", CR: "crc", CV: "cve", CW: "xcg", CX: "aud", CY: "eur", DE: "eur", DJ: "djf", DK: "dkk",
  DM: "xcd", DO: "dop", DZ: "dzd", EE: "eur", EG: "egp", EH: "mad", ES: "eur", ET: "etb", FI: "eur", FJ: "fjd",
  FK: "fkp", FO: "dkk", FR: "eur", GA: "xaf", GB: "gbp", GD: "xcd", GE: "gel", GF: "eur", GG: "gbp", GI: "gip",
  GL: "dkk", GM: "gmd", GN: "gnf", GP: "eur", GQ: "xaf", GR: "eur", GT: "gtq", GW: "xof", GY: "gyd", HK: "hkd",
  HM: "aud", HN: "hnl", HR: "eur", HT: "htg", HU: "huf", ID: "idr", IE: "eur", IL: "ils", IM: "gbp", IN: "inr",
  IS: "isk", IT: "eur", JE: "gbp", JM: "jmd", JP: "jpy", KE: "kes", KG: "kgs", KI: "aud", KM: "kmf",
  KN: "xcd", KR: "krw", KY: "kyd", KZ: "kzt", LC: "xcd", LI: "chf", LK: "lkr", LR: "lrd", LS: "lsl", LT: "eur",
  LU: "eur", LV: "eur", MA: "mad", MC: "eur", MD: "mdl", ME: "eur", MF: "eur", MG: "mga", MK: "mkd", ML: "xof",
  MO: "mop", MQ: "eur", MS: "xcd", MT: "eur", MU: "mur", MV: "mvr", MX: "mxn", MY: "myr",
  MZ: "mzn", NA: "nad", NC: "xpf", NE: "xof", NF: "aud", NG: "ngn", NI: "nio", NL: "eur", NO: "nok", NP: "npr",
  NR: "aud", NU: "nzd", NZ: "nzd", PA: "pab", PE: "pen", PF: "xpf", PG: "pgk", PH: "php", PK: "pkr", PL: "pln",
  PM: "eur", PN: "nzd", PT: "eur", PY: "pyg", QA: "qar", RE: "eur", RO: "ron", RS: "rsd", RW: "rwf", SA: "sar",
  SB: "sbd", SC: "scr", SE: "sek", SG: "sgd", SH: "shp", SI: "eur", SJ: "nok", SK: "eur", SM: "eur", SN: "xof",
  SO: "sos", SR: "srd", SX: "xcg", TD: "xaf", TF: "eur", TG: "xof", TH: "thb", TJ: "tjs", TK: "nzd", TO: "top",
  TR: "try", TT: "ttd", TV: "aud", TW: "twd", UA: "uah", UY: "uyu", VA: "eur",
  VC: "xcd", VN: "vnd", VU: "vuv", WF: "xpf", WS: "wst", YE: "yer", YT: "eur", ZA: "zar", ZM: "zmw",
};

/** The country's own currency when LogBeam prices in it, else US dollars. Sets the country's price level. */
const ownCurrency = (country: string | null | undefined): PriceCurrency => (country && COUNTRY_CURRENCY[country.toUpperCase()]) || "usd";

/**
 * The currency a visitor from `country` (two letters, any case) is charged in: their own when the provider charges
 * in it (`charges`, every priced currency by default), else US dollars.
 */
export function currencyForCountry(country: string | null | undefined, charges: ChargeCurrencies = POLAR_CURRENCIES): PriceCurrency {
  const own = ownCurrency(country);
  return charges.has(own) ? own : "usd";
}

/**
 * Countries whose own currency LogBeam does not price in (too big for Polar's largest price), with the level their
 * currency would have had. Their buyers pay in dollars by default but may still pick any currency at their level.
 */
const LEVEL_OF_COUNTRY: Record<string, PriceLevel> = {
  AR: "mid", CO: "mid", CD: "low", KH: "low", LA: "low", MN: "low", MW: "low", TZ: "low", UG: "low", UZ: "low",
};

/** What a dollar buys in `country`, as a price level. Unknown or missing countries are "full". */
export function countryPriceLevel(country: string | null | undefined): PriceLevel {
  const code = country?.toUpperCase() ?? "";
  return LEVEL_OF_COUNTRY[code] ?? priceLevel(ownCurrency(code));
}

/**
 * Whether a buyer in `country` may pay in `currency`: any currency whose prices are not cheaper than their own
 * country's. Someone in India may pay in rupees, dollars, euros or yen; someone in the US may pay in euros or yen,
 * but not in rupees, which would give them India's prices.
 */
export function canPayIn(country: string | null | undefined, currency: PriceCurrency): boolean {
  return PRICE_LEVELS[priceLevel(currency)] >= PRICE_LEVELS[countryPriceLevel(country)];
}

/**
 * The currencies a buyer in `country` may pick among those the provider charges in: their own first, then US
 * dollars, then the rest by code.
 */
export function currencyChoices(country: string | null | undefined, charges: ChargeCurrencies = POLAR_CURRENCIES): PriceCurrency[] {
  const own = currencyForCountry(country, charges);
  const rest = PRICE_CURRENCIES.filter((c) => c !== own && c !== "usd" && charges.has(c) && canPayIn(country, c)).sort();
  return own === "usd" ? ["usd", ...rest] : [own, "usd", ...rest];
}

/** "₹369", "€8", "¥1,500", "CA$13": a price in minor units, written the way `locale` writes that currency. */
export function formatLocalPrice(amount: number, currency: PriceCurrency, locale = "en-US"): string {
  const whole = amount / minorUnits(currency);
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: currency.toUpperCase(),
    currencyDisplay: "symbol",
    minimumFractionDigits: Number.isInteger(whole) ? 0 : 2,
    maximumFractionDigits: Number.isInteger(whole) ? 0 : 2,
  }).format(whole);
}
