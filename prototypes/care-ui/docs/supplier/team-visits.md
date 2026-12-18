# টিম ও ভিজিট / Team & visits
**Portal:** Supplier · **Menu:** টিম ও ভিজিট · **Routes:** `/supplier/team` · **Who:** owner, zone manager (team), MR (own visits) · **Plan/add-on:** free · **MVP phase:** 2

## 1. What it does
"MR, সেলস ও ডেলিভারির লোক — কে কোন এলাকায়, আজ কত দোকানে গেছে": team members with role and territory, today's visits/orders per person, and a **visit log** (shop, note, order taken) that MRs fill from the phone at the shop. Visits update the shop's last-visit date.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Team list | নাম, মোবাইল, কাজ (MR / Sales Rep, Zone Manager, Delivery), এলাকা, visits today, orders today | edit territory (FormPopover) |
| "নতুন টিম সদস্য" FormDrawer | name, phone, role, territory | save → app link SMS |
| "দোকান ভিজিট লগ" FormDrawer | MR, shop (book), note, order text | save (`sup_addVisit`) |
| Visit feed | VS-71 "Napa Extra-র চাহিদা বেশি, ২ বক্স নিতে চায়" | — |
| EmptyState "এখনো কোনো ভিজিট লেখা হয়নি" | — | add |

## 3. User flows
1. Owner adds MR Kamrul (Mirpur 1–2, Kazipara) → SMS with login link → Kamrul logs in by OTP (supplier membership role MR).
2. Kamrul visits Maa Pharmacy → logs "প্ল্যাটফর্মে আসতে আগ্রহী — invite পাঠাতে বলেছে", order "Seclo 20 3 Box" → team counters +1 visit +1 order → shop last visit today → owner may invite.

## 4. Business rules
- Each member is a supplier membership (phone OTP); role decides menus (MR: demand, offers, own visits/collections, own territory pharmacies).
- Visit order text is a note; a real order is created via the pharmacy (or later a supplier-side order draft for pharmacy confirmation).
- Optional GPS check-in at visit (open, privacy).

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `supplier_team_members` (= `supplierTeam`) | id, supplier_org_id, membership_id, name, phone, role, territory (text or location ids), active | |
| `supplier_visits` (= `sup_visits`) | id (VS-…), supplier_org_id, member_id, link_id, at, note, order_text, lat, lng | |
| `supplier_team_daily` | member_id, date, visits, orders | derived |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET/POST/PATCH | `/api/v1/supplier/team` | name, phone, role, territory | member | owner/zone (`bizAdd/bizUpdate supplierTeam`) |
| GET | `/api/v1/supplier/visits?member=&date=` | — | list | owner/zone; MR own |
| POST | `/api/v1/supplier/visits` | `{ member_id, link_id, note, order }` | visit | MR/owner (`sup_addVisit`) |

## 7. Backend responsibilities (not visible on screen)
- Visit create transaction: visit row + daily counters + link `last_visit_at`.
- Member invite SMS; membership created on first OTP login.
- Daily summary to owner (setting `dailySummary`) via `SupplierDailySummaryJob` 20:00.

## 8. Integrations with other modules
Pharmacies (last visit, territory scope), finance (collector name), demand (MR offers), insights.

## 9. Edge cases
- Member leaves → deactivate; their territory shops reassigned.
- Offline in the field → visit queued in the app and synced (same outbox pattern as POS).

## 10. Open questions
- GPS proof of visit; MR targets & incentives.

## 11. Prototype reference
`src/portals/supplier/Team.jsx`, `trade.js` (`supplierTeam` mr1, mr2, zm1), `business.js` (`sup_visits`, `sup_addVisit`).
