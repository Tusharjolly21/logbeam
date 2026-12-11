import { code, KEY_PLACEHOLDER, p, SCRIPT_SRC, SCRIPT_TAG, TS_GLOBAL, type InstallGuide } from "./blocks";

/**
 * Install guides for frameworks beyond the eight the landing page names: other JavaScript frameworks, static site
 * generators and server-rendered web frameworks.
 */

/** Development servers need no guard: their origins are refused unless added to the site's settings. */
const LOCAL_NOTE = p(
  "Visits from your development server are not counted: LogBeam only accepts the origins listed in your site's settings. Add `http://localhost` with its port there while you test.",
);

export const MORE_FRAMEWORK_GUIDES: readonly InstallGuide[] = [
  {
    slug: "react-router",
    name: "React Router",
    kind: "framework",
    mark: "reactrouter",
    description: "Add LogBeam analytics to a React Router v7 app in framework mode, formerly Remix, from the root layout. Route changes are counted automatically.",
    lead: "For React Router v7 in framework mode, which is what Remix became. The root layout renders the `<head>` of every page. Using React Router only for routing in a Vite app? See the [React guide](/docs/install/react).",
    setup: [
      {
        id: "add-the-tag",
        icon: "code",
        title: "Add the tag to app/root.tsx",
        blocks: [
          code(
            "app/root.tsx",
            `import { Links, Meta, Scripts, ScrollRestoration } from "react-router";

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
        <script defer src="${SCRIPT_SRC}" data-key="${KEY_PLACEHOLDER}" />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}`,
          ),
          p("Navigations with `<Link>` and `navigate` are recorded as page views automatically. On Remix v2 the file is the same, with imports from `@remix-run/react`."),
        ],
      },
      {
        id: "typescript",
        icon: "settings",
        title: "Calling it from TypeScript",
        blocks: [
          code("app/logbeam.d.ts", TS_GLOBAL),
          code("Any component", `window.logbeam?.("track", "signup_completed", { plan: "pro" });`),
          p("Loaders and actions run on the server, where there is no `window`. Track an outcome in the browser once the action's response comes back."),
        ],
      },
    ],
  },
  {
    slug: "gatsby",
    name: "Gatsby",
    kind: "framework",
    mark: "gatsby",
    description: "Add LogBeam analytics to a Gatsby site with onRenderBody in gatsby-ssr. Every page is counted, including navigations between pages.",
    lead: "Gatsby builds the `<head>` of every page on the server. `gatsby-ssr` lets you add the tag to all of them.",
    setup: [
      {
        id: "add-the-tag",
        icon: "code",
        title: "Add the tag in gatsby-ssr",
        blocks: [
          code(
            "gatsby-ssr.js",
            `import * as React from "react";

export const onRenderBody = ({ setHeadComponents }) => {
  setHeadComponents([
    <script key="logbeam" defer src="${SCRIPT_SRC}" data-key="${KEY_PLACEHOLDER}" />,
  ]);
};`,
          ),
          p("Restart `gatsby develop` after creating the file, because Gatsby reads `gatsby-ssr` at start-up."),
          p("Navigations with Gatsby's `<Link>` are recorded as page views automatically."),
        ],
      },
    ],
  },
  {
    slug: "angular",
    name: "Angular",
    kind: "framework",
    mark: "angular",
    description: "Add LogBeam analytics to an Angular app with one tag in src/index.html. Navigations with the Angular Router are counted automatically.",
    lead: "An Angular app serves one HTML file, `src/index.html`. The tag goes in its `<head>`.",
    setup: [
      {
        id: "add-the-tag",
        icon: "code",
        title: "Add the tag to src/index.html",
        blocks: [
          code("src/index.html", `<head>\n  <!-- your other tags -->\n  ${SCRIPT_TAG}\n</head>`),
          p("Navigations with `routerLink` and `Router.navigate` are recorded as page views automatically."),
        ],
      },
      {
        id: "typescript",
        icon: "settings",
        title: "Calling it from TypeScript",
        blocks: [
          code("src/logbeam.d.ts", TS_GLOBAL),
          code("Any component", `window.logbeam?.("track", "signup_completed", { plan: "pro" });`),
          p("With server-side rendering, call it only in the browser, for example from an event handler: `window` does not exist while the page renders on the server."),
        ],
      },
    ],
  },
  {
    slug: "docusaurus",
    name: "Docusaurus",
    kind: "framework",
    mark: "docusaurus",
    description: "Add privacy-friendly analytics to a Docusaurus documentation site with the scripts option in docusaurus.config. Page changes are counted.",
    lead: "Docusaurus adds the scripts listed in its config to the `<head>` of every page.",
    setup: [
      {
        id: "add-the-tag",
        icon: "code",
        title: "Add the script in docusaurus.config",
        blocks: [
          code(
            "docusaurus.config.js",
            `export default {
  // ...your other settings
  scripts: [{ src: "${SCRIPT_SRC}", defer: true, "data-key": "${KEY_PLACEHOLDER}" }],
};`,
          ),
          p("Docusaurus changes pages in the browser without a full reload. Those navigations are recorded as page views automatically."),
        ],
      },
    ],
  },
  {
    slug: "hugo",
    name: "Hugo",
    kind: "framework",
    mark: "hugo",
    description: "Add privacy-friendly analytics to a Hugo site from the template that writes the head, loaded only in production builds.",
    lead: "Add the tag to the template that writes your site's `<head>`, and load it only when Hugo builds for production.",
    setup: [
      {
        id: "add-the-tag",
        icon: "code",
        title: "Add the tag to your head template",
        blocks: [
          code(
            "Your head template",
            `{{ if hugo.IsProduction }}
  ${SCRIPT_TAG}
{{ end }}`,
          ),
          p("`hugo` builds for production, so the tag is included. `hugo server` runs in development, so it is left out."),
          p("Themes write the `<head>` in their base template or in a head partial. Many themes have a partial meant for extra head tags: check your theme's README. Otherwise, copy the theme's file to the same path in your site's own `layouts` folder and add the tag there. Hugo uses your copy instead of the theme's, and theme updates no longer overwrite it."),
        ],
      },
    ],
  },
  {
    slug: "jekyll",
    name: "Jekyll",
    kind: "framework",
    mark: "jekyll",
    description: "Add privacy-friendly analytics to a Jekyll site from the head include, loaded only in production builds. One tag, no cookies, no plugin.",
    lead: "Add the tag to the include that writes your site's `<head>`, and load it only in production builds. Works the same on GitHub Pages.",
    setup: [
      {
        id: "add-the-tag",
        icon: "code",
        title: "Add the tag to your head include",
        blocks: [
          code(
            "_includes/head.html",
            `{% if jekyll.environment == "production" %}
  ${SCRIPT_TAG}
{% endif %}`,
          ),
          p("Build with `JEKYLL_ENV=production jekyll build` to include it. GitHub Pages builds in production, so it is included there too."),
          p("With a gem-based theme such as Minima, the head include lives inside the theme. Copy it into your site's `_includes` folder (`bundle info --path minima` shows where the theme is) and add the tag to your copy. Jekyll uses your copy instead of the theme's."),
        ],
      },
    ],
  },
  {
    slug: "eleventy",
    name: "Eleventy",
    kind: "framework",
    mark: "eleventy",
    description: "Add privacy-friendly analytics to an Eleventy (11ty) site from your base layout. One tag, no cookies, no build plugin.",
    lead: "Eleventy pages share a base layout. Add the tag to its `<head>`.",
    setup: [
      {
        id: "add-the-tag",
        icon: "code",
        title: "Add the tag to your base layout",
        blocks: [
          code(
            "_includes/base.njk",
            `<!doctype html>
<html lang="en">
  <head>
    <!-- your other tags -->
    ${SCRIPT_TAG}
  </head>
  <body>
    {{ content | safe }}
  </body>
</html>`,
          ),
          p("Your layout may have another name or template language; the tag is the same in any of them."),
          LOCAL_NOTE,
        ],
      },
    ],
  },
  {
    slug: "laravel",
    name: "Laravel",
    kind: "framework",
    mark: "laravel",
    description: "Add privacy-friendly analytics to a Laravel app from your Blade layout, loaded only in production. Works with Inertia and Livewire.",
    lead: "Add the tag to the Blade layout your pages extend, inside `@production` so it only loads in production.",
    setup: [
      {
        id: "add-the-tag",
        icon: "code",
        title: "Add the tag to your layout",
        blocks: [
          code(
            "resources/views/layouts/app.blade.php",
            `<head>
    <!-- your other tags -->
    @production
        ${SCRIPT_TAG}
    @endproduction
</head>`,
          ),
          p("With Inertia, put it in the root template (`resources/views/app.blade.php` by default). Inertia page visits and Livewire's `wire:navigate` change pages through the History API, so they are recorded as page views automatically."),
        ],
      },
    ],
  },
  {
    slug: "django",
    name: "Django",
    kind: "framework",
    mark: "django",
    description: "Add privacy-friendly analytics to a Django site from your base template. Every page that extends it is counted, no cookies.",
    lead: "Add the tag to the base template your other templates extend.",
    setup: [
      {
        id: "add-the-tag",
        icon: "code",
        title: "Add the tag to your base template",
        blocks: [
          code(
            "templates/base.html",
            `<head>
  <!-- your other tags -->
  ${SCRIPT_TAG}
  {% block head %}{% endblock %}
</head>`,
          ),
          p("Pages that do not extend the base template, such as the admin, are not counted."),
          LOCAL_NOTE,
        ],
      },
    ],
  },
  {
    slug: "rails",
    name: "Ruby on Rails",
    kind: "framework",
    mark: "rails",
    description: "Add privacy-friendly analytics to a Ruby on Rails app from the application layout. Turbo navigations are counted automatically.",
    lead: "Add the tag to `application.html.erb`, which wraps every page, and load it only in production.",
    setup: [
      {
        id: "add-the-tag",
        icon: "code",
        title: "Add the tag to your layout",
        blocks: [
          code(
            "app/views/layouts/application.html.erb",
            `<head>
  <!-- your other tags -->
  <% if Rails.env.production? %>
    ${SCRIPT_TAG}
  <% end %>
</head>`,
          ),
          p("Turbo Drive changes pages through the History API, so each visit is recorded as a page view. The tag stays in the `<head>` and is not run again."),
        ],
      },
      {
        id: "content-security-policy",
        icon: "shield",
        title: "Content Security Policy",
        blocks: [
          p("If your app sets a Content Security Policy, allow the script and the address it sends to:"),
          code(
            "config/initializers/content_security_policy.rb",
            `Rails.application.configure do
  config.content_security_policy do |policy|
    # ...your other rules
    policy.script_src  :self, "https://cdn.logbeam.io"
    policy.connect_src :self, "https://collect.logbeam.io"
  end
end`,
          ),
        ],
      },
    ],
  },
];
