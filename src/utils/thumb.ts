import fs from "node:fs";
import path from "node:path";

/**
 * Returns the small WebP copy of a local image (made by scripts/make-thumbs.mjs),
 * or the original src when there is none (remote URLs, SVG/GIF, or thumbs not built yet).
 * Build-time only: call it from .astro frontmatter and pass the result down as a prop.
 */
export default function thumb(src: string | null | undefined, width: 480 | 960 = 480): string | null {
  if (!src) return null;
  if (/^(https?:)?\/\//.test(src) || !src.startsWith("/")) return src;
  const clean = decodeURI(src.split("?")[0]);
  if (!/\.(jpe?g|png|webp)$/i.test(clean)) return src;
  const key = clean.replace(/^\//, "").replace(/\.[^.]+$/, "").replace(/[\\/]/g, "__") + ".webp";
  const file = path.join(process.cwd(), "public", "_thumbs", String(width), key);
  return fs.existsSync(file) ? `/_thumbs/${width}/${encodeURIComponent(key)}` : src;
}
