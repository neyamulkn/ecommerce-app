// Size budget for the public storefront, run after `vite build` (see "build" in package.json).
// It adds up what a shopper's phone downloads before the first page shows: the storefront entry files and
// every file they import up front (lazy pages are not counted). If that grows past the limit the build fails
// and lists the biggest files, so a heavy import into the storefront is caught the day it is added.
// Raise a limit only on purpose, after checking that the extra weight really belongs on every page.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const BUILD_DIR = "public/build";
const LIMITS_KB = { js: 230, css: 48 }; // gzip, about 10% above the size on 2026-12-18
const ENTRIES = ["resources/js/frontend/main.jsx", "resources/js/frontend/assets/styles/storefront.css"];

const manifest = JSON.parse(readFileSync(join(BUILD_DIR, "manifest.json"), "utf8"));
const files = new Set();

const visit = (key) => {
    const chunk = manifest[key];
    if (!chunk || files.has(chunk.file)) return;
    files.add(chunk.file);
    (chunk.css || []).forEach((css) => files.add(css));
    (chunk.imports || []).forEach(visit);
};
ENTRIES.forEach(visit);

const sizes = [...files].map((file) => ({
    file,
    kind: file.endsWith(".css") ? "css" : "js",
    kb: gzipSync(readFileSync(join(BUILD_DIR, file))).length / 1024,
}));

let failed = false;
for (const kind of Object.keys(LIMITS_KB)) {
    const list = sizes.filter((item) => item.kind === kind).sort((a, b) => b.kb - a.kb);
    const total = list.reduce((sum, item) => sum + item.kb, 0);
    const over = total > LIMITS_KB[kind];
    failed ||= over;
    console.log(`Storefront first-load ${kind.toUpperCase()}: ${total.toFixed(1)} KB gzip (limit ${LIMITS_KB[kind]} KB)${over ? "  <-- OVER BUDGET" : ""}`);
    if (over) list.slice(0, 8).forEach((item) => console.log(`    ${item.kb.toFixed(1).padStart(7)} KB  ${item.file}`));
}

if (failed) {
    console.error("\nThe storefront got heavier than its budget. Lazy-load the new code (see RULES/FRONTEND_RULES.md, Storefront speed).");
    process.exit(1);
}
