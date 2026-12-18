# ইউনিট ও প্যাকেজিং / Units & Packaging
**Portal:** Pharmacy · **Menu:** ওষুধ → ইউনিট ও প্যাকেজিং · **Routes:** `/pharmacy/packaging` (`?med=ID` opens one medicine) · **Who:** MGMT, store, inventory_manager, purchase_manager (`BACK`) · **Plan/add-on:** all plans · **MVP phase:** 1 (custom units → Admin mapping = 2)

## 1. What it does
Defines how each medicine is packed — a **pack chain** from biggest to smallest unit (১ বক্স = ১০ স্ট্রিপ = ১০০ ট্যাবলেট) — set once per medicine and never asked again at purchase or sale. Stock is always stored in the smallest (**base**) unit, so a pack change creates a new **pack version** without touching old sales/purchases. The page also lists global units, the tenant's own custom units (Private / Pending / Mapped by Admin) and ready-made pack templates (20×10 Tablet, 10×6 Capsule, Carton → 24 Bottle …). It sets which units are sellable and purchasable, and the preferred POS unit.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| ChipTabs: ইউনিট | global unit list + "নিজের ইউনিট" list with status badge | "নিজের ইউনিট" FormPopover (name, Bangla name, send to Admin?) |
| ChipTabs: প্যাকেটের ছাঁচ | templates with conversion text, "Nটি ওষুধ ব্যবহার করছে" | "এই ছাঁচে নতুন ওষুধ" → "ওষুধ যোগ" drawer (`/pharmacy/medicines?add=1`; প্যাকেট নতুন ফর্মের "আরও" ট্যাবে বাছা যায়) |
| ChipTabs: ওষুধের প্যাকেট | pick medicine → current version table (unit, = base qty, sellable ✓), stock in human units, version history | "নতুন প্যাকেট সংস্করণ" |
| FormDrawer "নতুন সংস্করণ — Napa 500" | edit `per` for each level, preview conversion, reason/note (required) | "নতুন সংস্করণ সেভ" |

## 3. User flows
1. **Company changes pack size** (store): ওষুধের প্যাকেট → pick Seclo 20 → "নতুন প্যাকেট সংস্করণ" → Box `per` 10 → 6 → note "কোম্পানি এখন 10×6 প্যাক দিচ্ছে" → save → version 2 becomes current; sellable units filtered to units that still exist.
2. **Custom unit**: ইউনিট → "নিজের ইউনিট" → "Pouch / পাউচ" → keep private (usable only here) or send to Admin → Admin maps it to a global unit (Mapped) or creates a new global unit.
3. **Preferred POS unit**: set per medicine (POS cart "এই ইউনিটে যোগ হবে", or catalog edit) → POS default unit for tap/scan (Napa → Strip). Default when unset: Strip if sellable, else the smallest sellable unit (Sachet, Bottle).

## 4. Business rules
- Pack chain = ordered levels `[{unit, per}]`, biggest → smallest; `base_qty` of a level = product of `per` of all smaller levels; smallest level `base_qty = 1`. Server computes `base_qty`; client sends `per` only.
- Units unique within a chain; every level except the smallest needs integer `per ≥ 1`; at least one sellable unit; purchasable defaults to the top unit.
- Tablets/capsules are never fractional: quantities are integers in base unit everywhere (sale, purchase, count, transfer). Liquids are counted per bottle (base = Bottle), not ml.
- A new version **never** rewrites history: past sale/purchase/movement lines keep their own `unit`, `qty`, `base_qty`, and `pack_version_id`. Stock (base qty) is unchanged by a version change.
- Old-version packs still on the shelf: a box received under v1 (100 tabs) and a box under v2 (60 tabs) are both just base units in stock; "boxes in stock" display uses the current version only (open question for mixed shelves).
- Sellable units after a version change = previous sellable ∩ new units; if empty → smallest unit.
- `pos_unit_code` must be a sellable unit; if a version removes it, it resets to default.
- Barcodes are per (medicine, unit); when a version removes a unit, its barcodes are deactivated (not deleted).
- Custom unit statuses: `private` (tenant only) → `pending` (submitted) → `mapped` (to a global unit) / `rejected`. Glossary words: স্ট্রিপ, ট্যাবলেট, সিরাপ, বক্স (Bangla script); unit codes stay English in data.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `units` (global) | `code` (Tablet, Capsule, Strip, Box, Bottle, Vial, Ampoule, Sachet, Tube, Carton, Pcs, Jar, Inhaler, Drop), `name_bn`, `is_base_capable` | seeded |
| `custom_units` | `id`, `pharmacy_id`, `name`, `name_bn`, `status` (private/pending/mapped/rejected), `mapped_unit_code`, `submission_id` | tenant scope |
| `pack_templates` (global) | `id` (t10x10…), `name`, `levels` json `[{unit, per}]` | Admin-managed |
| `pack_versions` | `id`, `pharmacy_medicine_id`, `version_no`, `note`, `created_by`, `created_at`, `is_current` | unique `(pharmacy_medicine_id, version_no)`; one current per medicine |
| `pack_levels` | `id`, `pack_version_id`, `sort`, `unit_code`, `per`, `base_qty`, `is_sellable`, `is_purchasable` | unique `(pack_version_id, unit_code)` |
| `pharmacy_medicines.current_pack_version_id`, `.pos_unit_code` | | see medicines-catalog.md |
Lines elsewhere (`sale_lines`, `purchase_lines`, `stock_movements`…) carry `unit_code`, `qty`, `base_qty`, `pack_version_id`.

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/units` | — | global units | any |
| GET | `/api/v1/pharmacy/custom-units` | — | `CustomUnitResource[]` | `medicines.view` |
| POST | `/api/v1/pharmacy/custom-units` | `name`, `name_bn`, `submit` bool | `CustomUnitResource` | `medicines.edit` — `addCustomUnit` |
| POST | `/api/v1/pharmacy/custom-units/{id}/submit` | — | `CustomUnitResource` | `medicines.edit` — `submitCustomUnit` |
| GET | `/api/v1/pack-templates` | — | templates with conversion text | any |
| GET | `/api/v1/pharmacy/medicines/{id}/pack-versions` | — | versions with levels | `medicines.view` |
| POST | `/api/v1/pharmacy/medicines/{id}/pack-versions` | `levels[{unit_code, per, is_sellable, is_purchasable}]`, `note` (required) | new current `PackVersionResource` | `medicines.edit` — `addPackVersion` |
| PATCH | `/api/v1/pharmacy/medicines/{id}/pos-unit` | `unit_code` | `MedicineResource` | `pos.sell` / `medicines.edit` |
| POST | `/api/v1/pharmacy/units/convert` | `medicine_id`, `unit_code`, `qty` or `base_qty` | `{ base_qty, parts:[{unit, qty}], text }` | any (helper for imports/integrations) |

## 7. Backend responsibilities (not visible on screen)
- `PackagingService::createVersion()` — FormRequest validates levels; computes `base_qty`; in one transaction: set old `is_current=false`, insert version + levels, update `pharmacy_medicines.current_pack_version_id`, recompute sellable/purchasable sets, reset invalid `pos_unit_code`, deactivate barcodes of removed units.
- `UnitConverter` (single PHP class, mirrors `unitBase` / `splitToUnits` / `humanStock`): `toBase(medicine, unit, qty)`, `split(medicine, baseQty)` biggest-first ("15 Tablet → 1 Strip + 5 Tablet"), `text(baseQty, pack, lang)`. Every module uses it — never inline maths.
- Validation of incoming lines (POS, purchase, transfer, Rx): unit must exist in the medicine's current version (or the `pack_version_id` sent with an offline sale).
- Policy `PackVersionPolicy` (`medicines.edit`). Audit: "Pack version v2 — Seclo 20: 1 Box = 10 Strip → 6 Strip (note)".
- Events: `PackVersionCreated` → bust catalog/POS cache, notify POS devices to refresh catalog (offline cache).
- Caching: pack chain cached with the medicine in the POS catalog payload (ETag per tenant catalog version).

## 8. Integrations with other modules
- **POS**: unit chips, Alt+1/2/3, qty resets to 1 on unit change, availability shown in chosen unit, barcode → unit.
- **Purchase / GRN / Transfers / Stock Count / Rx / Online orders**: convert unit+qty → base with `UnitConverter`.
- **Medicines catalog**: templates are picked in the "ওষুধ যোগ" drawer → new-medicine form → "আরও" tab (old `/medicines/new?tpl=` link now opens the drawer).
- **Admin**: custom unit mapping queue (`master_submissions.kind = unit`), template management.

## 9. Edge cases
- Offline POS sold "1 Box" under v1 while v2 was created online → sync uses the `pack_version_id` stored on the offline line, not the current one.
- Version created while a purchase draft is open → draft re-validates units on save.
- Medicine with stock that is not a whole number of new boxes → fine; display shows "৩ বক্স + ২ স্ট্রিপ".
- Unit renamed by Admin mapping → tenant lines keep `unit_code`; display name comes from mapping.

## 10. Open questions
- Mixed shelf (old 10×10 and new 10×6 boxes at once): should batches remember their pack version so "boxes" are counted per batch?
- Should a pack version need owner approval (it changes counting for staff)?
- Fractional base units for liquids sold by ml (e.g. hospital pharmacies) — out of scope for MVP?

## 11. Prototype reference
- Screen: `src/portals/pharmacy/Packaging.jsx`; helpers `buildPack`, `conversionText`, `packTemplates`, `globalUnits` in `src/mock/slices/pharmacySales.js`; `prefUnit`, `sellUnits`, `splitToUnits` in `src/portals/pharmacy/pos/logic.js`; `unitBase`, `fmtQty`, `humanStock`, `unitName` in `src/lib/format.js`.
- Actions: `addCustomUnit`, `submitCustomUnit`, `addPackVersion` (pharmacySales); `updateCatalogMedicine(id, {posUnit})` from `Pos.jsx` `setPreferred`.
- State: `sales_customUnits` (CU-1 Pouch Pending, CU-2 Jar Mapped, CU-3 Packet Private), `sales_packVersions` (`{ [medicineId]: [{ v, at, pack, note }] }`), `medicines[].pack`, `.sell`, `.purchase`, `.posUnit`.
