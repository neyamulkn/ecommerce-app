# আমার ক্যাটালগ / My Catalog (Medicines)
**Portal:** Pharmacy · **Menu:** ওষুধ → আমার ক্যাটালগ · ওষুধ যোগ · জেনেরিক · কোম্পানি · র‍্যাক · বারকোড / লেবেল · ইমপোর্ট ও ওপেনিং স্টক · **Routes:** `/pharmacy/medicines`, `/pharmacy/medicines/new`, `/pharmacy/catalog`, `/pharmacy/labels`, `/pharmacy/import` · **Who:** view = MGMT, store, inventory_manager, purchase_manager, pharmacist; add/edit/import/labels = MGMT, store, inventory_manager, purchase_manager (`BACK`) · **Plan/add-on:** all plans · **MVP phase:** 1 (photos, labels = 2)

## 1. What it does
The pharmacy's own list of medicines it keeps. Most rows are picked from the platform **Global Master** (সব ওষুধের তালিকা) with 0 stock; anything missing is created locally, usable at once, and sent to Admin for review. Each row carries the English brand as on the box (always the main line), Bangla pronunciation (`nameBn`), generic (EN + BN), search aliases, the pack chain (see packaging-units.md), MRP + WAC cost per base unit, safe max discount, rack, reorder level, Rx/controlled flags, a preferred POS unit and an optional shop photo. Catalog rows never hold stock — stock lives in batches (stock.md).

### Batch stock on the medicine screen (2026-11-14)
- The medicine drawer shows **ব্যাচ অনুযায়ী স্টক**: total in packs + base units, every batch in FEFO order (batch, expiry, qty, the MRP printed on that batch), status (আগে বিক্রি করুন ≤ 90 days · মেয়াদ শেষ · রিকল — বিক্রি বন্ধ · ঠিক আছে), "আগে যাবে" on the first batch, quarantined qty, and three buttons: **ইতিহাস দেখুন** (opens the drawer's ইতিহাস tab — [medicine-timeline.md](medicine-timeline.md); the table ledger `/pharmacy/movements?med=` is linked from there), **আরও কিনুন**, **স্টক ঠিক করুন** (`/pharmacy/adjustments?med=`, reason required). Stock is never typed directly.
- Not built (decided "later" in the chat): business type Homeo / Vet / Agro and medicine type; selling syrup by ml.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| ওষুধের তালিকা (`Medicines.jsx`) | Search (EN/BN/generic/alias/sound/typo), category chips, "অ্যাডমিন যাচাই বাকি" filter | open row |
| Global Master picker — Drawer (wide) "সব ওষুধের তালিকা থেকে যোগ" | search master rows not yet in catalog → pick → pack template, levels, sellable units, MRP/cost per base, max disc, rack, reorder | "ক্যাটালগে যোগ করুন (স্টক ০)" |
| Medicine detail — DetailDrawer | info, pack conversion text, stock in human units, photo block, quick edit (MRP, rack, reorder, maxDisc) | বদলান / ছবি তুলুন |
| নতুন ওষুধ যোগ (`MedicineForm.jsx`, Page, 6 ChipTabs) | ১ নাম ও ধরন · ২ কোড ও বারকোড · ৩ প্যাকেট ও ইউনিট · ৪ দাম · ৫ স্টক ও তাক · ৬ প্রেসক্রিপশন ও রাখার নিয়ম | সেভ (StickyBar) |
| জেনেরিক · কোম্পানি · তাক · ধরন · রূপ (`CatalogLists.jsx`) | group view; Drawer per group with brands, stock, rack move; "নতুন তাক" FormPopover | তাক বদলান / লেবেল প্রিন্ট |
| দামের লেবেল ও বারকোড (`Labels.jsx`) | pick medicines, copies, label size, preview | প্রিন্ট |
| শুরুর স্টক যোগ (`ImportData.jsx`) | Excel import with validation preview · manual opening stock (cost required) · history | ইমপোর্ট করুন |

## 3. User flows
1. **Add from Global Master** (store/owner): ওষুধ → আমার ক্যাটালগ → "সব ওষুধের তালিকা থেকে যোগ" → search "napa"/"নাপা"/"npa" → pick → template pre-filled from master (`tpl`) → adjust levels/sellable units → MRP & purchase cost per base → save → row appears with stock 0 and `master_medicine_id` set.
2. **Create new (not in master)**: "নতুন ওষুধ তৈরি" → 6-section form → validation errors jump to the failing tab → save → row `local = true`, `review_status = pending`, a `master_submissions` row is queued for Admin. Admin approves → master row created, Bangla name approved (`suggestBn`), tenant row linked to it.
3. **Shop photo**: detail → "ছবি তুলুন / আপলোড" (camera on phones) → resized ~300px → shown on POS cards; delete returns to the drawn pack icon.
4. **Preferred POS unit**: set by the pharmacy (today: from the POS cart "এই ইউনিটে যোগ হবে"; real build: also an edit field here) → POS adds this unit on tap/scan (Napa → Strip).
5. **Racks**: ক্যাটালগ → তাক → open rack → move a medicine to another rack (old rack kept as empty) → print shelf labels.
6. **Opening stock**: ইমপোর্ট → download template → upload .xlsx → preview with row errors (unknown medicine, bad expiry, missing cost) → confirm → each valid row becomes a batch + `opening_stock` movement.

## 4. Business rules
- English brand + strength as on the box is the main line everywhere; Bangla line (`name_bn`) only on patient/landing/community screens (`<MedName bn />`). Generic: EN for staff, EN + BN for patients. `genericBn` returns null rather than a wrong guess.
- Search is one shared ranked matcher (exact > prefix > word-prefix > contains > alias > sound key > typo) over brand, `name_bn`, aliases, generic EN/BN, company, codes. Never hand-rolled `LIKE`/`includes`. Server equivalent: a `search_text` column + trigram/fulltext index + a phonetic key column (`phonetic_key`, consonant skeleton shared by BN/EN, e.g. Seclo/সেক্লো → `skl`).
- Brand must be unique per tenant (case-insensitive) — `unique(pharmacy_id, lower(brand), strength)`.
- Pack levels: units unique within a chain, every level except the smallest needs `per > 0`, at least one sellable unit. Stock and prices are per **base unit** (smallest level).
- Price: `mrp_per_base > 0`; `cost_per_base ≤ mrp_per_base`; `min_price ≤ mrp`. MRP is the default selling price; selling above MRP is never allowed (POS).
- `max_discount_pct` is the medicine's safe cap; POS takes min(staff cap, medicine cap, minimum-margin rule).
- Controlled medicines (`is_controlled`) imply `is_rx`; rack defaults to a locked rack; POS needs Rx reference + pharmacist confirm + per-sale cap (`CONTROLLED_MAX_BASE = 30` base units, make it a setting).
- Cost entered here is only the starting WAC for a medicine with no stock. Once stock exists, `wac_cost_per_base` changes only via stock-in (purchase/GRN/opening/transfer-in), never by hand-edit (see purchase.md).
- Local (pending) medicines are fully usable in the tenant; they are invisible to other tenants until Admin approves.
- Opening stock rows require batch no, expiry ≥ today, qty > 0, cost per base > 0; they apply WAC like any stock-in (prototype does not — see §10).
- Photos: image/* only, max 2 MB upload, server resizes to 300px WebP + keeps original 1200px; one photo per tenant medicine.
- Never delete a medicine with stock, open batches, or history — soft delete / `is_active = false` only.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `medicine_master` (global) | `id`, `global_code` (G-101), `brand`, `name_bn`, `generic_id`, `strength`, `dosage_form`, `company_id`, `category`, `default_pack_template_id`, `suggested_mrp_per_base`, `is_rx`, `is_controlled`, `is_non_medicine`, `status` (approved/pending/retired), `phonetic_key`, `search_text` | Admin-owned; no tenant scope; fulltext + trigram on `search_text` |
| `generics` | `id`, `name_en`, `name_bn`, `atc_code` | `name_bn` nullable (never guessed) |
| `companies` | `id`, `name`, `name_bn` | |
| `medicine_aliases` | `id`, `master_medicine_id` null, `pharmacy_medicine_id` null, `alias`, `source` (seed/admin/tenant) | search only |
| `pharmacy_medicines` | `id`, `pharmacy_id`, `master_medicine_id` null, `brand`, `name_bn`, `generic_id`, `strength`, `dosage_form`, `company_id`, `category`, `sku`, `rack_id`, `reorder_level_base`, `low_stock_base`, `max_discount_pct`, `min_price_per_base`, `mrp_per_base` decimal(12,4), `wac_cost_per_base` decimal(12,4), `is_rx`, `is_controlled`, `is_non_medicine`, `track_batch`, `storage_note`, `notes`, `pos_unit_code`, `photo_file_id`, `default_supplier_id`, `is_local`, `review_status` (none/pending/approved/rejected), `current_pack_version_id`, `is_active`, `deleted_at` | tenant scope `BelongsToPharmacy`; unique `(pharmacy_id, brand, strength)`; index `(pharmacy_id, generic_id)`, `(pharmacy_id, company_id)`, `(pharmacy_id, rack_id)` |
| `medicine_cost_history` | `pharmacy_medicine_id`, `from_cost`, `to_cost`, `source_type`, `source_id`, `at` | WAC trail (prototype `costHistory`, last 10) |
| `racks` | `id`, `pharmacy_id`, `outlet_id`, `code` (A-01, "X-01 (Locked)"), `is_locked`, `note` | empty racks allowed (prototype `stk_extraRacks`) |
| `barcodes` | `id`, `pharmacy_id` null (= global EAN), `code`, `pharmacy_medicine_id` / `master_medicine_id`, `unit_code`, `source` (master/purchase/pos), `linked_by`, `linked_at` | unique `(pharmacy_id, code)`; one table for both prototype stores |
| `master_submissions` | `id`, `pharmacy_id`, `kind` (medicine/unit), `pharmacy_medicine_id`, `payload` json, `status`, `reviewed_by`, `reviewed_at`, `reject_reason` | Admin queue |
| `opening_stock_imports` | `id`, `pharmacy_id`, `outlet_id`, `source` (excel/manual), `file_id`, `rows`, `value`, `created_by`, `at` | rows become `batches` + `stock_movements(type=opening_stock)` |
| `files` | photo / Excel uploads | see cross/files-uploads.md |
Relations: `pharmacy_medicines` → `medicine_master` (n:1, nullable), → `pack_versions` (1:n), → `batches` (1:n), → `barcodes` (1:n).

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/pharmacy/medicines` | `q`, `category`, `review_status`, `rack_id`, `page` | `MedicineResource[]` (+ `stock_base`, `stock_text`, `status` low/out/ok computed) | `medicines.view` |
| GET | `/api/v1/pharmacy/medicines/{id}` | — | `MedicineResource` with pack, batches summary, photo URL | `medicines.view` |
| GET | `/api/v1/catalog/master` | `q`, `exclude_in_catalog=1` | `MasterMedicineResource[]` | `medicines.add` |
| POST | `/api/v1/pharmacy/medicines/from-master` | `master_medicine_id`, `pack_levels[]`, `sellable_units[]`, `mrp_per_base`, `cost_per_base`, `max_discount_pct`, `rack_id`, `reorder_level_base` | `MedicineResource` | `medicines.add` (policy `PharmacyMedicinePolicy@create`) — prototype `addCatalogMedicine` |
| POST | `/api/v1/pharmacy/medicines` | full form (6 sections) | `MedicineResource` + `submission_id` | `medicines.add` — `addCatalogMedicine(med, {submit:true})` |
| PATCH | `/api/v1/pharmacy/medicines/{id}` | `rack_id`, `reorder_level_base`, `max_discount_pct`, `pos_unit_code`, `storage_note`… (not MRP, not cost) | `MedicineResource` | `medicines.edit` — `updateCatalogMedicine` |
| PUT | `/api/v1/pharmacy/medicines/{id}/photo` | multipart `photo` | `{ photo_url }` | `medicines.edit` |
| DELETE | `/api/v1/pharmacy/medicines/{id}/photo` | — | 204 | `medicines.edit` |
| PATCH | `/api/v1/pharmacy/medicines/{id}/pos-unit` | `unit_code` (must be sellable) | `MedicineResource` | `pos.sell` (counter "এই ইউনিটে") |
| GET | `/api/v1/pharmacy/catalog/groups` | `by` = generic/company/rack/category/form | `[{ key, name, count, stock_value }]` | `medicines.view` |
| POST | `/api/v1/pharmacy/racks` | `code`, `outlet_id` | `RackResource` | `medicines.edit` — `stk_addRack` |
| PATCH | `/api/v1/pharmacy/medicines/{id}/rack` | `rack_id` | `MedicineResource` | `medicines.edit` — `stk_moveRack` |
| POST | `/api/v1/pharmacy/barcodes` | `code`, `medicine_id`, `unit_code` | `BarcodeResource` | `medicines.edit` or `pos.sell` — `stk_linkBarcode` / `sales_linkBarcode` |
| GET | `/api/v1/pharmacy/barcodes/{code}` | — | `{ medicine_id, unit_code }` or 404 | `pos.sell` |
| POST | `/api/v1/pharmacy/labels/print` | `items[{medicine_id, copies}]`, `size` | PDF stream | `medicines.view` |
| GET | `/api/v1/pharmacy/opening-stock/template` | — | .xlsx | `stock.import` |
| POST | `/api/v1/pharmacy/opening-stock/preview` | multipart .xlsx | `{ rows[{line, ok, errors[], medicine_id, base_qty, cost_per_base}] }` | `stock.import` |
| POST | `/api/v1/pharmacy/opening-stock` | `rows[{medicine_id, batch_no, expiry, base_qty, cost_per_base}]`, `source` | `{ import_id, batches, value }` | `stock.import` — `importOpeningStock` |

## 7. Backend responsibilities (not visible on screen)
- **Single source of truth:** stock status (ok/low/out) is derived (`stock_base` vs `reorder_level_base`), never stored. Stock text ("৪ বক্স + ২ স্ট্রিপ") is formatted server-side in the Resource for receipts/SMS and client-side for display (same `humanStock` algorithm).
- **Services:** `CatalogService` (add from master, create local, edit), `MasterSubmissionService`, `BarcodeService` (resolve code: tenant link → global EAN → 404), `OpeningStockService` (validate, create batches in one DB transaction, apply WAC, write movements), `MedicineSearchService` (normalize BN digits, phonetic key, alias lookup).
- **Transactions:** opening stock import = one transaction per file (all-or-nothing) with `lockForUpdate()` on the affected `pharmacy_medicines` rows (WAC recalculation).
- **Policies:** `PharmacyMedicinePolicy` (view/create/update/delete), `OpeningStockPolicy` (`stock.import`, MGMT + store + inventory_manager). Cost fields are hidden in Resources unless `view_cost`.
- **Jobs:** `ProcessOpeningStockImport` (queue `default`, for files > 500 rows; result notification), `ResizeMedicinePhoto` (queue `default`), `SyncMasterApproval` (when Admin approves: link tenant row, copy approved `name_bn`/aliases; queue `default`).
- **Events:** `MedicineAddedToCatalog`, `LocalMedicineSubmitted` → Admin notification; `MasterSubmissionDecided` → tenant notification "অ্যাডমিন যাচাই করেছে"; `OpeningStockImported` → stock dashboards cache bust.
- **Audit:** medicine created/edited (before/after), rack change, barcode linked, photo changed, opening stock import (rows + value).
- **Caching:** master search results cached 10 min by normalized query; tenant catalog list cached per tenant with tag busting on any medicine/batch write. Phonetic key computed on save, not per search.

## 8. Integrations with other modules
- **POS** reads catalog + pack + preferred unit + barcodes + photo; writes `pos_unit_code` and barcode links.
- **Packaging** (packaging-units.md) owns pack versions; **Price Update** owns MRP changes; **Purchase/GRN** owns WAC.
- **Requests** can create a local medicine from an unknown request (`stk_createMedicineFromRequest`) → same create path + submission.
- **Admin → Global Master** consumes `master_submissions`; supplier MRP feed (price-update.md).
- **Stock / Stock Count / Labels** use racks.

## 9. Edge cases
- Same brand in master but tenant created it locally earlier → on approval, Admin merges (link `master_medicine_id`, keep tenant row id).
- Duplicate barcode across two medicines → reject with "এই বারকোড আগে থেকেই X-এ লিংক করা".
- Medicine edited while POS has it in a held cart → cart re-prices from server at payment.
- Import file with mixed units (Box qty) → template asks base qty or (unit, qty); server converts with the current pack version.
- Photo upload offline → queue on device; POS shows drawn pack meanwhile.
- Non-medicine items (Savlon) → `is_non_medicine` excludes them from DGDA registers and Care OTC.

## 10. Open questions
- Should the tenant be allowed to edit `cost_per_base` before any stock exists, or must it always come from the first purchase? (Prototype defaults cost to MRP × 0.84 / 0.85 — arbitrary.)
- Who approves Bangla names for local medicines — Admin only, or tenant may keep its own `name_bn`?
- Photo moderation (brand images uploaded by shops shown to patients?) — tenant-only for now.
- `CONTROLLED_MAX_BASE` per medicine or per tenant setting?
- Opening stock: allow after go-live, or only during setup (then use adjustments)?

## 11. Prototype reference
- Screens: `src/portals/pharmacy/Medicines.jsx`, `MedicineForm.jsx`, `CatalogLists.jsx`, `Labels.jsx`, `ImportData.jsx`; names/search: `src/lib/names.js`, `src/lib/search.js`, `src/ui/Names.jsx`.
- Seed: `src/mock/data.js` `medicines` (16 rows; `nameBn`, `genericBn`, `aliases`), `barcodes`; `globalMaster` + `packTemplates` in `slices/pharmacySales.js`.
- Actions: `addCatalogMedicine`, `updateCatalogMedicine`, `importOpeningStock` (pharmacySales), `stk_linkBarcode`, `stk_moveRack`, `stk_addRack`, `stk_createMedicineFromRequest` (pharmacyStock), `sales_linkBarcode` (pharmacySales).
- State keys: `medicines`, `sales_masterSubmissions`, `sales_imports`, `stk_barcodeLinks`, `sales_barcodeLinks`, `stk_extraRacks`.
- Demo ids: medicine 1 Napa 500 (aliases incl. "জ্বরের ওষুধ"), 16 Rivotril (controlled, rack "X-01 (Locked)"), master G-101 Alatrol 10, submission MS-41 Tofen.

- **Edit many (2026-11-15):** "একসাথে বদলান" turns on select mode (tap = select, "দেখানো সব বাছুন"); sticky bar → **তাক** (one rack for all), **অর্ডার লেভেল** (typed in strips / bottles / pieces, saved per medicine's own pack), **ধরন** (existing or new category), **লেবেল** (opens Labels with all selected). Modal shows each medicine old → new before applying.

## 12. একটাই master — সবার জন্য এক তালিকা (২০২৬-১১-১৫)
আগে prototype-এ ৪টা আলাদা তালিকা ছিল:
- দোকানের নিজের তালিকা
- pharmacy-র বাছাই-তালিকা (১৫টা, code-এ বসানো)
- Admin-এর master (১০টা)
- ডাক্তারের বাড়তি তালিকা

ডাক্তার আর রোগী খুঁজতেন দোকানের তালিকা থেকে। ফলে Admin যা অনুমোদন দিতেন তা কেউ পেত না, আর "কোথায় স্টক আছে" মেলানো যেত না। এখন:
- **একটাই master** (`adm_globalMedicines`, Admin → Medicine Master)। Helper আছে `src/lib/master.js`-এ, আর পুরোনো তালিকাগুলো একবার মেশানো হয়েছে `src/mock/masterSeed.js`-এ (ডেমোতে ৩৭টা, আসলে ~৩৫ হাজার)।
  - পুরোনো ID বদলায়নি (১–১৬, ২০১–২০৩), তাই আগের প্রেসক্রিপশন, অর্ডার আর নেটওয়ার্কের স্টক এখনো মেলে।
  - পুরোনো `G-101` ধরনের ID এখন সংখ্যা (১১০১), পুরোনোটা `code`-এ রাখা আছে।
- **দোকানের প্রতিটা ওষুধ master-এর সাথে জোড়া** (`globalId` = `master_medicine_id`)।
  - Prototype-এর একটা সহজ উপায়: master থেকে নেওয়া ওষুধ দোকানেও master-এর একই ID পায়। দোকানের নিজের যোগ করা ওষুধের ID ১০০০০ থেকে শুরু। এতে সব পোর্টালে এক ID দিয়ে খোঁজা যায়।
  - আসল সিস্টেমে টেবিল আলাদা থাকবে, `master_medicine_id` দিয়ে জোড়া হবে।
- **কে কোন তালিকায় খোঁজে:**
  - **দোকানের নিজের তালিকায়** (যা inventory-তে যোগ করা আছে): POS, স্টক, বিক্রি, ফেরত, দাম বদল, লেবেল, গণনা — দোকানের প্রতিদিনের সব কাজ।
  - **৩৫ হাজারের master-এ**, শুধু যেখানে নতুন ওষুধ বাছতে হয়:
    - "তালিকা থেকে যোগ"
    - কেনার সময় "তালিকায় নেই"
    - স্ক্যানে অচেনা প্যাক
    - শুরুর স্টকের ফাইল মেলানো আর setup
  - **ডাক্তারের Rx আর রোগীর খোঁজ**ও master-এ, কারণ তাঁদের নিজের কোনো তালিকা নেই। একই রকম অন্য ব্র্যান্ড আর রিফিলের হিসাবও master থেকে।
  - **খোঁজার নিয়ম:** আগে নাম লিখে খোঁজা, তারপর প্রথম ৫০টা ফল, সাথে "আরও নির্দিষ্ট করে লিখুন"। "তালিকার সব বাছুন" শুধু দেখানো ফলগুলো বাছে। আসল সিস্টেমে এটা server-এ query: `GET /catalog/master?q=&limit=50`। পুরো তালিকা কখনো ব্রাউজারে আসবে না।
- **দোকানের নিজের ওষুধ → Admin-এর সিদ্ধান্ত দোকানে ফেরে** (`adm_decideSubmission`; জমার সাথে `medicineId` থাকে):
  - **সবার তালিকায়:** দোকানের দেওয়া তথ্য দিয়ে (জেনেরিক, প্যাকেট, দাম, বাংলা নাম) নতুন master row তৈরি হয়, দোকানের ওষুধ তার সাথে জুড়ে যায়। এখন সব ফার্মেসি, ডাক্তার আর রোগী খুঁজে পান।
  - **মেলান:** দোকানের ওষুধ বেছে নেওয়া master row-এর সাথে জুড়ে যায়। স্টক আর বিক্রি যেমন ছিল তেমনই থাকে।
  - **শুধু ওই ফার্মেসির:** ওষুধটা দোকানেরই থাকে। অন্য ফার্মেসি, ডাক্তার বা রোগী দেখেন না।
  - **বাতিল:** দোকানের থাকে, কারণসহ। দোকান ঠিক করে আবার পাঠাতে পারে।
  - দোকান যেখানে দেখে:
    - তালিকায় badge (যাচাই বাকি / সবার তালিকায় / মেলানো / শুধু এই দোকানের / নেয়নি)
    - ওষুধের detail-এ এক লাইনে সিদ্ধান্ত
    - ঘণ্টায় একবার নোটিফিকেশন (৭ দিন পর্যন্ত, চাপলে `?med=ID` দিয়ে ওষুধটা খোলে)
- **Admin বাংলা নাম বদলালে** যেসব দোকানে ওষুধটা আছে, তাদের ওষুধেও নামটা বসে (আসল সিস্টেমে `SyncMasterApproval` job)।
- **যাচাই (১৫ নভেম্বর):**
  - Moxacil যোগ → দোকানে ID ২০১, প্যাকেট ১০×১০ ক্যাপসুল।
  - নিজের ওষুধ Ketorin যোগ → Admin "সবার তালিকায়" → ডাক্তারের Rx আর রোগীর খোঁজে পাওয়া যায়, দোকানে badge আর নোটিফিকেশন আসে।
  - Gharer Bori → "শুধু ওই ফার্মেসির" → master-এ নেই, ডাক্তার দেখেন না।
  - ৪৩টা পাতা খুলে দেখা হয়েছে, কোনো error নেই। Build পাস করেছে।
- **ডাক্তার পোর্টালে** শুধু ওষুধের তালিকার উৎস বদলানো হয়েছে (`portals/doctor/lib.js`)। বাকি ডাক্তার পোর্টালে হাত দেওয়া হয়নি।

## 13. ওষুধের পুরো তথ্য — Admin-এর master-এ, দোকান খুঁজে নেয় (২০২৬-১১-১৫)
মালিকের নিয়ম: সব তথ্য Admin-এর Medicine Master-এ থাকবে, যাতে ফার্মেসিকে কষ্ট করে কিছু লিখতে না হয়। খুঁজে না পেলে তখনই দোকান নিজে যোগ করবে।

**দোকানে "নতুন ওষুধ যোগ"** (`portals/pharmacy/MedicineForm.jsx`)
- ব্র্যান্ড, জেনেরিক, ওষুধের রূপ, ধরন আর কোম্পানি — প্রতিটা ঘরে খুঁজে বাছতে হয় (`ui/ComboPick.jsx`)। তালিকা আসে Admin-এর থেকে:
  - ব্র্যান্ড → master
  - জেনেরিক → `adm_generics` আর master
  - রূপ → `adm_forms`
  - ধরন → `adm_categories`
  - কোম্পানি → `adm_manufacturers`
- তালিকায় না থাকলে নিচে আসে "+ “xxx” কাস্টম হিসেবে যোগ করুন"। সেই ঘরে "কাস্টম" চিহ্ন বসে, আর কোন ঘরগুলো কাস্টম তা Admin দেখতে পান (`customFields`)।
- **ব্র্যান্ড master-এ পাওয়া গেলে:**
  - জেনেরিক, শক্তি, রূপ, ধরন, কোম্পানি, Rx, প্যাকেট আর MRP নিজে থেকে বসে যায়।
  - ওষুধটা master-এর সাথে জুড়ে সেভ হয় — Admin-এর যাচাই লাগে না।
  - একই নাম কাস্টম হিসেবে লিখলে আটকে দেয়: "সবার তালিকায় আছে — তালিকা থেকে বাছুন"। ফলে একই ওষুধ দুবার তৈরি হয় না।
- **নতুন ধাপ "৭. ওষুধ জানুন (ঐচ্ছিক)":** শুধু দোকানের নিজের ওষুধের জন্য। সব ঘর ঐচ্ছিক। লেখা তথ্য ওষুধের সাথে (`info`) Admin-এর কাছে যায়। যাচাইয়ের আগে শুধু সেই দোকানে দেখায়, পাশে লেখা থাকে "আপনার লেখা, যাচাই বাকি"।

**Admin → Medicine Master** (`portals/admin/MedicineDetail.jsx`)
- সারিতে চাপলে পুরো তথ্য খোলে, তিনটা ট্যাবে:
  - **পরিচয়:** ব্র্যান্ড, জেনেরিক, শক্তি, রূপ, কোম্পানি, ধরন, MRP, Rx, নিয়ন্ত্রিত।
  - **ওষুধ জানুন:** কোন ধরনের ওষুধ, কেন খাবে, কীভাবে কাজ করে, সাধারণ পার্শ্বপ্রতিক্রিয়া, কোন লক্ষণে সাথে সাথে ডাক্তার, **কারা খাবেন না**, কারা সাবধানে খাবেন, গর্ভাবস্থা ও বুকের দুধ, শিশু, কখন খাবেন, কীভাবে রাখবেন।
  - **বাংলা নাম ও খোঁজ:** বাংলা নাম, অন্য বানান, স্বয়ংক্রিয় প্রস্তাব।
- **"তথ্য অসম্পূর্ণ" ফিল্টার:** জেনেরিক নেই, বাংলা নাম নেই, অথবা কেন খাবে / পার্শ্বপ্রতিক্রিয়া / কারা খাবেন না-র কোনোটা নেই। তালিকার সারিতেও "নেই: …" লেখা থাকে।
- **"ওষুধ জানুন" জেনেরিক অনুযায়ী রাখা হয়** (`adm_monographs[generic]`, সাথে যাচাইকারী আর তারিখ)। Admin একবার লিখলে সেই জেনেরিকের সব ব্র্যান্ডে দেখায়। ডোজ এখানে লেখা হয় না — ডোজ ডাক্তার লেখেন।
- **দোকানের জমায় "সবার তালিকায়" চাপলে** আগে দেখে-নেওয়ার পাতা খোলে। দোকান যা লিখেছিল তা আগে থেকে বসানো থাকে, Admin বাকিটা পূরণ করে "সবার তালিকায় তুলুন" চাপেন। তাতে master row তৈরি হয়, তথ্য সেভ হয়, আর দোকানের ওষুধ জুড়ে যায়।
- Admin নাম বা পরিচয়ের কোনো তথ্য বদলালে যেসব দোকানে ওষুধটা আছে, তাদের ওষুধেও সেটা বসে যায় — দোকানের নিজের দাম, প্যাকেট বা তাক বদলায় না।

**কে কোথায় দেখে** (`lib/medInfo.js` — `monographOf` / `medInfoFor` পড়ে আগে থেকে লেখা তথ্য, তার উপর Admin-এর সংশোধন)
- **ফার্মেসি:** ওষুধের detail-এ "ওষুধ জানুন" (চাপলে খোলে)।
- **রোগী:** ওষুধের পাতায় কী কাজে লাগে, পার্শ্বপ্রতিক্রিয়া, কোন লক্ষণে ডাক্তার, কারা খাবেন না, গর্ভাবস্থায় কী করবেন।
- **AI প্রশ্নোত্তর** (LearnHub, কমিউনিটি): এখন master থেকে উত্তর দেয়, আর "কারা খাবেন না" অংশও যোগ হয়েছে।

**যাচাই (১৫ নভেম্বর)**
- "alat" লিখে খোঁজা → Alatrol 10 বাছা → সব তথ্য নিজে বসে গেল, যাচাই লাগল না।
- নিজের ওষুধ Ketorin 1 যোগ (জেনেরিক কাস্টম, ঐচ্ছিক তথ্যসহ) → Admin দেখে-নেওয়ার পাতায় দোকানের লেখা তথ্য আগে থেকে বসানো পেলেন → তথ্য আর বাংলা নাম যোগ করে তুললেন → রোগীর পাতায় "কারা খাবেন না" আর "গর্ভাবস্থায়" দেখা গেল।
- "তথ্য অসম্পূর্ণ": ৩৮টার মধ্যে ১৮টা।
- Build পাস করেছে। পরীক্ষার ডেটা মুছে দেওয়া হয়েছে।

## 14. একই তথ্য — রোগী, ফার্মেসি আর AI সবাই পান (২০২৬-১১-১৫)
Master-এর "ওষুধ জানুন" তথ্য (§১৩) এখন যেখানে কাজে লাগে সেখানে দেখায়:
- **রোগীর প্রেসক্রিপশন** (`portals/patient/Prescriptions.jsx`): প্রতিটা ওষুধের নিচে **"কেন দিয়েছেন"**।
  - ওষুধের ধরন, সাধারণত কী কাজে দেওয়া হয়, আর "আপনার জন্য ডাক্তার লিখেছেন: [রোগ নির্ণয়]"।
  - "এই ওষুধ সম্পর্কে জানুন" চাপলে খোলে পুরো তথ্য: পার্শ্বপ্রতিক্রিয়া, কোন লক্ষণে ডাক্তার, কারা খাবেন না, গর্ভাবস্থা।
  - ভাষা ইচ্ছা করে "সাধারণত দেওয়া হয়" — ডাক্তার ঠিক কোন কারণে দিয়েছেন সেটা অনুমান করে বলা হয় না।
- **ফার্মেসির কাউন্টার** (`CounterFacts`, `pos/TableParts.jsx`):
  - কোথায় দেখায়: ওষুধ বাছার "কার্টে যোগ / লাইন বদলান" পাতায়, আর টেবিল layout-এর তথ্য-পট্টিতে।
  - কী দেখায়: ওষুধের ধরন, লাল "সাবধান" চিপ (মাউস রাখলে বা চেপে ধরলে দেখায় কারা খাবেন না), আর **বিকল্প** — একই জেনেরিক + শক্তি + রূপের অন্য কোম্পানির ওষুধ, যেটা এই দোকানে স্টকে আছে। কোনো ব্র্যান্ড না থাকলে কী সাজেস্ট করবেন, সেটা এখান থেকেই বোঝা যায়।
  - কার্টের প্রতিটা সারিতে যোগ করা হয়নি, যাতে কার্ট লম্বা না হয়।
- **AI প্রশ্নোত্তর** (`answerMedQuestion` — ফার্মেসির শেখার পাতা, রোগীর অ্যাপ, কমিউনিটি):
  - Admin-এর যাচাই করা তথ্য থেকেই উত্তর দেয়।
  - রোগীকেও এখন "কারা খাবেন না" দেখায়।
  - AI শুধু যাচাই করা তথ্য নতুন ভাষায় বলে — কখনো ডোজ বা নতুন কোনো ব্যবহার বানায় না।
- **ডাক্তার পোর্টাল:** ডাক্তারের AI এখনো নিজের নিয়মে চলে। আপনার নিয়মে ডাক্তার পোর্টালে হাত দেওয়া হয়নি — পরে একই `medInfoFor` জুড়ে দিলেই হবে।
- **যাচাই (১৫ নভেম্বর):**
  - রোগীর প্রেসক্রিপশনে ৩টা ওষুধেই "কেন দিয়েছেন" দেখায়, আর Seclo-র "জানুন" খোলে।
  - POS-এ Sergel 20-এ দেখায় "গ্যাস্ট্রিক / অ্যাসিডিটির ওষুধ (PPI) · সাবধান"।
  - AI-কে "Seclo 20 কারা খাবে না" জিজ্ঞেস করলে উত্তরে সেই অংশ আসে।
  - Build পাস করেছে।
- **২০২৬-১১-১৫ (পরে):** Admin-এর "ওষুধ যোগ" এখন পুরো বিস্তারিত পাতাই খোলে — পরিচয় (ধরন, Rx/নিয়ন্ত্রিত সহ), ওষুধ জানুন, বাংলা নাম। ওষুধ দেখার পাতায় যে ঘরগুলো আছে, যোগ করার সময়ও ঠিক সেগুলোই। একই নাম আর শক্তির ওষুধ আগে থেকে থাকলে আটকে দেয়। আগের ছোট ফর্মটা সরিয়ে দেওয়া হয়েছে। এখনো বাকি (মালিকের সিদ্ধান্তের অপেক্ষায়): ডাক্তার Rx লেখার সময় আর supplier তার পণ্য-তালিকায় ওষুধ না পেলে কাস্টম যোগ করার ব্যবস্থা। এখন supplier-এর তালিকা একটা দোকানের তালিকা থেকে আসে — সেটাও master থেকে আসা উচিত।

## 15. ডাক্তার আর supplier-ও তালিকায় না পেলে নিজে যোগ করতে পারেন; ফার্মেসির ফর্ম আরও ছোট (২০২৬-১১-১৫)
**একই ব্যবস্থা তিন জায়গায়** — ফার্মেসি, ডাক্তার, supplier: আগে master-এ খুঁজুন; না পেলে নিজে লিখুন। নিজে লেখা ওষুধ তখনই ব্যবহার করা যায়, শুধু লেখক নিজে দেখেন, আর Admin-এর সেই একই "জমা" তালিকায় যায়।
- দোকানের ওষুধ থাকে দোকানের তালিকায় (`submitted`)।
- ডাক্তার আর supplier-এর ওষুধ থাকে `adm_customMeds`-এ — ID হয় `CM-…`, সাথে লেখা থাকে কার ওষুধ (owner: doctor বা supplier)।
- Admin অনুমোদন দিলে বা মেলালে ওষুধটা master-এর সাথে জুড়ে যায় (`globalId`)। তখন থেকে সবাই master-এর ওষুধটাই পান; পুরোনো প্রেসক্রিপশন আর supplier-এর পণ্য ঠিকঠাক খোলে, কারণ `medicineById` খোঁজে এই ক্রমে: দোকান → master → কাস্টম।
- **ডাক্তার** (`portals/doctor/RxBuilder.jsx`, `lib.js`):
  - খোঁজার ঘরে নিচে থাকে "+ “xxx” তালিকায় নেই — নতুন ওষুধ হিসেবে লিখুন"। চাপলে ছোট একটা ফর্ম: ব্র্যান্ড, জেনেরিক *, শক্তি, রূপ, কোম্পানি।
  - সেভ করলে সাথে সাথে প্রেসক্রিপশনে বসে যায়।
  - খোঁজার তালিকায় এমন ওষুধে "আপনার লেখা" লেখা থাকে।
- **ফার্মেসি যখন এমন প্রেসক্রিপশন খোলে** (`pos/RxPickBlock.jsx`, `rxToPos`):
  - নাম আসে master বা কাস্টম থেকে।
  - দোকানের নিজের লিংক করা ওষুধ থাকলে বিক্রি হয় সেটা দিয়ে।
  - না থাকলে দেখায় "তালিকার বাইরের ওষুধ" বা "আপনার তালিকায় নেই", সাথে বিকল্প (একই জেনেরিক আর শক্তির ওষুধ, যা এই দোকানে স্টকে আছে) আর "আনিয়ে দেব / কাছে খুঁজুন"।
  - আগে এখানে একটা বাগ ছিল: ডাক্তার master থেকে এমন ওষুধ লিখলে যেটা দোকানে নেই, সেটার নামই দেখাত না।
- **Supplier** (`portals/supplier/Catalog.jsx`):
  - পণ্য-তালিকা এখন master থেকে আসে। আগে আসত একটা দোকানের তালিকা থেকে।
  - নতুন ঘর: "একটা পণ্য যোগ — সব ওষুধের তালিকায় খুঁজুন"।
  - না পেলে "নতুন পণ্য" যোগ করা যায় নিজের দরসহ। পাশে লেখা থাকে "আপনার লেখা — Admin দেখছেন"।
  - "কোম্পানি যোগ" করলে সেই কোম্পানির সব পণ্য master থেকে আসে (দর ধরা হয় MRP-র প্রায় ৮০%, পরে বদলানো যায়)।
- **ফার্মেসির "নতুন ওষুধ যোগ" — আগের চেয়ে কম কাজ:**
  - প্রথম ট্যাব "দরকারি তথ্য *"-এ শুধু ব্র্যান্ড, জেনেরিক আর বিক্রির দাম (MRP) বাধ্যতামূলক। কেনা দামও এখানেই, তবে ঐচ্ছিক।
  - বাকি সব আলাদা ট্যাবে, নম্বর ছাড়া: প্যাকেট, স্টক ও তাক, ছাড় ও কম দাম, প্রেসক্রিপশন ও রাখা, ওষুধ জানুন, কোড ও বারকোড।
  - সব ঐচ্ছিক ঘরে লেখা থাকে "— ঐচ্ছিক"। না দিলে স্বাভাবিক মান বসে যায়।
  - Master থেকে বাছলে দামও বসে যায় — শুধু "সেভ করুন"।
  - Admin-এর বিস্তারিত পাতা আগের মতোই পুরোটা থাকছে (মালিকের সিদ্ধান্ত)।
- **যাচাই (১৫ নভেম্বর):**
  - Histacin master থেকে বাছা → প্রথম পাতাতেই সেভ।
  - ডাক্তার Ketorin 1 লিখে প্রেসক্রিপশন দিলেন → ফার্মেসির POS-এ কোড 6EZK6J দিলে দেখায় "Ketorin 1 · তালিকার বাইরের ওষুধ" → Admin অনুমোদন দিলেন, দেখে-নেওয়ার পাতায় ডাক্তারের লেখা তথ্য আগে থেকে বসানো ছিল → ওষুধটা master-এর সাথে জুড়ে গেল।
  - Supplier: Moxacil এক চাপে যোগ হলো; Renova Gel নিজে লেখা পণ্য হিসেবে যোগ হলো, Admin-এর জমায় গেল।
  - Build পাস করেছে। পরীক্ষার ডেটা মুছে দেওয়া হয়েছে।

## 16. "ওষুধ যোগ" — একটাই drawer, সহজ ফর্ম (২০২৬-১১-১৫, মালিকের অনুরোধে)
পুরোনো ৭-ট্যাবের "নতুন ওষুধ যোগ" পাতা ফার্মেসির কাছে জটিল লাগছিল, আর সেটা "তালিকা থেকে যোগ" drawer-এর থেকে আলাদা দেখাত। এখন:
- **একটাই বোতাম "ওষুধ যোগ"**, যা একটা drawer খোলে:
  - **আগে খোঁজা** — master-এর প্রথম ৫০টা দেখায়।
  - **পেলে** → আগের "তালিকা থেকে যোগ" পাতা: প্যাকেট আর দাম আগে থেকে বসানো, শুধু দেখে নিয়ে "যোগ করুন"।
  - **না পেলে** → "“xxx” তালিকায় নেই? নতুন ওষুধ হিসেবে যোগ করুন" → ছোট ফর্ম (`portals/pharmacy/NewMedicineForm.jsx`)।
- **নতুন ওষুধের ফর্মে মাত্র ৩টা ট্যাব:**
  - **দরকারি \***: ব্র্যান্ড, জেনেরিক, শক্তি, রূপ, কোম্পানি। **বিক্রির দামের একটাই ঘর**, সাথে ইউনিট বাছার ঘর ("৳৩০ প্রতি [স্ট্রিপ]"); বক্স আর ট্যাবলেটের দাম নিজে হিসাব হয়। কেনা দাম ঐচ্ছিক — দিলে লাভের হিসাবও দেখায়। আর Rx / নিয়ন্ত্রিত-র দুটো টিক।
  - **আরও (ঐচ্ছিক)**: ধরন, প্যাকেট (রূপ অনুযায়ী আগে থেকে বাছা থাকে), তাক, কত কমলে আবার কিনবেন।
  - **ওষুধ জানুন (ঐচ্ছিক)**।
- **বাধ্যতামূলক শুধু তিনটা:** ব্র্যান্ড, জেনেরিক আর বিক্রির দাম।
- **ফর্ম থেকে যা সরানো হয়েছে বা নিজে বসে:**
  - SKU নিজে বসে।
  - বারকোড পরে POS-এ স্ক্যান করলে জুড়ে যায়।
  - সর্বনিম্ন দাম আর সর্বোচ্চ ছাড় দোকানের সেটিংস থেকে আসে, পরে ওষুধের পাতা থেকে বদলানো যায়।
- **নতুন ফর্মে master-এর কোনো নাম লিখলে** সেখানেই বলে দেয় "সবার তালিকায় আছে — তালিকা থেকে নিন"। একই ওষুধ দুবার তৈরি হয় না।
- **পুরোনো লিংক:** `/pharmacy/medicines/new`, মেনুর "ওষুধ যোগ", কেনার পাতা আর প্যাকেটের পাতা — সব এখন এই drawer খোলে (`?add=1`)। পুরোনো `MedicineForm.jsx` মুছে দেওয়া হয়েছে।
- **Admin-এর বিস্তারিত পাতা আগের মতোই আছে**, আর একই রকম drawer হওয়ায় সব জায়গা একরকম দেখায়।
- **যাচাই:**
  - পুরোনো লিংক drawer-এ নিয়ে যায়।
  - "Ketorin 1" না পেয়ে নতুন ফর্ম খুলল; ৳৩০ প্রতি স্ট্রিপ দিলে প্রতি ট্যাবলেট ৳৩ হিসাব হলো; Admin-এর রিভিউতে গেল।
  - নতুন ফর্মে "Alatrol 10" লিখতেই "তালিকা থেকে নিন" এলো।
  - ফোনের মাপে (৩৭৫px) পাশে বেরিয়ে যায় না।
  - Build পাস করেছে।

## তাক বাছাই — এক বাক্স (২০২৬-১১-২১)
- তাকের সব ঘর এখন একই বাক্স `RackPicker` (`src/portals/pharmacy/RackPicker.jsx`, ভেতরে `ui/ComboSelect`)। চারটা জায়গায়:
  - নতুন ওষুধ ফর্ম।
  - তালিকা থেকে ওষুধ তোলার সেটআপ।
  - ওষুধ এডিট।
  - একসাথে অনেক ওষুধে "তাক বদল"।
- **কী করে:**
  - বাক্স খুললে দোকানের আগের তাকগুলো দেখায়, বেশি ব্যবহৃতটা আগে। লিখলে মিলিয়ে দেখায়।
  - মিল না পেলে "+ 'ফ্রিজ ১' — নতুন তাক"।
  - ইংরেজি কোড বড় হাতের অক্ষরে বসে (a-01 → A-01)। বাংলা যেমন লেখা তেমনই থাকে।
- **নিচের পরামর্শ:** "ছোট নাম ভালো — যেমন A-01, ফ্রিজ-১"। নাম ১৪ অক্ষরের বেশি হলে হলুদ লেখা আসে: "বিক্রির কার্ডে শেষে কেটে (…) দেখাবে, কার্টে পুরো দেখাবে"। কোনো কিছু আটকায় না।
- **কেন:** একই তাক যেন দুইভাবে লেখা না হয় ("Fridge 1" / "ফ্রিজ ১")। গোনা (`StockCount`) আর লেবেলে তাক অনুযায়ী ভাগ ঠিক থাকে।
- **শেয়ার করা অংশে ঠিক করা:** `ComboSelect`-এ ভরা বাক্স আবার চাপলে পুরোনো লেখা বাছাই হয়ে যায়, তাই নতুন লেখা পুরোনোর পাশে জুড়ে যায় না।
- **Backend:** আলাদা টেবিল লাগবে না। `GET /api/v1/pharmacy/racks` = এই দোকানের `pharmacy_medicines.rack` distinct + count (অথবা পরে `pharmacy_racks` টেবিল, যদি তাকের ক্রম বা ছবি লাগে)।
- **যাচাই:** ফোন ৩৭৫px-এ তালিকা খুলল (A-01, B-02 …), "ফ্রিজ ১" নতুন হিসেবে বসল, লম্বা নামে হলুদ পরামর্শ এল, আবার চাপলে বদলানো গেল। Build পাস।


### ২০২৬-১১-২২ — ডেমো তাকে আরও ১৮টা রোজকার ওষুধ
ডেমো দোকানে (Shifa) এখন ৩৬টা ওষুধ (আগে ১৮)। নতুন (id ১৯–৩৮, ২৯ / ৩৬ বাদ), প্রতিটায় স্টকের ব্যাচ (কিছু কম, কিছু মেয়াদ কাছে — বাস্তব তাকের মতো):
- জ্বর / ব্যথা: Napa Rapid, Clofenac 50, Tufnil 200
- এলার্জি: Fenadin 120
- গ্যাস্ট্রিক / বমি: Pantonix 20, Omidon 10, Emistat 8
- অ্যান্টিবায়োটিক (Rx): Levox 500
- প্রেশার / হার্ট: Indever 10, Osartil 50, Amdocal 5, Atova 10, Ecosprin 75
- ডায়াবেটিস: Amaryl 2
- ভিটামিন: Neuro-B, Bextram Gold
- সিরাপ: Adovas Syrup 100 ml · ওষুধ নয়: Hexisol Hand Rub 250 ml

ইচ্ছা করে **যোগ করা হয়নি**: Alatrol, Losectil, Cef-3, Calbo-D, Amodis (এগুলো "দোকানে তোলা নেই — মূল তালিকায় আছে" ডেমোর জন্য), Ace 500, Tofen (ইমপোর্ট আর নতুন ওষুধের অনুরোধ ডেমোতে), Moxacil, Ciprocin (ডাক্তারের তালিকায় অন্য id-তে আছে)।

কাউন্টারে: খোঁজ না দিলে গ্রিডে দোকানের **সবচেয়ে বেশি বিক্রি হওয়া ২০টা** দেখায় (`fastMovers`)। নতুনগুলো ২–৩ অক্ষর লিখলেই আসে, বিক্রি হলে গ্রিডেও উঠবে। সব ওষুধ দেখতে: ওষুধের তালিকা / স্টক পাতা। মূল তালিকায় (Admin) নিজে থেকে যোগ হয় (`buildMaster`)। Store KEY v94।
