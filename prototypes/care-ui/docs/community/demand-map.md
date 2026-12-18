# এলাকার চাহিদা — Local health demand (area aggregates) & pharmacy gap view
**Portal:** Community (+ pharmacy view) · **Menu:** side link "এলাকার চাহিদা" · **Routes:** `/community/demand?area=`, `/community/demand?as=ph` (pharmacy view) · **Who:** any member (area view); pharmacy owner/manager (gap view with link to purchase) · **Plan/add-on:** Free (pharmacy gap view could be a paid insight — open question) · **MVP phase:** 3

## 1. What it does
Shows what an **area** (মিরপুর, পল্লবী, উত্তরা, কাজীপাড়া, রংপুর…) is looking for — **never a person**: most searched medicines that were not found, medicines asked for in community "ওষুধ কোথায় পাব" posts, the pharmacy's own unmet customer requests, the doctor specialties people ask about (শিশু বিশেষজ্ঞ, ডায়াবেটিস ও হরমোন, গাইনি…), and active approved alerts — as simple ranked bars. The pharmacy view shows "আপনার এলাকায় যা খোঁজা হচ্ছে কিন্তু আপনার স্টকে নেই" with a link to `/pharmacy/purchase` so the shop can stock what the area needs. Admin CommunityPulse uses the same aggregates.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Intro line | one-line Bangla explainer (area-level only) | — |
| Area chips | AREA_GROUPS | switch area |
| Medicines section (`RankBars`) | "খোঁজা হচ্ছে কিন্তু পাওয়া যাচ্ছে না" — name + count | — |
| Specialties section | specialty demand counts | → Find doctors |
| Alerts section | approved alerts in the area | open alerts |
| Pharmacy gap (`PharmacyGap`) | demand rows with my stock (has / নেই), only rows with count ≥ 3 | "কিনুন" → `/pharmacy/purchase` |
| Consent/aggregation note | "নাম ছাড়া, এলাকার মোট হিসাব" | — |

## 3. User flows
1. Member opens Demand → area Mirpur → Azithrocin 500 (46), Monas 10 (31), Insulin Mixtard 30 (22)…; specialties শিশু বিশেষজ্ঞ (34)…; alert "মিরপুরে ডেঙ্গু রোগী বাড়ছে".
2. Shifa owner opens `?as=ph` → rows where Shifa stock is 0 → taps "কিনুন" → purchase page prefilled.
3. Weekly job refreshes aggregates; numbers below the minimum are hidden.

## 4. Business rules
- **Area-level only.** Inputs are aggregated before storage: search logs (`found=false`), live `med_avail` posts in the area (1 + helpful count), the area's pharmacy unmet requests (requested/planned; qty > 3 counts 2), question/need-support/experience post tags mapped to specialties, approved alerts.
- **k-anonymity:** any row with count < 3 (`MIN_SHOW`) is hidden — a small number could point at one family.
- No member ids, no exact locations, no timestamps finer than a week in the output.
- Area mapping: free-text areas map to groups (Mirpur 10/Senpara → Mirpur, Mithapukur → Rangpur, Kallyanpur → Kazipara…).
- Pharmacy gap view shows only the viewing pharmacy's own stock vs area demand; never another pharmacy's stock.
- Search logging respects the patient's `anon_research` consent? — search counting is anonymous aggregate and allowed by default (open question).

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `medicine_search_events` (raw, short retention) | `area_group`, `medicine_id null`, `query_norm`, `found bool`, `week` | no user id; delete after aggregation (e.g. 30 days) |
| `area_demand_weekly` | `area_group`, `week`, `medicine_id null`, `name`, `source enum(search,post,request)`, `count` | unique `(area_group, week, medicine_id/name, source)` |
| `specialty_demand_weekly` | `area_group`, `week`, `specialty`, `count` | |
| `area_groups` | `id`, `name_bn`, `patterns json` | mapping rules |
| `health_alerts` | approved, area_group | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/community/demand?area=&weeks=1` | — | `{ medicines[{name,count}], specialties[{label,count}], alerts[] }` (rows ≥ 3) | member |
| GET | `/api/v1/pharmacy/demand-gap?area=` | — | `[{ medicine, count, my_stock }]` | pharmacy owner/manager (`view_demand`) |
| GET | `/api/v1/admin/community/pulse` | — | trending conditions, area demand, unanswered, avg first answer, active members, reports/day | admin |

## 7. Backend responsibilities (not visible on screen)
- Search controller writes `medicine_search_events` asynchronously (queue `default`), area from the searcher's profile area (or coarse geo) — never GPS stored.
- Scheduler `demand:aggregate` daily 02:00 → upsert weekly tables; purge raw events older than retention.
- Specialty mapping table (tag → specialty) maintained by admin.
- Cache demand per area 1 h.
- Audit: pharmacy gap views (who looked) for commercial-data fairness.

## 8. Integrations with other modules
- Patient medicine search (source), Community med_avail posts and tags, Pharmacy customer requests (`requests`) and purchase page, Alerts, Admin Pulse, Find doctors.

## 9. Edge cases
- New area with little data → empty state "এখনো যথেষ্ট তথ্য নেই".
- Medicine name typed but not in catalogue → grouped by normalised name.
- Pharmacy outside listed area groups → shows nearest group.

## 10. Open questions
- Is the pharmacy gap view a paid insight (add-on)?
- Should search demand count when the patient has `anon_research = off`?
- Retention period for raw search events.

## 11. Prototype reference
`src/portals/community/Demand.jsx` (`RankBars`, `PharmacyGap`, `MIN_SHOW = 3`); `src/mock/slices/communityPlus.js` (`AREA_GROUPS`, `areaOf`, `areaDemand`, `TAG_SPECIALTY`, seeds `cp_searches`, `cp_specialtyAsks`, `cp_pulse`); admin `src/portals/admin/CommunityPulse.jsx`.
