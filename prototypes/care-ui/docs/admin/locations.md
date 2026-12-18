# এলাকার তালিকা / Location Master
**Portal:** Admin · **Menu:** এলাকা → বিভাগ → এলাকা · নতুন এলাকা/বাজার · জোন · **Routes:** `/admin/locations?tab=tree|queue|zones` · **Who:** Super Admin, Support, Curator · **Plan/add-on:** — · **MVP phase:** 1

## 1. What it does
Keeps one clean address tree for Bangladesh — **Division → District → Upazila → Area / Market** — that every form uses (pharmacy setup, supplier service areas, patient address, partner territory, community area). People can type a new area/market; it waits in a queue for admin to **approve** (added under its upazila) or **merge** (the spelling becomes an alias of an existing area, e.g. "Pallobi" → Pallabi). **Zones** group areas for sales/coverage (Mirpur Zone, Rangpur North).

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Tab বিভাগ → এলাকা | expandable tree with counts; add child at any level | "যোগ" FormPopover (name, type) |
| Tab নতুন এলাকা/বাজার | suggestions: name, type (area/market), parent path, by whom, how many times typed, similar existing name | "এলাকার তালিকায় যোগ" (edit name) / merge with similar / "বাতিল" |
| Tab জোন | zone name, areas, pharmacy count | "নতুন জোন" |

## 3. User flows
1. Supplier types "Mirpur 12 (Bus stand)" in service areas → not in list → suggestion AS-31 (count 4) → admin approves as "Mirpur 12" → `adm_approveArea` adds under Mirpur upazila → everyone can pick it.
2. "Kazi Para" typed by Maa Pharmacy → similar "Kazipara" → merge (`adm_mergeArea`) → alias; records re-linked.
3. Admin creates zone "Mirpur Zone" with 5 areas → used in network growth coverage and supplier insights.

## 4. Business rules
- Levels and types: division, district, upazila (also city corporation thana), area, market (`market: true` on an area node).
- Names stored in English + Bangla (`name_bn`); aliases for spellings.
- A suggestion is created once per (name normalised, parent) and counts repeats.
- Merge never deletes; it adds an alias and re-points rows that used the free text.
- Exact location (lat/lng) only for shops; community/patients show area only ("never show exact location").

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `locations` | id, parent_id, type, name, name_bn, aliases json, is_market, lat, lng, active | nested set or materialised path `path` for subtree queries |
| `location_suggestions` | id, name, type, parent_id, parent_path, suggested_by_type/id, label, count, similar_location_id, status (pending/approved/merged/rejected), final_name, merged_into_id, decided_by, decided_at | |
| `zones` | id, name, area_ids json / pivot `zone_locations`, pharmacies_count | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/locations/tree` | `?parent=` | nodes | public (cached) |
| GET | `/api/v1/locations/search?q=` | — | matches incl. aliases | public |
| POST | `/api/v1/admin/locations` | `{ parent_id, name, name_bn, type }` | node | admin (`adm_addLocation`) |
| POST | `/api/v1/location-suggestions` | `{ name, type, parent_id }` | suggestion | any auth (forms) |
| GET | `/api/v1/admin/location-suggestions?status=pending` | — | list | admin |
| POST | `/api/v1/admin/location-suggestions/{id}/approve` | `{ name }` | node | admin (`adm_approveArea`) |
| POST | `/api/v1/admin/location-suggestions/{id}/merge` | `{ target_id }` | 204 | admin (`adm_mergeArea`) |
| POST | `/api/v1/admin/location-suggestions/{id}/reject` | — | 204 | admin |
| CRUD | `/api/v1/admin/zones` | name, area_ids | zone | admin (`bizAdd adm_zones`) |

## 7. Backend responsibilities (not visible on screen)
- Cache tree (24 h, bust on change); seed full BD admin units (8 divisions, 64 districts, 495 upazilas) at install.
- Merge job re-links `organizations.location_id`, `outlets.location_id`, `supplier_service_areas`, `patients.area_id` where free text matched.
- Audit add/approve/merge/reject, zone changes.

## 8. Integrations with other modules
Onboarding, supplier service areas, partner territory, patient address, community areas & local demand, network growth coverage map, supplier demand zones.

## 9. Edge cases
- Same area name in two districts (e.g. "Station Market") → distinguished by parent path.
- Suggestion parent itself missing → admin adds upazila first.

## 10. Open questions
- Use BBS geo codes as ids?
- Should zones be per supplier (their own territories) or platform-wide only?

## 11. Prototype reference
`src/portals/admin/Locations.jsx`, `business.js` (`adm_locations`, `adm_zones`, `adm_areaSuggestions`, `adm_addLocation`, `adm_approveArea`, `adm_mergeArea`, `addToTree`), `src/Onboarding.jsx` (uses `adm_locations`), `src/portals/supplier/ServiceAreas.jsx`.
