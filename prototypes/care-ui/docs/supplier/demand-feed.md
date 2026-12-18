# চাহিদা / Demand feed
**Portal:** Supplier · **Menu:** চাহিদা · **Routes:** `/supplier/demand` (tabs all, connected, selected, zone, split) · **Who:** owner, zone manager, MR · **Plan/add-on:** free; brand-vs-generic split analytics deeper in Insights (Pro) · **MVP phase:** 2

## 1. What it does
Shows what pharmacies need now: medicine requests sent **privately to this supplier** ("আপনাকে বেছেছে"), from **connected** pharmacies (auto-shared normal restock), and **open in the supplier's service zones**. Urgent requests ("কাস্টমার অপেক্ষায়" / "আজই দরকার") come first. The supplier answers with an **offer** (rate per line, ETA, note, optional substitute brand). A "ব্র্যান্ড বনাম জেনেরিক" tab shows 30-day demand split by exact brand vs equivalent generic and win rate.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Tabs সব · সংযুক্ত ফার্মেসি · আপনাকে বেছেছে · আমার এলাকায় খোলা · ব্র্যান্ড বনাম জেনেরিক | filter | — |
| Request card | pharmacy (or "পরিচয় গোপন" until offer accepted), area, time, urgent badge, lines (medicine, unit, qty), alternative preference (exact brand / same company / equivalent generic), other offers count | "অফার দিন" |
| Offer form (FormDrawer) | per-line rate (prefilled from catalog rate), substitute brand per line (if allowed), ETA (আজ সন্ধ্যা ৬টা …), note (Fresh batch, Exp 2027) | send (`submitOffer`) |
| Split tab | medicine, exact vs generic requests, won exact/generic | — |
| EmptyStates | "এখন বড় কোনো ফাঁক নেই", "এই তালিকায় এখন চাহিদা নেই", "খোলা চাহিদা নেই" | — |

## 3. User flows
1. Shifa sends urgent SRQ-11 (Azithrocin 500 × 2 Box) to selected suppliers 1 & 2 → push + SMS to both instantly (`urgentInstant`).
2. MR opens it → offer ৳420/Box, ETA "আজ সন্ধ্যা ৬টা", note → `submitOffer(requestId, { supplierId, rate, unit, lineRates, lineBrands, substitute, eta, note })` → request status `offered` → pharmacy sees offers side by side (no first-accept-wins; pharmacy chooses).
3. Pharmacy accepts → PO created for this supplier (`acceptOffer`) → appears in Orders; other offers closed.
4. Equivalent generic allowed → supplier offers Zimax 500 instead → note "বিকল্প brand: Zimax 500" → pharmacy decides.

## 4. Business rules
- Visibility: `private` (no supplier), `selected` (listed supplierIds), `zone` (service-area suppliers); "preferred first, then public after X hours" setting on the pharmacy side.
- Pharmacy identity can be hidden until an offer is accepted.
- Offer per request per supplier: one live offer (edit/withdraw allowed until accepted).
- Substitute only if the request allows it; always explicit.
- Rates are the supplier's private terms to that pharmacy; competitors' offers are never visible to other suppliers.
- Catalog `available = false` items show "পাওয়া যাচ্ছে না" and cannot be offered.
- Normal restock demand from connected pharmacies is auto-shared (`net_settings.autoShareConnected`); public network publish is manual (pharmacy approval); digest at 18:00 (`digestTime`).

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `supplier_requests` | id (SRQ-…), pharmacy_org_id, outlet_id, at, visibility, urgent, need_type (waiting/today/normal), alt_pref (exact/company/generic), hide_identity, public_after_hours, status (open/offered/ordered/completed/cancelled) | pharmacy tenant owns; supplier reads via visibility |
| `supplier_request_lines` | request_id, medicine_id (global), unit, qty | |
| `supplier_request_targets` | request_id, supplier_org_id | selected |
| `supplier_offers` | id (OF-…), request_id, supplier_org_id, at, rate, unit, line_rates json, line_brands json, substitute, eta, note, status (open/accepted/closed/withdrawn) | supplier tenant |
| `demand_split_daily` (= `sup_demandSplit`) | supplier_org_id, medicine_id, date, exact, generic, won_exact, won_generic | aggregate |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/supplier/demand?tab=all\|connected\|selected\|zone` | — | requests visible to me | supplier user |
| GET | `/api/v1/supplier/demand/split?days=30` | — | rows | supplier user |
| POST | `/api/v1/supplier/requests/{id}/offers` | `{ line_rates[], line_brands[], eta, note }` | offer | MR/owner (`submitOffer`) |
| PATCH | `/api/v1/supplier/offers/{id}` | rate/eta/note | offer | author |
| DELETE | `/api/v1/supplier/offers/{id}` | — | withdrawn | author |
| POST | `/api/v1/pharmacy/supplier-requests` | lines, visibility, urgent, supplier_ids | request | PURCHASE (`sendSupplierRequest`) |
| POST | `/api/v1/pharmacy/supplier-requests/{id}/accept` | `{ offer_id }` | PO | PURCHASE (`acceptOffer`) |

## 7. Backend responsibilities (not visible on screen)
- `DemandVisibilityService` builds the feed query: selected targets ∪ connected (auto-share) ∪ zone match (request outlet location within supplier service areas).
- `SupplierRequestCreated` → urgent: immediate push/SMS to targets; normal: included in the 18:00 digest (`SupplierDemandDigestJob`).
- `OfferSubmitted` → pharmacy bell "N টা সাপ্লায়ার অফার — SRQ-…".
- Accept in a transaction: PO + request ordered + offers closed + pharmacy requests (lost demand) → `ordered`.
- `DemandSplitRollupJob` nightly.

## 8. Integrations with other modules
Pharmacy requests & lost demand (`net_recordDemand`), stock network ("আজই দরকার" → suppliers), pharmacy purchase orders, supplier catalog (rates), service areas, insights.

## 9. Edge cases
- Pharmacy cancels request after offers → offers closed, suppliers notified.
- Two suppliers offer the same minute → no auto-accept; pharmacy chooses.
- Offer after request already ordered → 409.

## 10. Open questions
- Offer validity time (auto-expire after N hours?).
- Partial line offers (only some lines).

## 11. Prototype reference
`src/portals/supplier/DemandFeed.jsx`, `trade.js` (`supplierRequests` SRQ-09/11/14/15), `shared.js` (`sendSupplierRequest`, `submitOffer`, `acceptOffer`), `business.js` (`sup_demandSplit`, `sup_catalog`), `network.js` (`net_settings`, `NEED`, `net_recordDemand`, `suppliersFor`).
