// Pull every L('বাংলা', 'English') pair (+ the t() files in src/lang/) into core's translation file layout:
//   lang-export/<group>/<locale>.json   { "collect_due": "বাকি আদায়", … }   (key = core composeTranslationKey(English))
// group = portal (pharmacy, supplier, doctor, patient, admin, …); words 2+ portals use — and ui/, lib/, landing — go to
// `shared`. Same layout as core's Resources/lang/<group>/<locale>.json: the real build copies lang-export/ into the
// NKPharmix module's Resources/lang/ and core's TranslationFileSeeder loads it (after that, Admin → Languages edits).
// Both bn and en are written — en holds the real English text, so core never shows its Title-Case fallback.
// src/lang/<group>/<locale>.json (words t() already uses) win over L() pairs. Nothing here is bundled into the app.
// Run:  node scripts/extract-translations.mjs
// Pairs with ${…} inside are dynamic sentences — listed in lang-export/dynamic.txt to turn into t('… :name …') later.
// Rules: docs/cross/core-reuse.md §৬–৭.

import { readdirSync, readFileSync, writeFileSync, mkdirSync, statSync, rmSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { composeTranslationKey } from '../src/core/shared/utils/translationHelpers.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const src = join(root, 'src');
const langDir = join(src, 'lang');
const out = join(root, 'lang-export');
const SHARED = 'shared';
const LOCALES = ['bn', 'en'];

const files = [];
const walk = (d) => {
    for (const n of readdirSync(d)) {
        const p = join(d, n);
        if (statSync(p).isDirectory()) n !== 'core' && n !== 'lang' && walk(p);
        else if (/\.(jsx?|mjs)$/.test(n)) files.push(p);
    }
};
walk(src);

// a JS string literal: '…' "…" or `…` (backtick ones may hold ${…})
const STR = String.raw`('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|\x60(?:[^\x60\\]|\\.)*\x60)`;
const PAIR = new RegExp(String.raw`\bL\(\s*${STR}\s*,\s*${STR}\s*\)`, 'g');
const unq = (s) => s.slice(1, -1).replace(/\\(['"\x60\\])/g, '$1').replace(/\\n/g, '\n');

const groupOf = (file) => {
    const parts = relative(src, file).split(sep);
    return parts[0] === 'portals' ? parts[1] : SHARED;
};

// lists[locale][group][key] = text
const lists = Object.fromEntries(LOCALES.map((l) => [l, {}]));
const put = (locale, group, key, text) => ((lists[locale][group] ||= {})[key] ??= text);
const dynamic = [];
const clash = [];
let pairs = 0;
for (const f of files) {
    const text = readFileSync(f, 'utf8');
    for (const m of text.matchAll(PAIR)) {
        pairs++;
        const [bnRaw, enRaw] = [m[1], m[2]];
        if (bnRaw.includes('${') || enRaw.includes('${')) {
            dynamic.push(`${relative(root, f)}: ${unq(enRaw).replace(/\s+/g, ' ').slice(0, 140)}`);
            continue;
        }
        const en = unq(enRaw);
        const bn = unq(bnRaw);
        const key = composeTranslationKey(en);
        if (!key) continue;
        const group = groupOf(f);
        const have = lists.bn[group]?.[key];
        if (have && have !== bn) clash.push(`${group}.${key}: “${have}” / “${bn}”`);
        put('bn', group, key, bn);
        put('en', group, key, en);
    }
}

// a key that 2+ groups use with the same text (in every locale) → shared (loaded once), removed from the groups
const seen = {};
for (const [g, l] of Object.entries(lists.bn)) for (const k of Object.keys(l)) (seen[k] ||= []).push(g);
for (const [k, gs] of Object.entries(seen)) {
    if (gs.length < 2) continue;
    const same = LOCALES.every((loc) => gs.every((g) => lists[loc][g]?.[k] === lists[loc][gs[0]]?.[k]));
    if (!same) continue; // different words per portal: each portal keeps its own (the portal's value wins in core)
    LOCALES.forEach((loc) => {
        const v = lists[loc][gs[0]][k];
        gs.forEach((g) => delete lists[loc][g][k]);
        (lists[loc][SHARED] ||= {})[k] = v;
    });
}

// the t() files win (they are what the app shows today)
for (const g of existsSync(langDir) ? readdirSync(langDir) : [])
    for (const loc of LOCALES) {
        const p = join(langDir, g, `${loc}.json`);
        if (!existsSync(p)) continue;
        for (const [k, v] of Object.entries(JSON.parse(readFileSync(p, 'utf8')))) {
            Object.values(lists[loc]).forEach((l) => g === SHARED && delete l[k]); // a shared t() word leaves the groups
            (lists[loc][g] ||= {})[k] = v;
        }
    }

rmSync(out, { recursive: true, force: true });
const sorted = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));
const summary = [];
for (const loc of LOCALES)
    for (const [g, l] of Object.entries(lists[loc]).sort()) {
        if (!Object.keys(l).length) continue;
        mkdirSync(join(out, g), { recursive: true });
        const body = JSON.stringify(sorted(l), null, 4) + '\n';
        writeFileSync(join(out, g, `${loc}.json`), body);
        summary.push(`${`${g}/${loc}`.padEnd(14)} ${String(Object.keys(l).length).padStart(5)} keys  ${(Buffer.byteLength(body) / 1024).toFixed(0)} KB`);
    }
writeFileSync(join(out, 'dynamic.txt'), dynamic.join('\n') + '\n');
writeFileSync(join(out, 'clashes.txt'), clash.join('\n') + '\n');
console.log(`${files.length} files · ${pairs} L() pairs · ${dynamic.length} dynamic · ${clash.length} same-English-different-Bangla\n` + summary.join('\n'));
