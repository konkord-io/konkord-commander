import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const source = join(root, "branding", "logo.png");
const outDir = join(root, "public", "icons");
const EDGE_TO_EDGE = [16, 32, 48];
const STORE_SIZE = 128;
const STORE_ARTWORK = 96;
const ABOUT_LOGO = 96;

/**
 * Runs ImageMagick with the given arguments, stopping with a hint when it
 * is not installed.
 */
function magick(args) {
  try {
    execFileSync("magick", args, { stdio: "inherit" });
  } catch (err) {
    if (err.code === "ENOENT") {
      console.error("[icons] ImageMagick is needed: brew install imagemagick");
      process.exit(1);
    }
    throw err;
  }
}

/**
 * Writes a toolbar-size icon: the logo trimmed of its transparent margin
 * and scaled to fill the whole square, so it stays legible when small.
 */
function edgeToEdge(size) {
  magick([source, "-trim", "+repage", "-filter", "Lanczos", "-resize", `${size}x${size}`, "-strip", join(outDir, `icon-${size}.png`)]);
}

/**
 * Writes the 128px store icon the way the Chrome Web Store asks: the logo
 * at 96×96 centred on a transparent 128×128 square.
 */
function storeIcon() {
  magick([
    source, "-trim", "+repage", "-filter", "Lanczos", "-resize", `${STORE_ARTWORK}x${STORE_ARTWORK}`,
    "-background", "none", "-gravity", "center", "-extent", `${STORE_SIZE}x${STORE_SIZE}`,
    "-strip", join(outDir, `icon-${STORE_SIZE}.png`),
  ]);
}

/**
 * Writes the logo the /about card shows, edge to edge at twice its 48px
 * display size so it stays sharp on high-density screens. It is bundled
 * into the palette, so pages never load extension files for it.
 */
function aboutLogo() {
  magick([source, "-trim", "+repage", "-filter", "Lanczos", "-resize", `${ABOUT_LOGO}x${ABOUT_LOGO}`, "-strip", join(root, "src", "ui", "logo.png")]);
}

mkdirSync(outDir, { recursive: true });
for (const size of EDGE_TO_EDGE) edgeToEdge(size);
storeIcon();
aboutLogo();
console.log(`[icons] wrote ${[...EDGE_TO_EDGE, STORE_SIZE].map((s) => `icon-${s}.png`).join(", ")} to public/icons and logo.png to src/ui`);
