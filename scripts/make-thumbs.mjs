// Builds small WebP copies of every article's first image so phones don't download the full-size originals.
// Output: public/_thumbs/<width>/<path-with-__>.webp   (git-ignored, rebuilt on every `npm run build`)
// Used at build time by src/utils/thumb.ts, which falls back to the original if a thumb is missing.
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = process.cwd();
const PUBLIC = path.join(ROOT, "public");
const BLOG = path.join(ROOT, "src", "content", "blog");
const OUT = path.join(PUBLIC, "_thumbs");
const WIDTHS = [480, 960];
const RASTER = /\.(jpe?g|png|webp)$/i;

// Same rules as src/utils/getFirstImage.ts
function firstImage(body) {
  const md = body.match(/!\[[^\]]*\]\(([^)]+)\)/);
  const html = body.match(/<img[^>]+src=["']([^"']+)["']/i);
  let url = (md && md[1]) || (html && html[1]);
  if (!url) return null;
  url = url.trim();
  if (url.startsWith("<") && url.endsWith(">")) url = url.slice(1, -1).trim();
  return url.replace(/^@assets\//, "/assets/");
}

const files = fs.readdirSync(BLOG).filter(f => /\.mdx?$/.test(f));
const wanted = new Set();
for (const f of files) {
  const src = firstImage(fs.readFileSync(path.join(BLOG, f), "utf8"));
  if (!src || /^(https?:)?\/\//.test(src) || !RASTER.test(src)) continue;
  wanted.add(decodeURI(src.split("?")[0]));
}

let made = 0, skipped = 0, missing = 0;
for (const rel of wanted) {
  const abs = path.join(PUBLIC, rel);
  if (!fs.existsSync(abs)) { missing++; continue; }
  const key = rel.replace(/^\//, "").replace(/\.[^.]+$/, "").replace(/[\\/]/g, "__") + ".webp";
  for (const w of WIDTHS) {
    const out = path.join(OUT, String(w), key);
    if (fs.existsSync(out) && fs.statSync(out).mtimeMs >= fs.statSync(abs).mtimeMs) { skipped++; continue; }
    fs.mkdirSync(path.dirname(out), { recursive: true });
    try {
      await sharp(abs, { failOn: "none" })
        .rotate()
        .resize({ width: w, withoutEnlargement: true })
        .webp({ quality: 72 })
        .toFile(out);
      made++;
    } catch (e) {
      console.warn(`[thumbs] skipped ${rel}: ${e.message}`);
    }
  }
}
console.log(`[thumbs] ${made} created, ${skipped} up to date, ${missing} source files not found`);
