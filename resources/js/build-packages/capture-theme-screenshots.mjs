/**
 * Captures a theme's page screenshots for the admin theme gallery and the store:
 *
 *   npm run theme:screenshots                         the active theme, on APP_URL
 *   npm run theme:screenshots Atlastrip               a theme by name (also --theme=Atlastrip, with or without "--")
 *   npm run theme:screenshots Atlastrip --pages=home,tours   just those pages (--base=http://site.test for another site)
 *
 * The theme does not have to be active: the script opens the theme's signed preview link (php artisan
 * theme:preview-url), so the site shows that theme only to this headless browser; the preview bar is hidden.
 *
 * Pages come from theme.json "screenshots": [{ "name": "home", "label": "Home", "path": "/" }]. A path ending in
 * "/*" opens the list page and follows its first details link ("/tours/*" -> the first "/tours/<slug>"). Without
 * a list, the home page and the main pages linked from its menu are captured. It writes, per page:
 *   screenshots/NN-name.webp        the full page (1440px wide)
 *   screenshots/thumbs/NN-name.webp the first screen, small (card cover and gallery thumbnails)
 * Uses the Chrome or Edge already installed (no npm package).
 *
 * Only the captured pages' files are replaced; anything else in screenshots/ (e.g. a cover designed by hand) is
 * kept. A page with "manual": true is never captured, and --pages=home,tours recaptures just those pages.
 */
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const WIDTH = 1440;
const SCREEN = 900;
const MAX_HEIGHT = 9000;
const PORT = 9333;
const MENU_PAGES = 8;
const IMAGE = /\.(webp|png|jpe?g)$/;

// "--theme=X" after "--", or "--theme=X" without it (npm then passes it as npm_config_theme), or just "X".
const cli = process.argv.slice(2);
const flags = Object.fromEntries(cli.filter((arg) => arg.startsWith("--")).map((arg) => arg.replace(/^--/, "").split("=")));
const option = (name) => flags[name] ?? process.env[`npm_config_${name}`] ?? null;
const appUrl = () => {
    const env = fs.existsSync(path.join(projectRoot, ".env")) ? fs.readFileSync(path.join(projectRoot, ".env"), "utf8") : "";
    return env.match(/^APP_URL=["']?([^"'\r\n]+)/m)?.[1] ?? "http://localhost";
};
const artisan = (...params) => execFileSync("php", ["artisan", ...params], { cwd: projectRoot, encoding: "utf8" }).trim();

const base = (option("base") || appUrl()).replace(/\/$/, "");
// "pages", not "only": npm keeps --only for itself when it is written without "--".
const pageList = option("pages") || flags.only || null;
const only = pageList ? new Set(String(pageList).split(",").map((name) => name.trim()).filter(Boolean)) : null;
let themeKey = option("theme") || cli.find((arg) => !arg.startsWith("--")) || null;

if (!themeKey) {
    themeKey = artisan("theme:preview-url", "--active");
    if (themeKey === "default") {
        console.error("The default theme has no folder to save screenshots in. Name a theme: npm run theme:screenshots <ThemeKey>");
        process.exit(1);
    }
}

let previewUrl;
try {
    previewUrl = artisan("theme:preview-url", themeKey);
} catch (error) {
    console.error(String(error.stdout || error.message).trim());
    process.exit(1);
}
themeKey = decodeURIComponent(new URL(previewUrl).pathname.split("/").pop());

const themePath = path.join(projectRoot, "resources/js/themes", themeKey);
const manifest = JSON.parse(fs.readFileSync(path.join(themePath, "theme.json"), "utf8"));
const browserPath = [
    process.env.CHROME_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
].find((candidate) => candidate && fs.existsSync(candidate));

if (!browserPath) {
    console.error("Chrome or Edge was not found. Set CHROME_PATH.");
    process.exit(1);
}

console.log(`Theme ${themeKey} on ${base}${only ? ` (only ${[...only].join(", ")})` : ""}`);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "gofly-shots-"));
const browser = spawn(browserPath, [
    "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run", "--mute-audio",
    `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, "about:blank",
], { stdio: "ignore" });

/** A minimal DevTools client: send(method, params) and wait for one event. */
async function connect() {
    for (let attempt = 0; attempt < 50; attempt++) {
        try {
            const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
            const socket = new WebSocket(target.webSocketDebuggerUrl);
            await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
            let id = 0;
            const pending = new Map();
            const listeners = [];
            socket.onmessage = ({ data }) => {
                const message = JSON.parse(data);
                if (message.id && pending.has(message.id)) {
                    const { resolve, reject } = pending.get(message.id);
                    pending.delete(message.id);
                    message.error ? reject(new Error(message.error.message)) : resolve(message.result);
                } else if (message.method) {
                    listeners.filter((listener) => listener.method === message.method).forEach((listener) => listener.resolve(message.params));
                }
            };
            const send = (method, params = {}) => new Promise((resolve, reject) => {
                pending.set(++id, { resolve, reject });
                socket.send(JSON.stringify({ id, method, params }));
            });
            const once = (method, timeout = 30000) => new Promise((resolve) => {
                const listener = { method, resolve: (params) => { listeners.splice(listeners.indexOf(listener), 1); resolve(params); } };
                listeners.push(listener);
                setTimeout(() => resolve(null), timeout);
            });
            return { send, once, close: () => socket.close() };
        } catch {
            await sleep(200);
        }
    }
    throw new Error("Could not connect to the browser.");
}

const evaluate = async (client, expression) =>
    (await client.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result?.value;

// Loading placeholders: the app's page and section skeletons, theme card skeletons and lists still fetching.
const LOADING = `[role="status"][aria-label^="Loading"], [aria-busy="true"], [class*="animate-pulse"]`;

/** Waits until the page shows no loading placeholder (up to `timeout`); false when one is still showing. */
const waitForContent = (client, timeout = 30000) => evaluate(client, `(async () => {
    const loading = () => [...document.querySelectorAll(${JSON.stringify(LOADING)})].some((el) => el.getClientRects().length);
    const until = Date.now() + ${timeout};
    let settled = 0;
    // Settled twice in a row: a list can swap its page skeleton for its card skeletons in between.
    while (Date.now() < until && settled < 2) {
        settled = loading() ? 0 : settled + 1;
        await new Promise((r) => setTimeout(r, 400));
    }
    return settled >= 2;
})()`);

async function open(client, url) {
    const loaded = client.once("Page.loadEventFired");
    await client.send("Page.navigate", { url });
    await loaded;
    await sleep(1000);
    return waitForContent(client);
}

/** Without a theme.json list: the home page and the main pages its menu links to. */
async function menuPages(client) {
    const links = await evaluate(client, `[...document.querySelectorAll('header a[href], nav a[href]')]
        .map((a) => ({ href: a.getAttribute('href'), label: a.textContent.trim() }))
        .filter((link) => link.href.startsWith('/') && !link.href.startsWith('//') && link.href !== '/' && link.label)`);
    const seen = new Set();
    const pages = [{ name: "home", label: "Home", path: "/" }];

    for (const link of links || []) {
        const pathname = link.href.split(/[?#]/)[0].replace(/\/$/, "");
        const name = pathname.replace(/^\//, "").replace(/[^a-z0-9]+/gi, "-").toLowerCase();
        if (!name || seen.has(pathname) || pages.length > MENU_PAGES) continue;
        seen.add(pathname);
        pages.push({ name, label: link.label, path: pathname, fromMenu: true });
    }

    return pages;
}

async function capture() {
    const client = await connect();
    await client.send("Page.enable");
    await client.send("Emulation.setDeviceMetricsOverride", { width: WIDTH, height: SCREEN, deviceScaleFactor: 1, mobile: false });

    // The preview link sets this browser's preview cookie and opens the home page in that theme.
    await open(client, previewUrl);

    const pages = manifest.screenshots || (await menuPages(client));
    const outDir = path.join(themePath, "screenshots");
    fs.mkdirSync(path.join(outDir, "thumbs"), { recursive: true });

    for (const [index, page] of pages.entries()) {
        if (only && !only.has(page.name)) continue;

        if (page.manual) {
            console.log(`Kept ${page.name}: marked "manual" in theme.json`);
            continue;
        }

        let url = `${base}${page.path}`;

        if (page.path.endsWith("/*")) {
            const listPath = page.path.slice(0, -2);
            await open(client, `${base}${listPath}`);
            const href = await evaluate(client, `[...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href')).find(h => h.startsWith(${JSON.stringify(listPath + "/")}) && h.split('/').length > ${listPath.split("/").length})`);
            if (!href) {
                console.warn(`Skipped ${page.name}: no link under ${listPath}/ on ${listPath}`);
                continue;
            }
            url = `${base}${href}`;
        }

        await open(client, url);
        // Hide the preview bar, scroll through the page so lazy images and scroll animations load, then show
        // everything still hidden.
        await evaluate(client, `(async () => {
            document.getElementById('theme-preview-bar')?.remove();
            document.body.style.paddingBottom = '0';
            for (let y = 0; y < document.documentElement.scrollHeight; y += 600) { scrollTo(0, y); await new Promise(r => setTimeout(r, 150)); }
            document.querySelectorAll('.wow').forEach((el) => { el.style.visibility = 'visible'; el.style.animation = 'none'; el.classList.add('animated'); });
            scrollTo(0, 0);
            await new Promise(r => setTimeout(r, 800));
        })()`);
        // Scrolling can start sections that load on sight; never save a page that still shows a skeleton.
        if (!(await waitForContent(client))) {
            console.warn(`Skipped ${page.name}: the page was still loading after 30 seconds (${url})`);
            continue;
        }
        const shownTheme = await evaluate(client, "window.__APP_THEME__");
        if (shownTheme !== themeKey) {
            console.warn(`Skipped ${page.name}: the page showed theme ${shownTheme}, not ${themeKey}`);
            continue;
        }

        const height = Math.min(MAX_HEIGHT, await evaluate(client, "document.documentElement.scrollHeight"));
        // A page found from the menu that is no taller than one screen has no real content to show; listed pages
        // are always captured.
        if (page.fromMenu && height <= SCREEN) {
            console.warn(`Skipped ${page.name}: the page looks empty (${url})`);
            continue;
        }
        const file = `${String(index + 1).padStart(2, "0")}-${page.name}.webp`;

        // Replace this page's earlier image (any number or format, e.g. after reordering); leave other files alone.
        for (const folder of [outDir, path.join(outDir, "thumbs")]) {
            fs.readdirSync(folder)
                .filter((name) => IMAGE.test(name) && name.replace(/^[0-9]+-|\.[a-z]+$/g, "") === page.name)
                .forEach((name) => fs.rmSync(path.join(folder, name)));
        }

        const full = await client.send("Page.captureScreenshot", {
            format: "webp", quality: 70, captureBeyondViewport: true,
            clip: { x: 0, y: 0, width: WIDTH, height, scale: 1 },
        });
        fs.writeFileSync(path.join(outDir, file), Buffer.from(full.data, "base64"));

        const thumb = await client.send("Page.captureScreenshot", {
            format: "webp", quality: 72,
            clip: { x: 0, y: 0, width: WIDTH, height: SCREEN, scale: 0.4 },
        });
        fs.writeFileSync(path.join(outDir, "thumbs", file), Buffer.from(thumb.data, "base64"));
        console.log(`Captured ${file} (${height}px) from ${url}`);
    }

    client.close();
}

try {
    await capture();
} finally {
    browser.kill();
    await sleep(500);
    fs.rmSync(profile, { recursive: true, force: true });
}
