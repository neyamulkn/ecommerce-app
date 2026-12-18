# খোঁজ ও নাম (বাংলা + English) / Search & bilingual names
**Portal:** all · **Menu:** topbar search (every portal), POS search box, medicine pickers, landing medicine search, admin Medicine Master · **Who:** everyone · **Plan/add-on:** none · **MVP phase:** 1

## 1. What it does
People type medicine names the way they say them: "napa", "নাপা", "npa", "paracetamol", "প্যারাসিটামল", "সেক্লো". One search helper ranks results across English, Bangla, generic (both languages), aliases, a Bangla↔Latin sound key and small typos. Names are shown the way the box/patient reads them: **English brand as printed is always the main line**; patient/landing/community add a small Bangla pronunciation line; places (hospitals, areas) show Bangla big + English small in bn mode.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Topbar global search (pharmacy) | medicines (stock badge), customers (বাকি), invoices, Rx code, suppliers → quick actions "বিক্রি করুন", "আশেপাশে খুঁজুন", "ফেরত নিন" | navigate |
| POS search | `searchMeds`, `3*napa` + Enter, Enter adds top result | add to cart |
| Admin Medicine Master | edit `nameBn`, `aliases`; "বাংলা নাম নেই" filter; "স্বয়ংক্রিয় প্রস্তাব" (`suggestBn`) | save |
| Landing / patient find medicine | Bangla line + nearby stock | open shop |

## 3. User flows
1. Cashier types "নাপা" → normalize → bnToLatin "napa" → ranks Napa 500 (exact alias) > Napa Extra (prefix) → Enter adds preferred POS unit.
2. Admin adds a global medicine "Losectil 20" → auto suggestion "লোসেকটিল ২০" → curator approves/edits → saved `name_bn`; aliases "losec, লোসেক".
3. Patient searches "জ্বরের ওষুধ" → alias on Napa 500 → shows Bangla + generic Bangla "প্যারাসিটামল".

## 4. Business rules
- Ranking scores: exact 100 · prefix 90 · word-prefix 80 · contains 70 · alias · phonetic 55 · typo (edit distance ≤ 1–2 by length) 35 · none 0.
- Normalisation: lower-case, Bangla digits → Latin, punctuation → space, collapse spaces.
- Medicine search fields: brand/name, `nameBn`, aliases (+ dictionary aliases of the brand root), generic, `genericBn`, company, codes (barcode, globalId).
- `genericBn` returns null when any word is unknown — never show a wrong Bangla guess.
- Never hand-roll `.toLowerCase().includes` (prototype rule); the backend uses the same rules.
- Staff portals: `MedName` English only (or `brand`); patient/landing/community: English + Bangla line.
- Area text: `areaText(area, lang)` from `AREA_BN` dictionary or `area_bn` column.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `global_medicines` | brand, name_bn, generic_id, strength, form, company_id, aliases json, search_text (generated), phonetic_key | global; FULLTEXT on search_text |
| `medicines` (tenant catalog) | organization_id, global_medicine_id, brand, name_bn, aliases, … | inherits Bangla from global |
| `generics` | name, name_bn, class | |
| `name_dictionaries` | kind (brand/generic/area), latin, bangla, aliases | seeded from `BRAND_BN`, `GENERIC_BN`, `AREA_BN`, `BRAND_ALIASES` |
| `locations` | name_en, name_bn | areas |
| `places` (hospitals/clinics) | name_en, name_bn, area, area_bn, aliases | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/search?q=` | q, types | grouped results (pharmacy: medicines, customers, invoices, Rx, suppliers) | tenant user |
| GET | `/api/v1/medicines/search?q=&limit=` | — | ranked tenant medicines + stock | tenant user |
| GET | `/api/v1/global-medicines/search?q=` | — | ranked global rows | any auth / public (landing) |
| GET | `/api/v1/places/search?q=&kind=` | — | hospitals / pharmacies / areas | public |
| POST | `/api/v1/admin/names/suggest` | `{ text }` | `{ bn }` (`suggestBn`) | admin curator |

## 7. Backend responsibilities (not visible on screen)
- `SearchService` = SQL prefilter (FULLTEXT / LIKE on `search_text` + `phonetic_key` index) → PHP scorer (port of `scoreText`) for the top 200 → rank.
- Generated column `search_text` = brand + name_bn + bn→latin(name_bn) + aliases + generic + generic_bn + company; `phonetic_key` = consonant skeleton (`phoneticKey`).
- Cache popular queries per tenant (60 s); POS search must answer < 150 ms; offline POS uses the same scorer in JS over IndexedDB.
- Recompute search columns when admin edits names (`GlobalMedicineUpdated` → re-index tenant copies).

## 8. Integrations with other modules
POS, purchase lines, Rx builder, supplier catalog, admin master, landing `MedicineSearch`, patient find medicine, community medicine availability posts, stock network.

## 9. Edge cases
- Mixed script "napa ৫০০" → digits normalised.
- Very short query (< 2 chars) → no global search (prototype `search()` returns []).
- Brand renamed by curator → old name kept as alias.

## 10. Open questions
- Use MySQL FULLTEXT with ngram parser, or Meilisearch/Typesense for typo tolerance?
- Who maintains the dictionaries (curator UI)?

## 11. Prototype reference
`src/lib/search.js` (`normalize`, `bnToLatin`, `phoneticKey`, `editDistance`, `scoreText`, `searchItems`, `medFields`, `searchMeds`, `matchMed`, `placeFields`, `searchPlaces`, `matchText`), `src/lib/names.js` (`BRAND_BN`, `GENERIC_BN`, `BRAND_ALIASES`, `AREA_BN`, `autoBnWord`, `suggestBn`, `medEn`, `medBn`, `genericBn`, `medAliases`, `withBn`, `areaText`, `placeLabel`), `src/ui/Names.jsx`, `src/portals/pharmacy/menu.js` (`search()`), OVERLAYS_API.md "Names & search".
