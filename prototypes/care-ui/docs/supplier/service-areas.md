# ডেলিভারি এলাকা / Service areas
**Portal:** Supplier · **Menu:** এলাকা · **Routes:** `/supplier/areas` · **Who:** owner, zone manager · **Plan/add-on:** free · **MVP phase:** 2

## 1. What it does
The areas the supplier delivers to, picked from the admin Location Master (Division → District → Upazila → Area). Zone-visibility requests from pharmacies in these areas appear in the demand feed ("এই এলাকার চাহিদা এখন আপনার কাছে আসবে"). New area names go to the admin queue.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Area list (path chips "Dhaka → Mirpur → Mirpur 10") | current areas | remove |
| "নতুন ডেলিভারি এলাকা" picker | tree picker; free text → suggestion | add |
| EmptyState "এখনো কোনো এলাকা যোগ করা হয়নি" | — | add |

## 3. User flows
1. Add Pallabi → demand from Pallabi pharmacies with `zone` visibility shows up.
2. Type "Mirpur 12 (Bus stand)" (missing) → admin suggestion AS-31 → approved later → selectable.

## 4. Business rules
- Areas reference `locations` ids (prototype stores path strings).
- Selecting an upazila covers all its areas (proposal).
- Team member territories should be within service areas (warning only).

## 5. Data (tables & key columns)
`supplier_service_areas` (supplier_org_id, location_id, added_at) — unique pair; `location_suggestions` for new names.

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/supplier/service-areas` | — | list | supplier user |
| POST | `/api/v1/supplier/service-areas` | `{ location_id }` | row | owner/zone (`bizSet supplierZones`) |
| DELETE | `/api/v1/supplier/service-areas/{id}` | — | 204 | owner/zone |

## 7. Backend responsibilities (not visible on screen)
- Demand visibility query joins request outlet location ancestry with service areas (materialised path prefix match).
- Cache per supplier; bust on change.

## 8. Integrations with other modules
Demand feed, insights (demand by zone), admin locations, partner/admin coverage.

## 9. Edge cases
- Location merged by admin → service area re-pointed.

## 10. Open questions
- Delivery days/time per area (profile has one global "শনি–বৃহস্পতি, দিনে ২ বার").

## 11. Prototype reference
`src/portals/supplier/ServiceAreas.jsx`, `trade.js` (`supplierZones`), `business.js` (`adm_locations`).
