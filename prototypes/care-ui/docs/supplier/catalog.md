# পণ্যের তালিকা / Product catalog
**Portal:** Supplier · **Menu:** ক্যাটালগ · **Routes:** `/supplier/catalog` · **Who:** owner, office · **Plan/add-on:** free · **MVP phase:** 2

## 1. What it does
The list of products the supplier distributes, taken from the **global medicine master** by company (e.g. Beximco, Square): trade rate per pack unit, minimum order quantity and "পাওয়া যাচ্ছে" on/off. Rates prefill offers; unavailable items show "পাওয়া যাচ্ছে না" in the demand feed.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Company chips + "কোম্পানি যোগ" | add all products of a company from the master | add |
| Product rows | brand, pack unit (Box), rate, min qty, available toggle | edit rate (FormPopover), toggle |
| Search | `searchMeds` | — |
| EmptyStates | "এই নামে কোনো পণ্য নেই", "এখনো কোনো পণ্য নেই" | — |

## 3. User flows
1. Supplier adds company "Incepta" → all Incepta global medicines added with default rate (≈ cost × pack × 0.97 demo) → office edits rates.
2. Ceevit out of stock → toggle off → "স্টক শেষ — চাহিদার পাতায় দেখাবে “পাওয়া যাচ্ছে না”".

## 4. Business rules
- Catalog items reference `global_medicines` (no free-text products); companies list on profile (`sup_profile.companies`) drives which demand is relevant.
- Rate is per pack unit (first pack level) and private to the supplier; may be overridden per pharmacy via deals/terms.
- Min qty enforced on offers (warning).

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `supplier_catalog_items` (= `sup_catalog`) | id, supplier_org_id, global_medicine_id, unit, rate, min_qty, available | unique (supplier_org_id, global_medicine_id) |
| `supplier_companies` | supplier_org_id, manufacturer_id | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/supplier/catalog?q=` | — | items | supplier user |
| POST | `/api/v1/supplier/catalog/companies` | `{ manufacturer_id }` | added items | owner/office (`bizSet sup_profile` + `sup_catalog`) |
| PATCH | `/api/v1/supplier/catalog/{id}` | rate, min_qty, available | item | owner/office (`bizUpdate sup_catalog`) |

## 7. Backend responsibilities (not visible on screen)
- Bulk add in one transaction; idempotent per medicine.
- `GlobalMedicineUpdated`/merged → catalog references re-pointed.
- Availability change → demand feed cache bust.

## 8. Integrations with other modules
Demand feed (offer prefill, availability), deals (medicine picker), MRP feed, admin medicine master.

## 9. Edge cases
- Medicine merged in master → item moves to the surviving id.

## 10. Open questions
- Supplier stock quantities (real inventory) — not in scope; only available flag.

## 11. Prototype reference
`src/portals/supplier/Catalog.jsx`, `business.js` (`sup_catalog`, `sup_profile.companies`).
