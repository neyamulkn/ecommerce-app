# অফার / দর — Offers / Quotations
**Portal:** Supplier · **Menu:** অফার · **Routes:** `/supplier/offers` (tabs sent, accepted, rejected) · **Who:** owner, MR, zone manager · **Plan/add-on:** free · **MVP phase:** 2

## 1. What it does
"আপনার পাঠানো অফার — ফার্মেসি রাজি হলেই অর্ডার তৈরি হয়": every offer the supplier sent, grouped by state. Open offers can be withdrawn ("ফিরিয়ে নিন"); accepted offers link to the created PO; rejected/closed ones show that another supplier was chosen or the request closed.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Tab পাঠানো | open offers: request, pharmacy, lines, rate, ETA, sent time | "ফিরিয়ে নিন" |
| Tab নেওয়া হয়েছে | accepted → PO id, status | → Orders |
| Tab বাতিল / বন্ধ | closed/withdrawn | — |
| Offer drawer | per-line rates, substitute brands, note, request timeline | edit (while open) |

## 3. User flows
1. MR sent OF-1 ৳420 → pharmacy accepted → tab নেওয়া হয়েছে → PO-xx in Orders "নতুন / চলমান".
2. Stock ran out → "ফিরিয়ে নিন" → offer removed; if it was the only one, request back to `open`.

## 4. Business rules
- Withdraw only while `open`; after accept the PO must be cancelled via the pharmacy (or a short-supply claim).
- Accepted offer rate becomes PO line rate (`acceptOffer`: `lines.map(l => ({...l, rate: offer.rate}))` — per-line rates in the real build).
- Win/loss counts feed the demand split metrics.

## 5. Data (tables & key columns)
`supplier_offers` (status open/accepted/closed/withdrawn, accepted_po_id) — see `demand-feed.md`.

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/supplier/offers?status=` | — | list | supplier user |
| DELETE | `/api/v1/supplier/offers/{id}` | — | withdrawn | author/owner (`bizUpdate supplierRequests` filter) |
| PATCH | `/api/v1/supplier/offers/{id}` | rates, eta, note | offer | author |

## 7. Backend responsibilities (not visible on screen)
- Withdraw transaction: offer withdrawn; request status recalculated (`offered` → `open` if no other open offers); pharmacy bell.
- `OfferAccepted` / `OfferClosed` events → supplier notification (settings `orderAccepted`).

## 8. Integrations with other modules
Demand feed, Orders, pharmacy purchase orders.

## 9. Edge cases
- Withdraw racing with accept → row lock on the request; accept wins if first.

## 10. Open questions
- Offer expiry.

## 11. Prototype reference
`src/portals/supplier/Offers.jsx`, `shared.js` (`submitOffer`, `acceptOffer`), `trade.js` (`supplierRequests.offers`).
