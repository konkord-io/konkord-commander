import type * as Preset from "@docusaurus/preset-classic";
import type { Config } from "@docusaurus/types";
import { readFileSync } from "node:fs";
import { themes as prismThemes } from "prism-react-renderer";

const REPO = "https://github.com/konkord-io/konkord-commander";
const VERSION: string = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")).version;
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
          editUrl: `${REPO}/edit/main/website/`,
        },
        blog: false,
        theme: { customCss: "./src/css/custom.css" },
      } satisfies Preset.Options,
    ],
  ],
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
        { type: "docSidebar", sidebarId: "docs", position: "left", label: "Docs" },
        { type: "search", position: "right" },
        { to: "/changelog", label: "Changelog", position: "right" },
        { href: REPO, label: "GitHub", position: "right" },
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
