import rehypeKeys from "./src/rehype-keys";
import type * as Preset from "@docusaurus/preset-classic";
import type { Config, Plugin } from "@docusaurus/types";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { themes as prismThemes } from "prism-react-renderer";

const REPO = "https://github.com/konkord-io/konkord-commander";
const VERSION: string = JSON.parse(readFileSync(new URL("./.live-version.json", import.meta.url), "utf8")).version;
const FAVICON_SRC = fileURLToPath(new URL("../src/shared/favicon.ts", import.meta.url));
const FAVICON_DEMO = fileURLToPath(new URL("./src/components/HeroDemo/real/favicon.ts", import.meta.url));

/**
 * Lets the front page run the extension's own palette and background code:
 * imports ending in ?inline (the palette stylesheet as text, the logo as a
 * data URL) load the way Vite loads them for the extension, and the
 * extension's favicon helper, which needs the extension's favicon service,
 * is swapped for the demo's coloured icons.
 */
function extensionCode(): Plugin {
  return {
    name: "konkord-extension-code",
    configureWebpack(config) {
      for (const rule of config.module?.rules ?? []) {
        if (rule && typeof rule === "object" && rule.test instanceof RegExp && (rule.test.test("a.css") || rule.test.test("a.png"))) {
          rule.resourceQuery = { not: [/inline/] };
        }
      }
      return {
        module: {
          rules: [
            { test: /\.css$/, resourceQuery: /inline/, type: "asset/source" },
            { test: /\.png$/, resourceQuery: /inline/, type: "asset/inline" },
          ],
        },
        resolve: {
          plugins: [
            {
              apply(resolver: any) {
                const target = resolver.ensureHook("resolved");
                resolver.getHook("resolved").tapAsync("KonkordFavicon", (request: any, ctx: any, done: any) => {
                  if (request.path !== FAVICON_SRC) return done();
                  resolver.doResolve(target, { ...request, path: FAVICON_DEMO }, "demo favicon", ctx, done);
                });
              },
            },
          ],
        },
      };
    },
  };
}

const STORE_URL = "https://chromewebstore.google.com/detail/konkord-commander/hgagoalnpidlmhjikbblhbaoenmllnjf";

const config: Config = {
  title: "Konkord Commander",
  tagline: "A keyboard-first command palette for Chrome, Edge and other Chromium browsers",
  favicon: "img/favicon.png",
  url: "https://commander.konkord.io",
  baseUrl: "/",
  organizationName: "konkord-io",
  projectName: "konkord-commander",
  trailingSlash: false,
  onBrokenLinks: "throw",
  markdown: { format: "detect", hooks: { onBrokenMarkdownLinks: "throw" } },
  i18n: { defaultLocale: "en", locales: ["en"] },
  customFields: { storeUrl: STORE_URL, version: VERSION },
  presets: [
    [
      "classic",
      {
        docs: {
          sidebarPath: "./sidebars.ts",
          rehypePlugins: [rehypeKeys],
        },
        blog: false,
        theme: { customCss: "./src/css/custom.css" },
      } satisfies Preset.Options,
    ],
  ],
  plugins: [extensionCode],
  themes: [
    [
      "@easyops-cn/docusaurus-search-local",
      {
        hashed: true,
        indexBlog: false,
        docsRouteBasePath: "/docs",
        highlightSearchTermsOnTargetPage: true,
        explicitSearchResultPath: true,
        searchBarShortcutHint: true,
        searchResultLimits: 8,
      },
    ],
  ],
  themeConfig: {
    image: "img/social-card.png",
    colorMode: { defaultMode: "dark", disableSwitch: true, respectPrefersColorScheme: false },
    navbar: {
      title: "Konkord Commander",
      logo: { alt: "Konkord Commander", src: "img/logo.png" },
      items: [
        { type: "docSidebar", sidebarId: "docs", position: "left", label: "Documentation" },
        { href: REPO, label: "GitHub", position: "right" },
        { type: "search", position: "right" },
      ],
    },
    footer: {
      style: "dark",
      links: [
        {
          title: "Docs",
          items: [
            { label: "Getting started", to: "/docs/" },
            { label: "Commands", to: "/docs/commands" },
            { label: "Keyboard shortcuts", to: "/docs/shortcuts" },
          ],
        },
        {
          title: "Project",
          items: [
            { label: "Changelog", to: "/changelog" },
            { label: "GitHub", href: REPO },
            { label: "Privacy and security", to: "/docs/privacy" },
            { label: "MIT License", href: `${REPO}/blob/main/LICENSE` },
          ],
        },
      ],
      copyright: `© ${new Date().getFullYear()} Jakob Vad Nielsen and contributors`,
    },
    prism: { theme: prismThemes.vsDark, darkTheme: prismThemes.vsDark, additionalLanguages: ["json", "http", "bash"] },
  } satisfies Preset.ThemeConfig,
};

export default config;
