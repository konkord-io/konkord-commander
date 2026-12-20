import type { SidebarsConfig } from "@docusaurus/plugin-content-docs";

const sidebars: SidebarsConfig = {
  docs: [
    "index",
    "using-the-palette",
    "search",
    "favorites",
    {
      type: "category",
      label: "Commands",
      collapsed: false,
      link: { type: "doc", id: "commands" },
      items: ["github", "custom-sources"],
    },
    "settings",
    "shortcuts",
    "privacy",
    {
      type: "category",
      label: "Development",
      items: ["development/building", "development/how-it-works", "development/adding-a-command-type", "development/releasing"],
    },
  ],
};

export default sidebars;
