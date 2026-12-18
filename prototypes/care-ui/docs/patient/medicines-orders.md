# ওষুধ — Find nearby stock, map, order / reserve, delivery, waitlist, refill subscriptions, returns
**Portal:** Patient · **Menu:** ওষুধ (+ side links অর্ডার · স্টকের অপেক্ষায়) · **Routes:** `/patient/medicines?rx=&reorder=&add=`, `/patient/orders`, `/patient/waiting` · **Who:** patient / guardian · **Plan/add-on:** Free (Plus: delivery discount perk) · **MVP phase:** 2 (photo-Rx order, refill subscription, returns: 3)

## 1. What it does
Build a medicine list (search by English/Bangla brand, generic, typo — "napa", "নাপা", "paracetamol"; or load an Rx) and see **which nearby pharmacies have all of it**, as a list or a map: "৩/৩টা ওষুধ আছে", distance, open now, delivery charge, price, freshness ("(নিশ্চিত নয়)" when the shop's stock sync is older than 2 h). Order for home delivery or pickup (pickup = pharmacy holds it 20 minutes after accepting), pay COD/"দোকানে দেব" or bKash. If no single shop has everything, a **split suggestion** is shown. Missing items can go to **স্টকের অপেক্ষায়** (notify when back; then "রেখে দিন" reserves for 24 h). Other flows: send a **photo of a paper Rx** — the pharmacist builds the cart and sends a quote to confirm; **refill subscriptions** (auto-order every N days from an Rx); **return** a delivered order with reason/photo.

### Cheaper alternatives (2026-11-14)
- Medicine info (`MedicineInfoSheet`) lists **একই ওষুধ, অন্য কোম্পানি**: same generic + strength + form from the shop catalog and the Global Master, cheapest first, with "৳X কম / বেশি" per unit, and one plain line: if the doctor wrote a specific company, ask the doctor/pharmacist before switching. No side-effect/usage claims (reviewed drug info only, as decided).

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Search + list builder | search (min 2 chars, ranked), recent/prescribed meds, common OTC, list lines (unit/qty) | add / remove |
| Medicine info (PtDetailDrawer) | generic, strength, pack, MRP, badge "প্রেসক্রিপশন লাগবে" / "OTC — প্রেসক্রিপশন ছাড়া পাওয়া যায়" | add |
| Results list ↔ map | per pharmacy: status chip yes/maybe/no/closed, "N/M টা ওষুধ আছে", km, price, filters (খোলা, ডেলিভারি, সব আছে…) | open order |
| Split suggestion | "এক দোকানে সব নেই — এভাবে নিন: A থেকে …, B থেকে …" | order parts |
| Order sheet (PtModal) | for whom, home/pickup (charge), address, payment COD/bKash, missing lines → "না থাকা ওষুধ স্টকে এলে জানাবেন" toggle | "অর্ডার পাঠান" |
| Photo-Rx order (PtFormDrawer) | photo, pharmacy, delivery/pickup, note | send |
| Orders page | statuses, totals, delivery charge; quote card "কনফার্ম করুন · ৳N" / বাতিল; return request (lines, qty, reason, photo, refund to bKash/নগদ) | confirm / return |
| স্টকের অপেক্ষায় | waitlist rows (অপেক্ষায় / স্টকে এসেছে / রেখে দেওয়া), notify toggle | "রেখে দিন" / remove |
| Subscriptions (Reminders → SubsSection) | Rx, pharmacy, every N days, next date, delivery, payment | pause / resume / run now / cancel |

## 3. User flows
1. Rx RX-26-3QW9D1 → "ওষুধ কিনুন" → list prefilled (Bislol 30, Comet 60) → results: Shifa 2/2 open, Lakeside 2/2 (24 h) …
2. Order Shifa home delivery ৳40 COD → order `new` → pharmacy "অর্ডার নিন" → `accepted` → `packed` → `out_for_delivery` → `delivered`. Sending the Rx with the order grants Shifa access (`via=order`).
3. Pickup at Lakeside → after acceptance the pharmacy reserves stock 20 min ("তুলে রাখুন").
4. Azithrocin not available nearby → "স্টকের অপেক্ষায়" → pharmacy receives stock → waitlist `available` + push → "রেখে দিন" → pickup order with 24 h reservation.
5. Photo order → `photo_review` → pharmacist builds cart → `quote` with note ("২য় লাইন একটু অস্পষ্ট — Comet 500 ধরে নিয়েছি") → patient confirms → `accepted` (or cancels).
6. Subscription: every 30 days from Rx, Shifa, home, COD → on `next_date` the system places the order and moves `next_date` forward.
7. Return: delivered order → return request (2 strips, "মেয়াদ কম") → pharmacy approves → pickup → refund → negative payment row.

## 4. Business rules
- **My list + "দোকানে দেখান" (2026-11-14):** the list on Find Medicines is saved per family member (`aw_patientLists`; real build `patient_medicine_lists`). The big "দোকানে দেখান" button shows the member QR (NK ID) and the list; scanning it at any pharmacy POS (রোগী, F3) opens the list, open prescriptions and pickup orders — showing the QR is the consent. Rx-only items in the list still need a prescription at payment. A prescription opened here loads only what is left after partial dispensing.
- Search ranking (shared `lib/search.js` behaviour): exact > prefix > word-prefix > contains > alias > phonetic (Bangla ↔ Latin) > fuzzy.
- A pharmacy with `stock_sharing = none` **never appears** to patients. Others: `availability` (has/not), `approximate` (যথেষ্ট/অল্প), `quantity` (exact) — the patient UI must not reveal more than the pharmacy allows.
- Stale stock (last sync > 120 min) → "(নিশ্চিত নয়)" and status `maybe` even if the count matches.
- Ranking: most items available → open → distance (patient view); **never by commission/payment**.
- **Rx-only medicines** (`rx_required`) can be ordered only with an attached valid Rx/grant or a photo Rx that the pharmacist verifies; OTC can be ordered freely. (Prototype shows the badge but does not block.)
- Patient location is used only to sort/measure; pharmacies are not told the patient's position — only the delivery address on an accepted order.
- Prices: MRP-based estimate; final price is the pharmacy's invoice. Delivery charge per pharmacy.
- Pickup reservation 20 min after acceptance; waitlist reservation 24 h; both expire automatically and release stock.
- Payment: COD/pay at shop or bKash; **no wallet**. bKash payments create a `payments` row.
- Subscription runs only while `active` and the Rx is still valid (refill allowed, within validity); paused/cancelled never order.
- Return: only `delivered` orders within the pharmacy's return window; refund to bKash or cash per pharmacy decision; medicines policy (cold-chain, opened strips) decided by the pharmacy.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `orders` | `id`, `patient_user_id`, `for_patient_id`, `pharmacy_id`, `prescription_id null`, `subscription_id null`, `kind enum(normal,photo)`, `photo_file_id`, `status enum(photo_review,quote,new,accepted,packed,out_for_delivery,ready_for_pickup,delivered,cancelled,rejected)`, `delivery enum(home,pickup)`, `address`, `payment enum(COD,bKash,…)`, `delivery_charge`, `total`, `reserve_minutes`, `reserved_until`, `pharmacist_note`, `ordered_by_type enum(patient,doctor)`, `ordered_by_id`, `payment_responsibility`, `confirmed_at`, `delivered_at` | owned by pharmacy orders module; index `(pharmacy_id, status)`, `(patient_user_id, created_at)` |
| `order_lines` | `order_id`, `medicine_id`, `unit`, `qty`, `base_qty`, `price` | |
| `order_returns` | `order_id`, `lines json`, `reason`, `photo_file_id`, `refund_to`, `amount`, `status enum(requested,approved,refunded,rejected)`, `resolved_at` | |
| `waitlist_items` | `id`, `patient_id`, `medicine_id`, `pharmacy_id`, `qty`, `unit`, `notify bool`, `status enum(waiting,available,reserved,expired)`, `reserved_until` | also feeds community demand (aggregated) |
| `refill_subscriptions` | `id`, `patient_id`, `prescription_id`, `pharmacy_id`, `every_days`, `next_date`, `delivery`, `payment`, `status enum(active,paused,cancelled)`, `last_order_at` | |
| `pharmacy_stock_snapshots` | `pharmacy_id`, `medicine_id`, `base_qty`, `synced_at` | network pharmacies (non-live); live shops read batches |
| `medicine_search_logs` (aggregate) | `area`, `medicine_id`, `name`, `found bool`, `week`, `count` | anonymous; community demand-map |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/medicines/search?q=` | — | ranked medicines | public |
| POST | `/api/v1/patient/medicines/availability` | `{ lines[{medicine_id,unit,qty}], lat?, lng? }` | `[{ pharmacy, rows[{ok}], ok_count, total, price, open, fresh, distance_km }]` + split suggestion | patient |
| POST | `/api/v1/patient/orders` | `PlaceOrderRequest { for, pharmacy_id, prescription_id?, lines[], delivery, address?, payment, notify_missing? }` | `OrderResource` | `actFor` (Rx-only rule) |
| POST | `/api/v1/patient/orders/photo` | multipart `{ for, pharmacy_id, photo, delivery, address?, note? }` | order (`photo_review`) | `actFor` |
| POST | `/api/v1/patient/orders/{id}/quote/confirm` | `{ ok: bool }` | order | owner |
| GET | `/api/v1/patient/orders` | — | orders | self |
| POST | `/api/v1/patient/orders/{id}/return` | `{ lines[], reason, photo?, refund_to }` | return | owner |
| GET/POST/PATCH/DELETE | `/api/v1/patient/waitlist[/{id}]` | `{ for, medicine_id, pharmacy_id, qty, unit, notify }` | item | `actFor` |
| POST | `/api/v1/patient/waitlist/{id}/reserve` | — | pickup order (24 h) | owner |
| GET/POST/PATCH | `/api/v1/patient/refill-subscriptions[/{id}]` | `{ prescription_id, pharmacy_id, every_days, delivery, payment, status }` | subscription | `actFor` |
| POST | `/api/v1/patient/refill-subscriptions/{id}/run` | — | order | owner |

## 7. Backend responsibilities (not visible on screen)
- `AvailabilityService` — matching across pharmacies honoring `stock_sharing` and staleness; live pharmacy stock from batches (FEFO stock module); cache per `(medicine_ids hash, area)` 60 s.
- `OrderService::place` transaction: validate Rx-only lines vs grants, create order + lines, create Rx grant `via=order`, payment intent for bKash, waitlist rows for missing lines; event `OrderPlaced` → pharmacy push/sound.
- Stock is **not** deducted by the patient order; the pharmacy's acceptance/dispatch does it (pharmacy orders module, row locks).
- Scheduler `orders:expire-reservations` every minute (pickup 20 min / waitlist 24 h) → release.
- Scheduler `subscriptions:run-refills` daily 07:00 (queue `default`): active subs with `next_date <= today` and valid Rx → place order (idempotent per sub+date) → `next_date += every_days`; push "অটো-অর্ডার পাঠানো হয়েছে".
- Waitlist: listener on `StockReceived` (pharmacy goods receive) → matching waiting rows → `available` + push.
- Search logs aggregated per area/week for demand map (no user ids stored).
- Events: `OrderStatusChanged` (push/SMS), `QuoteSent`, `ReturnRequested`, `ReturnResolved`, `RefundCompleted`.
- Audit: order placement for a family member, quote confirmation, return decisions.

## 8. Integrations with other modules
- Pharmacy online orders, stock & batches, POS (sale closes order), Rx access, Reminders (refill), Community (medicine availability posts use the same AvailabilityService; demand map uses search logs), Doctor portal (doctor-placed orders use the same orders table).

## 9. Edge cases
- Pharmacy rejects (stock mismatch) → patient notified; suggest next pharmacy.
- Partial availability with COD → order only available lines; rest to waitlist.
- Subscription on a closed pharmacy day → order queued; pharmacy accepts next open hour.
- Price changed between quote and confirm → re-quote.
- Offline network pharmacy (stale) shows "নিশ্চিত নয় — ফোন করুন".

## 10. Open questions
- Enforcement of Rx-only items in patient orders (prototype only shows a badge).
- Return window and who bears delivery cost on returns.
- Delivery partner integration (own riders vs third-party) and live tracking.
- Prototype lab/return refunds are recorded as payment rows only — real refund flow to gateway?

## 11. Prototype reference
`src/portals/patient/Medicines.jsx` (`FindMedicines`, order sheet, photo order, `Orders`, return sheet, `Waiting`), `Care.jsx` (`SubsSection`), `common.jsx` (`matchPharmacies`), `src/lib/search.js`, `src/lib/geo.js` (`isOpenNow`, `kmText`); actions `placeOrder`, `pat_photoOrder`, `pat_demoBuildCart`, `pat_confirmQuote`, `pat_requestReturn`, `pat_resolveReturn`, `pat_addWait`, `pat_updateWait`, `pat_removeWait`, `pat_subscribe`, `pat_setSub`, `pat_runSub`, `pat_runDueSubs`, `pat_ensureDemoOrder`; seeds `orders` ORD-497/501, ORD-488 (return demo), `pat_waitlist` WL-19/21, `pat_subs` SUB-7, `networkPharmacies` (sharing, syncedMinsAgo).

- **২০২৬-১১-১৫: সবচেয়ে সহজ অর্ডার।**
  - তালিকায় ওষুধ থাকলে (প্রেসক্রিপশন, আগের অর্ডার বা নিজের তালিকা থেকে) ওপরে সবুজ কার্ড দেখায়: "সবচেয়ে সহজ — কাছে, খোলা, সব ওষুধ আছে"।
  - কার্ডে থাকে দোকানের নাম, দূরত্ব, কয়টা ওষুধ, দাম, আর বাসায় দেয় কি না (`data-tour="pt-order-best"`)।
  - এক চাপে অর্ডারের পাতা খোলে, ধরন আর টাকা দেওয়ার উপায় আগে থেকেই বাছা থাকে। রোগী মোট টাকা দেখে "অর্ডার করুন" চাপেন। প্রেসক্রিপশন থেকে অর্ডার ২ চাপে।
  - এক দোকানে সব না থাকলে কার্ডটা দেখায় না; তখন আগের মতো "ভাগ করে নিন" পরামর্শ আর তালিকা।
  - দূরত্ব এখন বাংলা সংখ্যায় দেখায় ("৩৭০ মি.", "২.৪ কিমি"; `kmText`, lib/geo)।
