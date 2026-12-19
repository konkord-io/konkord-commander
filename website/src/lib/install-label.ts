import { useEffect, useState } from "react";

/** The parts of `navigator` the install label looks at. */
export interface BrowserInfo {
  userAgent: string;
  brands?: string[];
  isBrave?: boolean;
}

/**
 * Picks the install button's text for the visitor's browser. Every browser
 * installs from the same Chrome Web Store page; Edge, Brave and Opera are
 * named because they say who they are, browsers that present themselves as
 * Chrome (such as Vivaldi and Arc) get "Add to Chrome", and Firefox or
 * Safari get "Get it for Chrome" since they can't install it.
 */
export function installLabel(info: BrowserInfo): string {
  const brands = info.brands ?? [];
  const ua = info.userAgent;
  if (brands.includes("Microsoft Edge") || /\bEdg\//.test(ua)) return "Add to Edge";
  if (brands.includes("Opera") || /\bOPR\//.test(ua)) return "Add to Opera";
  if (info.isBrave) return "Add to Brave";
  if (/\bFirefox\//.test(ua) || (/\bSafari\//.test(ua) && !/\b(Chrome|Chromium|CriOS)\//.test(ua))) return "Get it for Chrome";
  return "Add to Chrome";
}

/**
 * Returns the install button's text: "Add to Chrome" while the page is
 * built and on first paint, then the visitor's own browser once it runs in
 * the browser.
 */
export function useInstallLabel(): string {
  const [label, setLabel] = useState("Add to Chrome");
  useEffect(() => {
    const nav = navigator as Navigator & { userAgentData?: { brands?: { brand: string }[] }; brave?: unknown };
    setLabel(installLabel({ userAgent: nav.userAgent, brands: nav.userAgentData?.brands?.map((b) => b.brand), isBrave: Boolean(nav.brave) }));
  }, []);
  return label;
}
