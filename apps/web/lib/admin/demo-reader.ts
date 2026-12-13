import type {
  AccountRecord,
  AdminReader,
  PlanRecord,
  SiteRecord,
  SubscriptionRecord,
  WaitlistRecord,
} from "./types";

const DAY = 86_400_000;
const HOUR = 3_600_000;

const PEOPLE: [name: string | null, email: string, sites: string[]][] = [
  [
    "Maya Chen",
    "maya@northwind.example",
    ["northwind.example", "blog.northwind.example"],
  ],
  ["Leo Park", "leo@brightpath.example", ["brightpath.example"]],
  [null, "hello@quietdesk.example", ["quietdesk.example"]],
  [
    "Ana Souza",
    "ana@lumen.example",
    ["lumen.example", "docs.lumen.example", "shop.lumen.example"],
  ],
  ["Sam Okafor", "sam@tidal.example", []],
  ["Priya Nair", "priya@fernly.example", ["fernly.example"]],
  ["Jonas Weber", "jonas@kiln.example", ["kiln.example"]],
  [null, "founder@orbitly.example", ["orbitly.example"]],
  [
    "Elif Kaya",
    "elif@pebble.example",
    ["pebble.example", "app.pebble.example"],
  ],
  ["Tom Reyes", "tom@harbor.example", []],
];

const plan = (
  p: Partial<PlanRecord> & Pick<PlanRecord, "planId" | "status">,
): PlanRecord => ({
  interval: "month",
  provider: "polar",
  trialEndsAt: null,
  currentPeriodEnd: null,
  cancelAtPeriodEnd: false,
  ...p,
});

/** Made-up accounts for the demo (LOGBEAM_DEMO_DATA=1 without a database), relative to `now`. Never real people. */
export function demoAccounts(now: Date): AccountRecord[] {
  const t = now.getTime();
  const plans: (PlanRecord | null)[] = [
    plan({
      planId: "1m",
      status: "active",
      currentPeriodEnd: new Date(t + 18 * DAY),
    }),
    plan({
      planId: "300k",
      status: "active",
      trialEndsAt: new Date(t + 9 * DAY),
    }),
    null,
    plan({
      planId: "2m",
      status: "active",
      interval: "year",
      currentPeriodEnd: new Date(t + 200 * DAY),
    }),
    null,
    plan({
      planId: "300k",
      status: "active",
      trialEndsAt: new Date(t + 12 * DAY),
    }),
    plan({ planId: "300k", status: "past_due" }),
    plan({
      planId: "1m",
      status: "active",
      cancelAtPeriodEnd: true,
      currentPeriodEnd: new Date(t + 6 * DAY),
    }),
    plan({
      planId: "20m",
      status: "active",
      provider: "logbeam",
      interval: "year",
    }),
    null,
  ];
  return PEOPLE.map(([name, email, sites], i) => ({
    userId: `demo_user_${i + 1}`,
    email,
    name,
    createdAt: new Date(t - (i * 2.6 + 0.4) * DAY),
    emailVerifiedAt: i % 4 === 2 ? null : new Date(t - (i * 2.6 + 0.3) * DAY),
    lastSignInAt: i % 3 === 1 ? null : new Date(t - (i * 7 + 2) * HOUR),
    workspaceCount: i === 3 ? 2 : 1,
    workspace: {
      id: `demo_ws_${i + 1}`,
      name: name ? `${name.split(" ")[0]}'s workspace` : "My workspace",
      role: "owner",
    },
    siteDomains: sites,
    siteCount: sites.length,
    plan: plans[i] ?? null,
    eventsThisMonth: sites.length
      ? Math.round(40_000 / (i + 1)) * sites.length
      : null,
  }));
}

export function demoWaitlist(now: Date): WaitlistRecord[] {
  const t = now.getTime();
  const sources = ["/", "/pricing", "/", "/compare/plausible", "/docs", "/"];
  return [
    "ida@meadow.example",
    "raj@copper.example",
    "lena@sloane.example",
    "maya@northwind.example",
    "kai@drift.example",
    "zoe@linen.example",
  ].map((email, i) => ({
    email,
    source: sources[i]!,
    createdAt: new Date(t - (i * 3 + 20) * DAY),
    signedUpAt:
      email === "maya@northwind.example" ? new Date(t - 0.4 * DAY) : null,
  }));
}

/** The demo accounts' plans, as the revenue page reads them. */
export function demoSubscriptions(now: Date): SubscriptionRecord[] {
  return demoAccounts(now).flatMap((a, i) =>
    a.plan && a.workspace
      ? [{ workspaceId: a.workspace.id, workspaceName: a.workspace.name, owner: { id: a.userId, email: a.email, name: a.name }, plan: a.plan, lastEventAt: new Date(now.getTime() - (i + 1) * 5 * HOUR) }]
      : [],
  );
}

export function demoSites(now: Date): SiteRecord[] {
  return demoAccounts(now).flatMap((a) =>
    a.siteDomains.map((domain, j) => ({
      id: `demo_site_${a.userId}_${j}`,
      domain,
      name: domain,
      mode: j === 0 ? ("product" as const) : ("private" as const),
      createdAt: new Date(a.createdAt.getTime() + (j + 1) * HOUR),
      workspaceId: a.workspace!.id,
      workspaceName: a.workspace!.name,
      owner: { id: a.userId, email: a.email },
    })),
  );
}

export class DemoAdminReader implements AdminReader {
  async accounts(now: Date): Promise<AccountRecord[]> {
    return demoAccounts(now);
  }
  async waitlist(): Promise<WaitlistRecord[]> {
    return demoWaitlist(new Date());
  }
  async subscriptions(): Promise<SubscriptionRecord[]> {
    return demoSubscriptions(new Date());
  }
  async sites(): Promise<SiteRecord[]> {
    return demoSites(new Date());
  }
}
