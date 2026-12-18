# চাহিদার বিশ্লেষণ / Demand insights (Pro)
**Portal:** Supplier · **Menu:** চাহিদার বিশ্লেষণ (tag Pro) · **Routes:** `/supplier/insights` · **Who:** owner, zone manager · **Plan/add-on:** `sup_insights` add-on (৳1500/মাস); 30-day free trial as a reward for 5+ connected pharmacies · **MVP phase:** 3

## 1. What it does
"কোন এলাকায় কোন ওষুধ বেশি চাওয়া হচ্ছে": aggregated, anonymous demand by zone and medicine from requests, lost-demand (out-of-stock) records and community "searched but not found" counts — so a distributor knows where to push stock and which brands lose to generics. Never shows an individual pharmacy's sales or a patient.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Locked card (no add-on) | preview + "৩০ দিন ফ্রি চালু করুন" (if eligible) | start trial (`bizSet sup_insightsTrial`) |
| Demand by zone bars | Mirpur 10 86 · Mirpur 2 72 · Mirpur 11 64 · Pallabi 51 · Kazipara 38 | — |
| Top medicines / brand vs generic | ranked lists | — |

## 3. User flows
1. Supplier with 5+ connected pharmacies → trial button → 30 days on → after trial, subscribe or lock.
2. Zone manager sees Mirpur 2 demand rising → plans MR visits and a deal.

## 4. Business rules
- Aggregates only; cells with fewer than 3 pharmacies hidden (k-anonymity).
- Data window 30/90 days; refresh nightly.
- Trial once per supplier.

## 5. Data (tables & key columns)
`demand_zone_daily` (= `sup_demandZones`: location_id, medicine_id, date, requests, lost_demand, searches), `supplier_insight_subscriptions` (supplier_org_id, trial_started_at, trial_ends_at, active).

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/supplier/insights?days=30` | — | zones, medicines, split | owner/zone + `EnsureAddon:sup_insights` |
| POST | `/api/v1/supplier/insights/trial` | — | trial | owner (eligibility check) |

## 7. Backend responsibilities (not visible on screen)
- `DemandAggregationJob` nightly from supplier requests, pharmacy requests (`requests`, `net_recordDemand`), community `cp_searches`.
- Eligibility: count connected links ≥ 5.

## 8. Integrations with other modules
Demand feed, pharmacy requests & lost demand, community local demand, billing (add-on).

## 9. Edge cases
- Small towns with 1–2 pharmacies → mostly hidden by k-anonymity.

## 10. Open questions
- Price, and whether pharmacies must opt in to their demand being aggregated for suppliers.

## 11. Prototype reference
`src/portals/supplier/Insights.jsx`, `business.js` (`sup_demandZones`, `sup_insightsTrial`, `adm_addons.sup_insights`), `communityPlus.js` (`cp_searches`).
