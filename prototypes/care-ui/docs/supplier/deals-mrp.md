# হট ডিল · MRP বদল / Hot deals, schemes & MRP feed
**Portal:** Supplier · **Menu:** অফার ও দাম → হট ডিল / স্কিম · MRP বদলের খবর · **Routes:** `/supplier/deals?tab=deals|mrp` · **Who:** owner, zone manager, office · **Plan/add-on:** free · **MVP phase:** 2

## 1. What it does
Lets a distributor **push trade offers** to its connected pharmacies — schemes ("Napa 500 — ১০ বক্সে ১ বক্স ফ্রি"), percentage discounts ("Seclo 20 — ৫% ছাড় (এই সপ্তাহ)") or same-day flash deals — with validity and selected shops, and track views and orders. It also **publishes MRP changes** (new MRP, effective date, note); connected pharmacies get notified and the change goes to Admin's MRP queue to verify for the global master.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Tab হট ডিল / স্কিম | deals: title, kind (scheme/discount/flash), unit, validity, audience, shops, views, orders, status live/ended | "হট ডিল পাঠান" FormDrawer; per deal: রিমাইন্ডার, বন্ধ (confirmAsk "ডিল বন্ধ করবেন?") |
| Deal form | medicine (catalog), kind, buy/free qty or discount %, unit, days (flash = today), pick shops (at least one) | send (`sup_pushDeal`) |
| Tab MRP বদলের খবর | feed: medicine, old → new MRP, effective, note, notified count | "MRP বদল জানান" FormDrawer (`sup_publishMrp`) |
| EmptyStates | "এখনো কোনো ডিল নেই", "এখনো কোনো MRP বদল জানানো হয়নি" | — |

## 3. User flows
1. Push scheme to Shifa + Popular → bell + SMS "Hot deal 2টি ফার্মেসিতে পাঠানো হয়েছে (App notification + SMS)" → pharmacy sees it on supplier page and Purchase ("স্কিম" auto-free qty on purchase entry) → views/orders counted.
2. Square price list: Fexo 120 ৳8 → ৳9 from date → publish → connected pharmacies notified; Admin MRP queue item "Rahman Medicine Distribution (distributor) — price list" pending verification.

## 4. Business rules
- Audience: connected pharmacies only (selected `outletIds`).
- Deal ends automatically after `validTill` (status `ended`); manual end anytime.
- MRP published by a distributor is **not** applied to the global master until admin publishes; pharmacies get a heads-up only.
- New MRP must differ from current and be > 0 ("নতুন MRP দিন", "দাম একই — কিছু বদলায়নি").
- Deal SMS consume the supplier's SMS allowance (open: who pays).

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `supplier_deals` (= `sup_deals`) | id (DL-…), supplier_org_id, title, global_medicine_id, kind, buy_qty, free_qty, discount_pct, unit, valid_till, audience, status (live/ended), sent_at, views, orders | |
| `supplier_deal_targets` | deal_id, pharmacy_link_id, viewed_at, ordered_at | |
| `supplier_mrp_notices` (= `sup_mrpFeed`) | id (MF-…), supplier_org_id, global_medicine_id, old_mrp, new_mrp, effective_on, note, notified, status, at, mrp_change_id | links to admin `mrp_changes` |
| pharmacy `purchase_schemes` (= `stk_schemes`), `supplier_terms.deals` | mirror for pharmacy purchase entry | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/supplier/deals` | — | list | supplier user |
| POST | `/api/v1/supplier/deals` | title, medicine, kind, qtys/%, unit, valid_till, outlet_ids[] | deal | owner/zone/office (`sup_pushDeal`) |
| POST | `/api/v1/supplier/deals/{id}/remind` | — | 204 | same |
| PATCH | `/api/v1/supplier/deals/{id}` | `{ status: ended }` | deal | same |
| GET | `/api/v1/supplier/mrp-notices` | — | list | supplier user |
| POST | `/api/v1/supplier/mrp-notices` | medicine, new_mrp, effective, note | notice + admin queue item | owner/office (`sup_publishMrp`) |
| GET | `/api/v1/pharmacy/supplier-deals` | — | live deals for me | PURCHASE |

## 7. Backend responsibilities (not visible on screen)
- `DealPushed` → fan-out bell + SMS (queue `notifications`).
- `ExpireDealsJob` hourly → `ended`.
- `MrpNoticePublished` → admin `mrp_changes` pending + pharmacy notifications.
- Deal view/order tracking via deep-link token.

## 8. Integrations with other modules
Pharmacy suppliers & purchase (schemes, hot deals, "আগের অর্ডার আবার দিন"), admin medicine master (MRP queue), pharmacy price update.

## 9. Edge cases
- Pharmacy disconnects → stops receiving deals.
- Effective date in the past → allowed (notice), flagged for admin.

## 10. Open questions
- Who pays for deal SMS; limits per week to avoid spam.

## 11. Prototype reference
`src/portals/supplier/Deals.jsx`, `business.js` (`sup_deals`, `sup_mrpFeed`, `sup_pushDeal`, `sup_publishMrp`, `adm_mrpQueue`), `pharmacyStock.js` (`stk_schemes`, `stk_supplierTerms.deals`), `network.js` (`net_applySupplierMrp`).
