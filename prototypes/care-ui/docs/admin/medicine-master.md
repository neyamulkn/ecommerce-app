# ওষুধের তালিকা / Medicine Master (Global)
**Portal:** Admin · **Menu:** ওষুধের তালিকা → ওষুধ · ক্যাটাগরি · জেনেরিক · কোম্পানি · ধরন · একক · প্যাকেট · ফার্মেসির জমা · DGDA ইমপোর্ট · MRP · **Routes:** `/admin/master?tab=medicines|categories|generics|manufacturers|units|submissions|mrp` · **Who:** Medicine Curator, Super Admin · **Plan/add-on:** — · **MVP phase:** 1

## 1. What it does
The **one global medicine catalogue** every pharmacy starts from (setup wizard, "ওষুধ যোগ", POS quick add, Rx builder, supplier catalog). Curators keep brand names exactly as on the box, Bangla pronunciation (`nameBn`) and common spellings (`aliases`) for search, generic, strength, dosage form, company, MRP per smallest unit, DGDA registration, Rx-only / controlled flags, category and pack templates. Pharmacies' own additions arrive as **submissions** to approve / merge / keep private / reject. DGDA's registered list and price notices come in as imports and an **MRP change queue**.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Tab ওষুধ | table: ব্র্যান্ড নাম, বাংলা উচ্চারণ, জেনেরিক, শক্তি, ধরন, ক্যাটাগরি, কোম্পানি, MRP (প্রতি একক), DGDA; chips সব / বাংলা নাম নেই | row → FormDrawer edit |
| "সবার তালিকায় ওষুধ যোগ" FormDrawer | brand (বাক্সে যেমন লেখা), nameBn + "স্বয়ংক্রিয় প্রস্তাব", aliases (কমা দিয়ে), generic, strength, form, company, MRP (প্রতি ছোট একক), category, Rx/OTC, controlled | সেভ |
| Tab ক্যাটাগরি | name, bn, count, "নতুন ওষুধে সাধারণত" OTC / Rx default, pending suggestions from pharmacies | add / "মেলান" (merge) |
| Tab জেনেরিক | name, class (e.g. Benzodiazepine (Controlled)) | "নতুন জেনেরিক" |
| Tab কোম্পানি | manufacturer, short, products | "নতুন কোম্পানি" |
| Tab ধরন · একক · প্যাকেট | dosage forms list, units (pack/base, global), pack templates (Box 100 → Strip 10 → Tablet 1) | add |
| Tab ফার্মেসির জমা | pharmacy-added medicines/units (incl. `sales_masterSubmissions`) with possible duplicate | approve / merge / private / reject |
| Tab DGDA · MRP | MRP queue (old → new, source) + DGDA file imports (rows, added, changed, status) | প্রকাশ করুন / বাতিল; upload → "চালু করুন" |

## 3. User flows
1. **Pharmacy submission:** Shifa adds "Tofen 1 mg" not in master → private medicine in its catalog + submission MS-41 → curator checks → approve (`adm_decideSubmission(sub,'approve')` → new global row; pharmacy record linked) / merge with existing (record re-linked, old name becomes alias) / private (stays only for that pharmacy) / reject (reason to pharmacy).
2. **Duplicate:** "Napa500mg Tab" flagged `duplicateOf: 1` → merge → alias "Napa500mg Tab" on Napa 500.
3. **DGDA import:** upload `DGDA_registered_allopathic_Nov2026.xlsx` → job parses → status `review` (rows, added, changed) → curator "চালু করুন" → new medicines added, price changes pushed to the MRP queue.
4. **MRP change:** queue item Napa 500 ৳1.2 → ৳1.5 (DGDA price notice) → "প্রকাশ করুন" → global MRP updated with effective date → every pharmacy stocking it gets a notification and a Price Update suggestion (never auto-changes the shop's selling price).
5. **Category merge:** pharmacy-suggested "Gastric & Acidity" → merge into "Gastric" (`adm_mergeCategory`) → old becomes alias, medicines move.

## 4. Business rules
- Brand as printed is the main name; `nameBn` approved by a curator (auto suggestion never saved without review).
- MRP stored per smallest (base) unit; pack chain from template; strength + form + company + generic required.
- `controlled: true` (e.g. Rivotril 0.5 / Clonazepam) forces Rx-only + controlled register at POS and qty limits.
- Category has `rxDefault` (new medicines in it default to Rx-only) and `controlled` flag.
- Submissions decisions: approve | merge | private | reject (stored per submission id, works for submissions from any source).
- Merge never deletes: losing record kept as alias / `merged_into`.
- MRP queue item statuses: pending → published | rejected; sources: DGDA notice, manufacturer price list, distributor (from `sup_publishMrp`).
- A global change never overwrites a tenant's own fields (selling price, rack, reorder, preferred POS unit); it only updates reference fields and raises suggestions.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `global_medicines` | id, brand, name_bn, aliases json, generic_id, strength, form_id, company_id, category_id, mrp_base, pack_template_id, rx, controlled, dgda_reg_no, dgda (bool), status, merged_into_id | global; unique (brand, strength, form_id, company_id); soft delete |
| `generics` | id, name, name_bn, class, controlled | |
| `manufacturers` | id, name, short, products_count | |
| `dosage_forms` | id, name | |
| `units` | id, name, kind (pack/base), scope (global/tenant), organization_id (tenant custom) | custom units = `sales_customUnits` |
| `pack_templates` | id, name, levels json [{unit, base}] | |
| `categories` | id, name, name_bn, parent_id, rx_default, controlled, active, merged_into_id, suggested_by_org_id, pending | |
| `master_submissions` | id, organization_id, type (medicine/unit/category), payload json, duplicate_of_id, status, decision, merge_with_id, note, decided_by, decided_at | |
| `mrp_changes` | id, global_medicine_id, old_mrp, new_mrp, source, source_ref, effective_on, status, published_by, published_at | |
| `dgda_imports` | id, file_id, rows, added, changed, status (review/applied/failed), applied_at, by | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/admin/global-medicines?q=&missing_bn=1` | — | paginated | curator |
| POST / PATCH | `/api/v1/admin/global-medicines` `/{id}` | fields above | row | curator (`bizAdd/bizUpdate adm_globalMedicines`) |
| POST | `/api/v1/admin/global-medicines/{id}/merge` | `{ into_id }` | 204 | curator |
| CRUD | `/api/v1/admin/categories` | name, bn, rx_default | row | curator |
| POST | `/api/v1/admin/categories/{id}/merge` | `{ into_id }` | 204 | curator (`adm_mergeCategory`) |
| CRUD | `/api/v1/admin/generics`, `/manufacturers`, `/dosage-forms`, `/units`, `/pack-templates` | — | rows | curator |
| GET | `/api/v1/admin/submissions?status=open` | — | list | curator (`allSubmissions`) |
| POST | `/api/v1/admin/submissions/{id}/decide` | `{ decision, merge_with, note }` | row | curator (`adm_decideSubmission`) |
| GET | `/api/v1/admin/mrp-changes?status=pending` | — | list | curator |
| POST | `/api/v1/admin/mrp-changes/{id}/publish` / `/reject` | `{ effective_on }` | row | curator |
| POST | `/api/v1/admin/dgda-imports` → `/{id}/apply` | file_id | import | curator |
| GET | `/api/v1/global-medicines/search` | q | rows | any auth (wizard, add medicine, Rx builder) |

## 7. Backend responsibilities (not visible on screen)
- `DgdaImportJob` (queue `imports`): parse 30k rows, diff by DGDA reg no, produce added/changed counts, write MRP changes as pending.
- `MrpPublished` event → listener finds tenants with that medicine → bell + optional SMS to owner → creates a Price Update suggestion (`price_update_suggestions`).
- `GlobalMedicineUpdated` → re-index search columns, propagate reference fields to linked tenant medicines (not tenant-owned fields).
- Merge in a transaction: re-point `medicines.global_medicine_id`, add alias, mark merged.
- Audit every create/edit/merge/publish/reject/import apply.
- Cache the global master (search) and bust on change.

## 8. Integrations with other modules
Setup wizard (pick medicines), pharmacy medicines-catalog / packaging-units / price-update, POS quick add (creates a submission), supplier catalog & `sup_publishMrp`, doctor Rx builder (`doc_catalog`), patient/landing search, AI Rx scan matching, `cross/search-names.md`.

## 9. Edge cases
- Same brand, different strength/form → separate rows.
- DGDA file with renamed columns → import fails with a clear error, nothing applied.
- MRP decreases → pharmacies with old stock at higher MRP must relabel/sell at new MRP (notification text says so).
- Submission from a pharmacy that later leaves → private medicine stays with that tenant's data.

## 10. Open questions
- DGDA data source/format and update frequency.
- Should OTC/Rx flag edits by curator need a second reviewer (clinical)?
- Is the effective date of an MRP change honoured automatically on that date (job) or immediately?

## 11. Prototype reference
`src/portals/admin/MedicineMaster.jsx`, `business.js` (`adm_globalMedicines` g1–g10, `adm_generics`, `adm_manufacturers`, `adm_forms`, `adm_units`, `adm_packTemplates`, `adm_categories`, `adm_submissions`, `adm_submissionDecisions`, `adm_mrpQueue`, `adm_dgdaImports`, `adm_decideSubmission`, `adm_mergeCategory`), `selectors.js` (`allSubmissions`), `pharmacySales.js` (`sales_masterSubmissions`, `sales_customUnits`, `submitCustomUnit`), `src/lib/names.js` (`suggestBn`).


## ওষুধের ছবি (২০২৬-১১-২২)
- **Admin:** ওষুধ যোগ / বদল / ফার্মেসির জমা দেখা — "পরিচয়" ট্যাবে **ছবি** (ছবি তুলুন / আপলোড, বদলান, মুছুন)। এটাই সবার তালিকার ছবি: সব ফার্মেসি (POS কার্ড, দ্রুত তালিকা), ডাক্তার আর রোগী দেখেন। বদলালে যে দোকানগুলো ওষুধটা রাখে তাদের কাছেও যায় (দোকানের নিজের তোলা ছবি থাকলে সেটাই আগে দেখায়)।
- **দোকান নতুন ওষুধ যোগ করলে** (ওষুধ যোগ → তালিকায় নেই → নতুন, অথবা অজানা চাওয়া → নতুন ওষুধ): ফর্মে **ছবি (ঐচ্ছিক)**। ছবিটা দোকানে তখনই দেখায়, আর জমার সাথে Admin-এর কাছে যায়।
- **Admin জমা দেখলে** দোকানের তোলা ছবি আগেই বসানো থাকে ("দোকানের তোলা ছবি — ঠিক থাকলে রাখুন, না হলে বদলান"); "সবার তালিকায় তুলুন" চাপলে সেটাই master-এর ছবি। ড্রয়ার না খুলে সরাসরি অনুমোদন করলেও দোকানের ছবিটা যায়।
- একই ফর্ম-ঘর সব জায়গায়: `ui/MedPack.jsx` `PhotoField` (ফোনে ক্যামেরা, PC-তে ফাইল; ছোট JPEG)। আগের মতো দোকান নিজের যেকোনো ওষুধের পাতায় নিজের ছবি দিতে পারে (শুধু নিজের দোকানে)।
- **ক্যাটাগরির ছবি (২০২৬-১১-২২):** ক্যাটাগরি তালিকায় প্রতিটা সারিতে **ছবি** বোতাম → এই ধরনের ওষুধ বোঝায় এমন একটা ছবি (জ্বরে থার্মোমিটার ইত্যাদি)। যে ওষুধের নিজের ছবি নেই, POS-এ তার জায়গায় এটা দেখায় (কার্ডে, দ্রুত তালিকায়)। না দিলে ক্যাটাগরির রঙে আঁকা প্যাকেট।
- **ছবির মাপ — সবসময় চারকোনা (২০২৬-১১-২২):** যে সাইজের ছবিই দিন (ফোনের ছবি, লম্বা বোতল, চওড়া বক্স), সিস্টেম নিজে **৩০০×৩০০ সাদা পটভূমিতে** বসায় — প্যাক পুরোটা ভেতরে, কাটে না, চারপাশে একটু সাদা ফাঁক। POS কার্ড, দ্রুত তালিকা, অনলাইন দোকান — সব জায়গায় একই ছবি সমান দেখায়। Admin-এর ওষুধ, ক্যাটাগরি, দোকানের নতুন ওষুধ, দোকানের নিজের ছবি — সব আপলোডে একই নিয়ম (`ui/MedPack.jsx` `squareImage`)। ভালো ছবির জন্য: সাদা কাগজের ওপর প্যাক, সামনের দিক, নাম পড়া যায়।
