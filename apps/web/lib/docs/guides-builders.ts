import { code, KEY_PLACEHOLDER, p, SCRIPT_SRC, SCRIPT_TAG, type DocBlock, type InstallGuide } from "./blocks";

/**
 * Install guides for hosted site builders, blogging platforms and tag managers: where each one lets you add a tag to
 * every page's <head>. Menu names were read from each platform's own help pages on 2026-12-11; re-check them there
 * before changing a step.
 */

/** Builders that change pages without a full reload: the script counts those as page views on its own. */
const NAVIGATION_NOTE = p(
  "If your site moves between pages without a full reload, those page changes are counted too: the script follows the browser's History API, so the tag only needs to load once.",
);

/** Sites served on a builder's own subdomain as well as your domain: the collector only takes allowed origins. */
const originNote = (example: string): DocBlock =>
  p(
    `LogBeam only accepts events from the origins listed in your site's settings. If people also reach the site on the platform's own address, such as \`${example}\`, add that origin too, or those visits are refused. See [Check that it works](/docs#check).`,
  );

export const BUILDER_GUIDES: readonly InstallGuide[] = [
  {
    slug: "wordpress",
    name: "WordPress",
    kind: "builder",
    mark: "wordpress",
    description: "Add privacy-friendly analytics to a WordPress site with a header code plugin or a few lines in a child theme. No cookies, under 2 KB.",
    lead: "Two ways in: a plugin that adds code to every page's head, which needs no theme edits, or a few lines of PHP in a child theme.",
    setup: [
      {
        id: "with-a-plugin",
        icon: "layers",
        title: "With a plugin",
        blocks: [
          p("Install a plugin that adds code to the `<head>` of every page. **WPCode** is a common free one: in your dashboard open **Plugins**, then **Add New**, search for WPCode and click **Install Now**, then **Activate**."),
          p("Open **Code Snippets**, then **Header & Footer**. Paste the tag into the **Header** box and click **Save Changes**."),
          code("Header box", SCRIPT_TAG),
          p("On WordPress.com, installing plugins needs a plan that allows them. WordPress on your own hosting has no such limit."),
        ],
      },
      {
        id: "in-your-theme",
        icon: "code",
        title: "In your theme",
        blocks: [
          p("If you prefer code, print the tag from your **child theme's** `functions.php`. A child theme keeps the change when the parent theme updates; editing the parent theme directly loses it on the next update."),
          code(
            "wp-content/themes/your-child-theme/functions.php",
            `add_action( 'wp_head', function () {
	echo '<script defer src="${SCRIPT_SRC}" data-key="${KEY_PLACEHOLDER}"></script>' . "\\n";
} );`,
          ),
        ],
      },
      {
        id: "caching-plugins",
        icon: "settings",
        title: "Caching and optimisation plugins",
        blocks: [
          p("The script reads its key from its own tag. If a caching or optimisation plugin combines JavaScript files into one bundle, exclude `cdn.logbeam.io` from combining, or the key is lost and nothing is sent. Purge the page cache after adding the tag, so cached pages pick it up."),
        ],
      },
    ],
  },
  {
    slug: "shopify",
    name: "Shopify",
    kind: "builder",
    mark: "shopify",
    description: "Add privacy-friendly analytics to a Shopify store by pasting one tag into your theme's theme.liquid. Counts every storefront page, no cookies.",
    lead: "The tag goes into your theme's main layout file, `theme.liquid`, which every storefront page uses.",
    setup: [
      {
        id: "add-the-tag",
        icon: "code",
        title: "Add the tag to theme.liquid",
        blocks: [
          {
            kind: "list",
            items: [
              "In your Shopify admin, open **Online Store**, then **Themes**.",
              "Next to your current theme, click the **...** button, then **Edit code**.",
              "Under **Layout**, open `theme.liquid`.",
              "Paste the tag on the line just before `</head>`, then click **Save**.",
            ],
          },
          code("layout/theme.liquid, before </head>", SCRIPT_TAG),
          p("The tag belongs to that theme. If you switch to another theme later, add it to the new theme's `theme.liquid` too."),
        ],
      },
      {
        id: "checkout",
        icon: "card",
        title: "Checkout pages",
        blocks: [
          p("Shopify's checkout and order status pages are run by Shopify, not by your theme, so the tag does not load there. Visits are counted on every storefront page up to the checkout."),
          originNote("https://your-store.myshopify.com"),
        ],
      },
    ],
  },
  {
    slug: "webflow",
    name: "Webflow",
    kind: "builder",
    mark: "webflow",
    description: "Add privacy-friendly analytics to a Webflow site from Site settings, Custom code, Head code. Publish once and every page is counted.",
    lead: "Webflow has a site-wide head code field. Anything in it is added to every page when you publish.",
    setup: [
      {
        id: "add-the-tag",
        icon: "code",
        title: "Add the tag to Head code",
        blocks: [
          {
            kind: "list",
            items: [
              "Open your site's **Site settings**, then the **Custom code** tab.",
              "Paste the tag into **Head code** and click **Save changes**.",
              "**Publish** the site. Custom code only goes live on the published site.",
            ],
          },
          code("Head code", SCRIPT_TAG),
          p("Webflow allows custom code on sites with a paid Site plan, or in a Core, Growth, Agency or Freelancer Workspace."),
          originNote("https://your-site.webflow.io"),
        ],
      },
    ],
  },
  {
    slug: "framer",
    name: "Framer",
    kind: "builder",
    mark: "framer",
    description: "Add privacy-friendly analytics to a Framer site with a custom code script in the head of every page. Page changes are counted automatically.",
    lead: "Framer lets you add scripts to every page from the site settings. Add the tag once, then publish.",
    setup: [
      {
        id: "add-the-tag",
        icon: "code",
        title: "Add the tag as custom code",
        blocks: [
          {
            kind: "list",
            items: [
              "Open the site settings (the gear icon at the top right), then **Custom Code**.",
              "Add a script, paste the tag and give it a name, such as LogBeam.",
              "Place it at the end of the `<head>` on all pages, and choose to run it **Once**: the script follows page changes by itself.",
              "Save, then **Publish** the site.",
            ],
          },
          code("Custom code, end of <head>", SCRIPT_TAG),
          NAVIGATION_NOTE,
          p("Custom code needs a paid Framer site plan."),
          originNote("https://your-site.framer.website"),
        ],
      },
    ],
  },
  {
    slug: "wix",
    name: "Wix",
    kind: "builder",
    mark: "wix",
    description: "Add privacy-friendly analytics to a Wix site from Settings, Custom Code: one tag in the head of all pages, loaded once per visit.",
    lead: "Wix adds your own code to every page from the site's Settings. It needs a published site with a connected domain.",
    setup: [
      {
        id: "add-the-tag",
        icon: "code",
        title: "Add the tag as custom code",
        blocks: [
          {
            kind: "list",
            items: [
              "In your site's dashboard, open **Settings**, then **Custom Code** in the **Development & integrations** section.",
              "Click **+ Add Custom Code** at the top right and paste the tag. Name it LogBeam.",
              "Under **Add Code to Pages**, choose **All pages**, and load the code once per visit rather than on each new page.",
              "Under **Place Code in**, choose **Head**, then click **Apply**.",
            ],
          },
          code("Custom code, Head", SCRIPT_TAG),
          NAVIGATION_NOTE,
          p("Wix only runs custom code on a published site with a connected domain, which needs a Premium plan. Custom code is tied to the domain: if you change domains, add it again."),
        ],
      },
    ],
  },
  {
    slug: "squarespace",
    name: "Squarespace",
    kind: "builder",
    mark: "squarespace",
    description: "Add privacy-friendly analytics to a Squarespace site with Code Injection: one tag in the site-wide Header field, no cookies.",
    lead: "Squarespace's Code Injection adds a tag to the `<head>` of every page on the site.",
    setup: [
      {
        id: "add-the-tag",
        icon: "code",
        title: "Add the tag with Code Injection",
        blocks: [
          {
            kind: "list",
            items: [
              "Open **Website**, then **Pages**. Scroll down to **Custom code** and click **Code injection**. On older dashboards it is under **Settings**, **Advanced**, **Code injection**.",
              "Paste the tag into the **Header** field and click **Save**.",
            ],
          },
          code("Code injection, Header", SCRIPT_TAG),
          p("Code injection is not part of Squarespace's entry-level plan: the site needs a plan that includes it."),
          NAVIGATION_NOTE,
        ],
      },
    ],
  },
  {
    slug: "ghost",
    name: "Ghost",
    kind: "builder",
    mark: "ghost",
    description: "Add privacy-friendly analytics to a Ghost publication with Code Injection, Site header. Counts every post and page, no cookies.",
    lead: "Ghost adds anything in its Site header box to the `<head>` of every page, after the theme's own tags.",
    setup: [
      {
        id: "add-the-tag",
        icon: "code",
        title: "Add the tag with Code Injection",
        blocks: [
          {
            kind: "list",
            items: ["In Ghost Admin, open **Settings**, then **Code injection**.", "Paste the tag into **Site header** and save."],
          },
          code("Code injection, Site header", SCRIPT_TAG),
          p("This works with any theme, and keeps working when you change themes, because Ghost adds it rather than the theme."),
        ],
      },
    ],
  },
  {
    slug: "google-tag-manager",
    name: "Google Tag Manager",
    title: "Add analytics with Google Tag Manager",
    kind: "builder",
    mark: "googletagmanager",
    description: "Add LogBeam to a site through Google Tag Manager with a Custom HTML tag on All Pages. Navigations are counted without extra triggers.",
    lead: "If your site already loads Google Tag Manager, LogBeam can go in as a Custom HTML tag. Adding the tag straight to the page is still the most reliable way.",
    setup: [
      {
        id: "add-the-tag",
        icon: "code",
        title: "Add a Custom HTML tag",
        blocks: [
          {
            kind: "list",
            items: [
              "In your container, open **Tags**, then **New**.",
              "Under **Tag Configuration**, choose **Custom HTML** and paste the code below.",
              "Under **Triggering**, choose **All Pages**.",
              "Save the tag, then **Submit** and **Publish** the container.",
            ],
          },
          code(
            "Custom HTML",
            `<script>
  (function () {
    var s = document.createElement("script");
    s.defer = true;
    s.src = "${SCRIPT_SRC}";
    s.setAttribute("data-key", "${KEY_PLACEHOLDER}");
    document.head.appendChild(s);
  })();
</script>`,
          ),
          p("The code builds the tag itself, so the key stays on it however the container adds the HTML. The script reads its key from its own tag."),
        ],
      },
      {
        id: "triggers",
        icon: "settings",
        title: "Triggers and ad blockers",
        blocks: [
          p("Fire the tag once per page load, on **All Pages** only. Do not add a **History Change** trigger: the script already counts client-side navigations, and loading it again would count them twice."),
          p("Many ad blockers block Google Tag Manager itself, and with it every tag inside. Visitors who block it are not counted, which is why adding the tag directly to your pages counts more people."),
        ],
      },
    ],
  },
];
