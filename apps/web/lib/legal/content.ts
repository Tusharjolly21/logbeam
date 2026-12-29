import { DEFAULT_CATALOG } from "@logbeam/billing";
import { HELLO_EMAIL, SUPPORT_EMAIL } from "../marketing/company";
import { SELLER } from "../marketing/merchant";
import { SOURCE_PUBLIC, type IconName } from "../marketing/content";

/**
 * LogBeam's Privacy Policy, Terms of Service and Refund policy, as data: components/legal renders them, and tests check
 * them against the code (cookie names, plan retention, trial length), so a change in one shows up in the
 * other. Text supports two inline marks only: **bold** and [label](href).
 */

/** The address in both documents. Cloudflare Email Routing forwards it to the owner's inbox. */
export const LEGAL_EMAIL = HELLO_EMAIL;
/** When either document last changed in substance. Shown at the top of both. */
export const LEGAL_UPDATED = "2026-12-24";
/** Days after a first charge, or a yearly renewal, in which a full refund is given on request. */
export const REFUND_WINDOW_DAYS = 14;

export type LegalBlock =
  | { kind: "p"; text: string }
  | { kind: "list"; items: readonly string[] }
  | { kind: "table"; head: readonly string[]; rows: readonly (readonly string[])[] };

export interface LegalSection {
  /** Anchor, so other pages can link to a section (the footer links /privacy#cookies). */
  id: string;
  icon: IconName;
  title: string;
  blocks: readonly LegalBlock[];
}

export interface LegalDoc {
  path: "/privacy" | "/terms" | "/refunds";
  title: string;
  /** One line under the title, and the page's meta description. */
  lead: string;
  /** "The short version": a few plain lines before the full text. */
  summary: readonly { icon: IconName; text: string }[];
  sections: readonly LegalSection[];
}

const p = (text: string): LegalBlock => ({ kind: "p", text });
const list = (...items: string[]): LegalBlock => ({ kind: "list", items });

/** The service providers that handle data for LogBeam Cloud, in both documents' words. */
export const SUBPROCESSORS: readonly { name: string; purpose: string; location: string }[] = [
  { name: "Cloudflare", purpose: "Hosting, network, the tracking script's delivery, sign-up bot check", location: "Global network (USA company)" },
  { name: "Neon", purpose: "Account database: users, workspaces, sites, settings", location: "Frankfurt, Germany (AWS), USA company" },
  { name: "ClickHouse Cloud", purpose: "Analytics database: page views and events", location: "Frankfurt, Germany (AWS), USA company" },
  { name: "Resend", purpose: "Sending account and report emails", location: "Ireland (AWS), USA company" },
  { name: SELLER.name, purpose: "Checkout, invoices and taxes for LogBeam plans (merchant of record)", location: SELLER.location },
];

export const PRIVACY: LegalDoc = {
  path: "/privacy",
  title: "Privacy Policy",
  lead: "What LogBeam collects, why, where it is kept, and the choices you have.",
  summary: [
    { icon: "ban", text: "The LogBeam script sets **no cookies** and, by default, stores nothing in your visitors' browsers." },
    { icon: "eye", text: "Visitor IP addresses are never stored. Anonymous visitor counts reset every day." },
    { icon: "server", text: "Analytics and account data are stored in **Frankfurt, Germany**." },
    { icon: "coin", text: "We never sell data, never show ads and never combine one customer's data with another's." },
  ],
  sections: [
    {
      id: "who-we-are",
      icon: "person",
      title: "Who we are",
      blocks: [
        p("LogBeam (\"we\", \"us\") runs the analytics service at logbeam.io, called LogBeam Cloud. This policy covers two groups of people:"),
        list(
          "**Customers**: people who sign up for LogBeam Cloud to measure their own websites and apps. For their account data we decide how it is used (we are the controller).",
          "**Visitors**: people who visit a website that uses LogBeam. Our customer decides what is measured on their site; we process that data only for them and on their instructions (we are their processor).",
        ),
        ...(SOURCE_PUBLIC ? [p("LogBeam is also open source. If you run LogBeam on your own servers, no data reaches us, and this policy does not apply to that copy.")] : []),
      ],
    },
    {
      id: "visitors",
      icon: "eye",
      title: "Visitors of websites that use LogBeam",
      blocks: [
        p("When you open a page with the LogBeam script, it sends us a small, anonymous record of the visit:"),
        list(
          "The page address, without the part after `#` and without query parameters, except campaign tags (`utm_*`, `ref`, `source`).",
          "The website you came from (its domain only).",
          "Your country, region and city, worked out from your connection by our hosting network. Your IP address is not stored.",
          "Browser, operating system and device type (phone, tablet or desktop), read from your browser's user agent. The user agent itself is not stored.",
          "Events the website chooses to send, such as a sign-up or a purchase, with the details the website attaches.",
          "If the website turns them on: page speed measurements (web vitals) and how far you scrolled.",
        ),
        p("**How visitors are counted.** By default (private mode), LogBeam counts unique visitors with an anonymous identifier calculated from the site, your IP address, your user agent and the date, mixed with a secret key and cut short. The IP address is only an input to that calculation and is thrown away at once. The identifier changes every day, so you cannot be followed from one day to the next, and nothing is stored on your device."),
        p("**Product mode.** A website may choose product mode, for example to understand how signed-in users use an app. The script then keeps a random identifier in your browser's local storage (not a cookie), and the website may link visits to its own user id and details it chooses to share, such as a plan name. The website is responsible for telling you about this and for asking your consent where the law requires it; the script supports waiting for consent and respects Do Not Track when the site turns that on."),
        p("**Payments on those websites.** If a website connects its payment provider (Stripe, Dodo Payments or Polar), we receive the amount, currency, the provider's customer reference, and the name and email address the buyer gave at checkout for each payment, so the website can see who paid and which visits led to the sale. We never receive card numbers."),
        p("**Your rights as a visitor.** Because the website decides what is collected, please contact the website first. LogBeam gives every website tools to export or delete a visitor's data, and you can also write to us at " + LEGAL_EMAIL + ": we will pass your request to the right website and help it answer."),
      ],
    },
    {
      id: "customers",
      icon: "person",
      title: "Customers: your LogBeam account",
      blocks: [
        list(
          "**Account**: your name, email address and password. Passwords are stored only as a salted scrypt hash; we cannot read them.",
          "**Workspace**: your sites and their settings, team members and invitations, goals, funnels, notes, shared links, alerts and email report preferences.",
          `**Billing**: your plan, its dates and usage. Payments are handled by ${SELLER.name}; we never see your full card number.`,
          "**Connections you set up**: access tokens for the API and for AI assistants (only a hash is stored), and payment provider or storage secrets (stored encrypted).",
          "**Security records**: to stop password guessing we count recent attempts per sign-in; these records hold no email or IP address and are deleted after a day. Our hosting network keeps short-lived request logs to run and protect the service.",
          "**Support**: emails you send us.",
        ),
      ],
    },
    {
      id: "waitlist",
      icon: "bell",
      title: "The waitlist",
      blocks: [
        p("If you join the waitlist on logbeam.io, we keep your **email address**, the page of our site you joined from, and when you joined. We use them only to email you once to say you've joined, and once more when LogBeam opens for new accounts."),
        p("Every waitlist email has a link to leave the list, which deletes your address straight away. You can also email us and we'll delete it."),
      ],
    },
    {
      id: "cookies",
      icon: "ban",
      title: "Cookies",
      blocks: [
        p("**On websites that use LogBeam:** the LogBeam script sets no cookies at all. In the default private mode it also stores nothing else in the browser, so a cookie banner is not needed for LogBeam. In product mode it keeps one random identifier in local storage (see above)."),
        p("**On logbeam.io:** we use no advertising cookies. We use only these: the first four make the site work, the last is our own LogBeam analytics, which counts visits to logbeam.io in product mode:"),
        {
          kind: "table",
          head: ["Name", "What it does", "When"],
          rows: [
            ["lb_session", "Keeps you signed in", "After you sign in, until you sign out or it expires"],
            ["lb_share_unlock", "Remembers that you entered a shared dashboard's password", "Only on password-protected shared dashboards"],
            ["lb_demo", "Remembers that you opened the live demo, so its filters work for you and not for crawlers. Nothing about you is in it", "For a day after you open the live demo"],
            ["logbeam-theme (local storage)", "Remembers light or dark mode", "When you change the theme"],
            ["lb_aid, lb_sid (local storage)", "A random id and visit id for our own LogBeam analytics, so we can see which visits lead to a sign-up or a purchase. Nothing about you is in it", "When you visit logbeam.io"],
          ],
        },
        p("The sign-up form uses Cloudflare Turnstile, a bot check without puzzles, to keep fake accounts out."),
      ],
    },
    {
      id: "use",
      icon: "check",
      title: "How we use data, and why we may",
      blocks: [
        list(
          "To run LogBeam Cloud for you: show your reports, send the emails you ask for, and keep your account working (our contract with you).",
          "To keep the service safe: block bots, spam and abuse, and find and fix faults (our legitimate interest in a secure, working service).",
          "To bill you and keep the records tax law asks for (our contract with you, and legal obligations).",
          "To tell you about important changes to the service or these documents.",
        ),
        p("We do **not** sell data, show ads, build profiles of visitors across websites, or use your analytics data to train AI models. AI assistants only see your data when you connect one yourself, and only the sites you allow."),
      ],
    },
    {
      id: "google",
      icon: "lock",
      title: "Google Search Console data",
      blocks: [
        p("If you connect Google Search Console to a site, LogBeam asks Google for read-only access to your Search Console data and for your Google account's email address. We use that access only to show the site's Google search report in your dashboard, and to answer your AI assistant when you connect one and allow that site."),
        list(
          "**What we read**: clicks, impressions, click rate, average position, searches, pages, countries and devices, including Google's AI Overviews and AI Mode figures, for the Search Console property you choose. We read it from Google when you open the report and keep the answers in memory for up to 10 minutes. We do not save them in our databases.",
          "**What we keep**: the email address of the Google account you connected, and an encrypted access key (a refresh token), so LogBeam can keep reading without asking you to sign in every time.",
          "**What we never do**: change anything in Search Console, sell Google data, use it for ads, share it with anyone outside your workspace, or use it to train AI models. People at LogBeam do not look at it, unless you ask us to for support, it is needed for security, or the law requires it.",
          "**Taking access back**: press Disconnect in the site's Search Console settings. We revoke the access key with Google and delete it at once. Deleting the site or your account deletes it too. You can also remove LogBeam from your Google Account's third-party connections at any time.",
        ),
        p("LogBeam's use and transfer to any other app of information received from Google APIs will adhere to the Google API Services User Data Policy, including the Limited Use requirements."),
      ],
    },
    {
      id: "where",
      icon: "server",
      title: "Where data is kept, and who helps us",
      blocks: [
        p("Analytics and account data are stored in Frankfurt, Germany. These providers handle data for us, each under a data processing agreement:"),
        { kind: "table", head: ["Provider", "What for", "Where"], rows: SUBPROCESSORS.map((s) => [s.name, s.purpose, s.location]) },
        p("Where a provider handles data outside the European Economic Area, the transfer is covered by the European Commission's Standard Contractual Clauses or an adequacy decision. We will update this list before adding a new provider."),
      ],
    },
    {
      id: "retention",
      icon: "clock",
      title: "How long we keep data",
      blocks: [
        list(
          "**Analytics data** is kept for the period your plan includes (12, 24 or 48 months), then deleted automatically.",
          "**A deleted site's** analytics data is deleted within a day.",
          "**Your account** is kept while you use LogBeam. When you delete it, we delete your account and workspace data within 30 days, apart from billing records we must keep for tax law.",
          "**Waitlist addresses** are kept until you leave the list, or until we have told you LogBeam is open and you have had time to sign up, at most 90 days after that email.",
          "**Backups** roll over and are gone within 30 days of a deletion.",
        ),
      ],
    },
    {
      id: "rights",
      icon: "people",
      title: "Your rights",
      blocks: [
        p("Wherever you live, you can ask us to show you, correct, export or delete your personal data, or to stop using it for a purpose you object to. Most of this you can do yourself in **Settings → Account**. For anything else, write to " + LEGAL_EMAIL + " and we will answer within 30 days."),
        p("If you are in the EU, the UK or another country with a data protection authority, you can also complain to that authority. We would be grateful for the chance to fix things first."),
      ],
    },
    {
      id: "security",
      icon: "lock",
      title: "Security",
      blocks: [
        list(
          "All traffic is encrypted (HTTPS), with strict transport security on logbeam.io.",
          "Passwords are hashed; payment provider and storage secrets are encrypted at rest.",
          "Each part of LogBeam has its own database login with only the rights it needs.",
          "Sign-in, sign-up and email sending are rate limited, and sign-up has a bot check.",
        ),
        p("If a breach ever affects your data, we will tell you without undue delay, and within 72 hours of learning of it where the law requires."),
      ],
    },
    {
      id: "children",
      icon: "shield",
      title: "Children",
      blocks: [p("LogBeam Cloud is a tool for businesses and is not meant for anyone under 16. We do not knowingly hold accounts for children.")],
    },
    {
      id: "changes",
      icon: "note",
      title: "Changes and contact",
      blocks: [
        p("If we change this policy in a way that matters, we will email customers at least 14 days before it takes effect. The date at the top shows the latest version."),
        p("Questions or requests: " + LEGAL_EMAIL + "."),
      ],
    },
  ],
};

export const TERMS: LegalDoc = {
  path: "/terms",
  title: "Terms of Service",
  lead: "The agreement between you and LogBeam when you use LogBeam Cloud at logbeam.io.",
  summary: [
    { icon: "card", text: "Start with a free trial: add a card at checkout, and nothing is charged until it ends. Plans then renew monthly or yearly; cancel any time." },
    { icon: "file", text: "Your data stays yours. We only process it to run LogBeam for you." },
    { icon: "ban", text: "Don't use LogBeam to break the law, spy on people or send sensitive data." },
    SOURCE_PUBLIC
      ? { icon: "branch", text: "The code is open source (MIT). These terms cover the hosted service only." }
      : { icon: "mail", text: "If these terms change in a way that matters, we email you at least 14 days before." },
  ],
  sections: [
    {
      id: "agreement",
      icon: "file",
      title: "The agreement",
      blocks: [
        p("These terms are an agreement between you and LogBeam (\"we\", \"us\"). By creating an account or using LogBeam Cloud, you accept them. If you accept them for a company, you confirm that you may bind it, and \"you\" means that company."),
        p("Our [Privacy Policy](/privacy) explains how we handle personal data and is part of these terms."),
      ],
    },
    {
      id: "accounts",
      icon: "person",
      title: "Your account",
      blocks: [
        list(
          "You must be at least 16 and give us a real email address.",
          "Keep your password and access tokens safe. You are responsible for what happens in your workspace, including what your team members and connected AI assistants do there.",
          "Tell us at " + LEGAL_EMAIL + " straight away if you think someone else got into your account.",
        ),
      ],
    },
    {
      id: "plans",
      icon: "card",
      title: "Trial, plans and payment",
      blocks: [
        list(
          "**Trial.** A workspace gets one free trial, on the plan you choose at checkout. You enter a card to start it and nothing is charged during the trial. When it ends, the card is charged for that plan, which then renews monthly or yearly until you cancel. Cancel before the trial ends and you pay nothing. If you cancel, LogBeam stops recording new events when the trial ends, and your data is kept for the plan's retention period, so you can pick up where you left off.",
          "**Plans** are priced by the events your sites send each month, shown on the pricing page in your own currency where " + SELLER.name + " supports it, otherwise in US dollars. You are charged in the currency shown at checkout, and a subscription keeps that currency when you change plans. We email you at 80% and 100% of your plan; well past the limit, new events stop being recorded until you upgrade or the next month starts.",
          `**Payment.** ${SELLER.name} (${SELLER.legalName}) sells LogBeam plans to you as our merchant of record: it takes the payment, issues the invoice and handles sales tax or VAT. Its own terms apply to the payment.`,
          "**Renewal.** Plans renew automatically each month or year until you cancel. You can cancel or change plans any time from the Billing page; a cancellation takes effect at the end of the period you paid for.",
          "**Refunds.** Our [Refund and cancellation policy](/refunds) says when you get your money back, including a full refund of a plan's first charge if you ask within " + REFUND_WINDOW_DAYS + " days. Partly used renewal periods are otherwise not refunded, except where the law of your country gives you a right to one.",
          "**Price changes** apply from your next renewal, and we will email you at least 30 days before.",
        ),
      ],
    },
    {
      id: "your-data",
      icon: "inbox",
      title: "Your data",
      blocks: [
        p("You own the data your sites send to LogBeam. You give us permission to store and process it only to run the service for you: to show your reports, send your emails and alerts, and do what you ask through the API or a connected AI assistant. You can export it or delete it at any time."),
        p("You are responsible for having a lawful basis to measure your visitors, for telling them about it in your own privacy notice, and for asking their consent where your law requires it (for example if you use product mode or send personal details with events)."),
      ],
    },
    {
      id: "processing",
      icon: "shield",
      title: "Data processing terms",
      blocks: [
        p("Where LogBeam processes personal data of your visitors for you, we act as your processor, and these terms are our data processing agreement (GDPR Article 28):"),
        list(
          "We process that data only on your documented instructions, which are these terms and how you set up LogBeam.",
          "Everyone at LogBeam who can access it is bound to confidentiality.",
          "We protect it with the measures described in the Privacy Policy's Security section.",
          "We use the providers listed in the [Privacy Policy](/privacy#where), and will tell you before adding one, so you can object.",
          "We help you answer your visitors' requests (the privacy tools in Site settings do most of this) and with security and impact assessments where needed.",
          "We tell you without undue delay about a breach that affects your data.",
          "When you delete a site or your account, we delete the data as set out in the Privacy Policy.",
          "We give you the information you need to show compliance, and answer reasonable audit questions in writing.",
        ),
      ],
    },
    {
      id: "acceptable-use",
      icon: "ban",
      title: "Acceptable use",
      blocks: [
        p("You agree not to:"),
        list(
          "Install LogBeam on websites or apps you don't own or aren't allowed to measure.",
          "Send sensitive data in events or properties: card numbers, passwords, government ids, health data or other special categories of data.",
          "Use LogBeam to break any law, or to track people in ways they would not reasonably expect.",
          "Send fake traffic, try to get around plan limits, overload the service, or try to reach other customers' data.",
        ),
        p("If you do, we may block the traffic or suspend the workspace. We will tell you why, and give you a chance to fix it first unless the harm is serious or urgent."),
      ],
    },
    ...(SOURCE_PUBLIC
      ? [
          {
            id: "open-source",
            icon: "branch",
            title: "Open source",
            blocks: [
              p("LogBeam's code is published under the MIT License. You may run it yourself under that license; these terms do not apply to copies you run yourself, and we give no support or promises for them."),
            ],
          } satisfies LegalSection,
        ]
      : []),
    {
      id: "service",
      icon: "pulse",
      title: "The service",
      blocks: [
        p("We work to keep LogBeam Cloud fast and available, but we do not promise it will never be interrupted. We may improve, change or remove features; if we remove something important to your plan, we will tell you in advance."),
      ],
    },
    {
      id: "ending",
      icon: "trash",
      title: "Ending the agreement",
      blocks: [
        list(
          "You can stop any time by cancelling your plan and deleting your account in **Settings → Account**.",
          "We may suspend or close a workspace that has not paid, or that breaks these terms, after telling you (or at once for serious or urgent harm).",
          "After the account is deleted, its data is deleted as described in the Privacy Policy.",
        ),
      ],
    },
    {
      id: "liability",
      icon: "help",
      title: "Warranty and liability",
      blocks: [
        p("LogBeam Cloud is provided \"as is\". To the extent the law allows, we give no warranties beyond what these terms say, and we are not liable for indirect or consequential losses, or for lost profits or data."),
        p("To the extent the law allows, our total liability under these terms is limited to the amount you paid us in the 12 months before the claim. Nothing in these terms limits liability that cannot be limited by law, or your rights as a consumer where they apply."),
      ],
    },
    {
      id: "changes",
      icon: "note",
      title: "Changes, law and contact",
      blocks: [
        p("If we change these terms in a way that matters, we will email you at least 14 days before the change takes effect. Using LogBeam after that date means you accept the new terms; if you don't, you can cancel before then."),
        p("These terms are governed by the laws of the country where LogBeam's operator is established, without affecting any consumer protection your own country gives you. Questions: " + LEGAL_EMAIL + "."),
      ],
    },
  ],
};

const TRIAL_DAYS = DEFAULT_CATALOG.trial.days;

export const REFUNDS: LegalDoc = {
  path: "/refunds",
  title: "Refund and cancellation policy",
  lead: `How the free trial, cancelling, plan changes and refunds work for LogBeam plans, which ${SELLER.name} sells as our merchant of record.`,
  summary: [
    { icon: "card", text: `The ${TRIAL_DAYS}-day trial is free. Cancel before it ends and **nothing is charged**.` },
    { icon: "coin", text: `Not right for you? Ask within **${REFUND_WINDOW_DAYS} days** of a plan's first charge, or of a yearly renewal, and we refund it in full.` },
    { icon: "ban", text: "Cancel any time from the Billing page, no email needed. You keep your plan until the end of the period you paid for." },
    { icon: "mail", text: `Questions or a refund: write to ${SUPPORT_EMAIL} or use the [contact page](/contact). A person answers.` },
  ],
  sections: [
    {
      id: "who-sells",
      icon: "card",
      title: "Who sells LogBeam plans",
      blocks: [
        p(`LogBeam plans are sold by **${SELLER.name}** (${SELLER.legalName}), our merchant of record. ${SELLER.name} takes the payment, issues your invoice and handles sales tax or VAT, so your invoice names ${SELLER.name}. LogBeam decides refunds under this policy, and ${SELLER.name} sends the money back to you.`),
        p(`${SELLER.name}'s buyer terms also apply to the payment. Nothing in this policy takes away a right your country's consumer law gives you.`),
      ],
    },
    {
      id: "trial",
      icon: "clock",
      title: "The free trial",
      blocks: [
        list(
          `Every workspace gets one free trial of **${TRIAL_DAYS} days**, on the plan you choose, with every feature.`,
          "You add a card at checkout to start it. Nothing is charged during the trial.",
          "When the trial ends, the card is charged for the plan you chose, and the plan renews monthly or yearly from then on.",
          "Cancel on the Billing page before the trial ends and you are never charged. LogBeam stops recording new events when the trial ends, and your data is kept for the plan's retention period in case you come back.",
        ),
      ],
    },
    {
      id: "cancel",
      icon: "ban",
      title: "Cancelling",
      blocks: [
        list(
          "Open **Billing** in your workspace and press Cancel plan (Cancel trial during the trial). No email or call is needed.",
          "The plan stays active until the end of the month or year you already paid for, then ends. You are not charged again.",
          "Changed your mind? Resume the plan from the same page before that date and nothing changes.",
          "After the plan ends your data is kept for the plan's retention period (12, 24 or 48 months), then deleted. Delete it sooner from **Settings → Account**.",
        ),
      ],
    },
    {
      id: "refunds",
      icon: "coin",
      title: "Refunds",
      blocks: [
        p("You get a **full refund** when you ask within " + REFUND_WINDOW_DAYS + " days of:"),
        list(
          "**A plan's first charge**, including the charge at the end of your free trial. Once per workspace.",
          "**A yearly renewal**, if you forgot it was coming. The plan is cancelled with the refund.",
          "**A charge that was a mistake**: a double charge, a charge after you cancelled, or a billing error on our side. These are refunded whenever you tell us.",
        ),
        p("Monthly renewals and the unused part of a period are not refunded otherwise, because you can cancel any time before the next one. If LogBeam was down or broken for a long stretch of a period you paid for, tell us and we will make it right."),
        p("The refund is the full amount you paid, tax included. We do not keep a fee. Refunding a charge also ends the plan it paid for, unless we agree otherwise."),
      ],
    },
    {
      id: "changes",
      icon: "layers",
      title: "Changing plans",
      blocks: [
        list(
          "**Moving up** starts at once. You pay only the prorated difference for the rest of the current period.",
          "**Moving down** starts at your next renewal, so you keep what you paid for until then and nothing is refunded for it.",
          "During the free trial, changing plans costs nothing and keeps the same trial end date.",
        ),
      ],
    },
    {
      id: "how",
      icon: "mail",
      title: "How to ask for a refund",
      blocks: [
        p("Email " + SUPPORT_EMAIL + " from the address you sign in with, or send the form on the [contact page](/contact) with the topic Billing. Say which charge it is (the date or the invoice number from " + SELLER.name + "'s email). We answer within one business day."),
        p("Once approved, " + SELLER.name + " returns the money to the card or account you paid with. How long it takes to show up depends on your bank."),
        p("You can also write to " + SELLER.name + " at " + SELLER.supportEmail + " about any payment. Please talk to us or " + SELLER.name + " before disputing a charge with your bank: it is quicker for you, and you keep your right to a chargeback either way."),
      ],
    },
  ],
};

export const LEGAL_DOCS: readonly LegalDoc[] = [PRIVACY, TERMS, REFUNDS];

export { parseInline, type Inline } from "../inline-text";

/** "8 December 2026" for an ISO date, in UTC so it never shifts a day. */
export function formatLegalDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}
