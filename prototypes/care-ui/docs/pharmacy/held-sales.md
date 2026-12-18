# Held Sales / হোল্ড করা বিক্রি
**Portal:** Pharmacy · **Menu:** বিক্রি → হোল্ড করা বিক্রি · **Routes:** `/pharmacy/held` (+ "Held" menu inside POS) · **Who:** SELLERS (owner … cashier, sales_staff) · **Plan/add-on:** all plans · **MVP phase:** 1

## 1. What it does
A cashier parks an unfinished cart ("কাস্টমার টাকা আনতে গেছে") with a short token (#102) so the counter can serve the next customer. Customer, bill discount, Rx link and note are kept. Stock is **not** deducted or reserved while held. Resume sends the cart back to POS, where prices and stock are re-checked; delete removes it.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| POS → Hold (F8) | Note (optional) → token shown in toast "Hold করা হয়েছে — টোকেন #102" | Hold |
| POS → held Menu | Quick list of held bills (token, customer, total, age) | Resume |
| `/pharmacy/held` page | Card per held bill: id/token, customer (or সাধারণ কাস্টমার), হোল্ড badge, Rx badge, discount badge, time · cashier · note, line summary, total | আবার খুলুন / মুছুন (ConfirmDialog) |
| Empty state | "কোনো হোল্ড করা বিল নেই" | নতুন বিক্রি |

## 3. User flows
1. **Hold:** cashier presses F8 in POS → optional note → server stores the held cart and returns token = max(100, existing tokens) + 1 → POS clears cart, focus to search.
2. **Resume:** cashier opens Held menu or `/pharmacy/held` → আবার খুলুন → server returns the cart and deletes the held row (atomic "claim") → POS loads lines (`toCart`), customer, discount, Rx; banner "হোল্ড করা বিল HLD-… আবার খোলা হয়েছে" → normal pay flow.
3. **Delete:** মুছুন → ConfirmDialog "হোল্ড করা বিল মুছবেন?" → row deleted (audit).
4. **End of day:** day close shows held count; held carts older than the session stay listed (see open questions).

## 4. Business rules
- Held cart = lines `{medicine_id, unit, qty}` + discount `{mode: pct|amt|final, value}` + customer + rx_id + note; **no stock reservation, no price lock** — prices recalculated on resume.
- Token is short and unique among open held bills of the outlet (#101, #102 …); reused after the day resets (decision needed).
- Only one person can resume a held bill (claim with row lock); a second resume gets 409 "আগেই খোলা হয়েছে".
- Limit per counter = Settings `pos.holdLimit` (default 5) — over the limit → "আগে একটা হোল্ড শেষ করুন".
- Cashier/sales_staff see their outlet's held bills (any cashier may resume — shared counter); scope by outlet.
- Total shown is the value at hold time (display only).

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `held_sales` | id, pharmacy_id, outlet_id, register_session_id (nullable), token (smallint), cashier_user_id, customer_id (nullable), customer_name, discount_mode, discount_value, rx_id, case_id, note, total_snapshot, held_at | unique (outlet_id, token) among open rows; hard delete on resume/delete (audit keeps trace) |
| `held_sale_lines` | held_sale_id, medicine_id, unit, qty, price_override, disc_pct, sub_for_medicine_id | |

Relations: held_sale → customer, prescription, lines → medicines.

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/pharmacy/held-sales?outlet_id=` | — | list (token, customer, total, lines summary, age) | sell |
| POST | `/api/v1/pharmacy/held-sales` | outlet_id, customer_id, customer_name, discount, lines[], rx_id, case_id, note | `{id, token}` (`holdSale`) | sell |
| POST | `/api/v1/pharmacy/held-sales/{id}/resume` | — | cart payload for POS draft; row removed (`resumeHeldSale`) | sell |
| DELETE | `/api/v1/pharmacy/held-sales/{id}` | — | 204 (`deleteHeldSale`) | sell |

## 7. Backend responsibilities (not visible on screen)
- Token allocation inside a transaction with `SELECT max(token) … FOR UPDATE` per outlet.
- Resume = `DELETE … RETURNING` (or lock + delete) so two devices cannot both resume.
- Hold-limit check from cached settings.
- No stock movement, no ledger effect.
- Audit: `Held sale deleted` (who, token, total). Hold/resume not audited (cheap actions), but timestamps kept.
- Scheduler (daily, `default` queue): optional purge of held carts older than N days (setting) → audit.

## 8. Integrations with other modules
- **POS** (pos.md): creates and consumes held carts (`posDraft {source:'held', heldId, customerId, discount, rxId}`).
- **Day close** (day-close-register.md): shows open held count; may warn before close.
- **Customers**: customer name/due shown on the card.

## 9. Edge cases
- Medicine deactivated or out of stock since hold → resume shows the line as missing / qty capped with banner.
- Price change since hold → new MRP applies.
- Customer deleted → falls back to walk-in with stored `customer_name`.
- Held bill created offline → stored locally, synced like a sale draft (or kept device-local — open question).

## 10. Open questions
- Should held bills survive day close / be auto-cleared at closing?
- Token per outlet per day or running?
- Should a held cart reserve stock (তুলে রাখুন) for a short time? Currently no.
- `pos.holdLimit` is a setting but not enforced in the prototype.
- Held bills while offline: device-local only?

## 11. Prototype reference
- Files: `src/portals/pharmacy/HeldSales.jsx`, POS hold/resume in `Pos.jsx` (`doHold`).
- Actions: `holdSale`, `resumeHeldSale`, `deleteHeldSale` (pharmacySales.js).
- State: `sales_held[] { id, token, at, cashier, customerId, discount, lines[{medicineId,unit,qty}], total, note, rxId, customerName }`.
- Demo: `HLD-501` token 101, Rokeya Begum, Napa Extra 2 Strip + Seclo 1 Strip, ৳110, "কাস্টমার টাকা আনতে গেছে".
