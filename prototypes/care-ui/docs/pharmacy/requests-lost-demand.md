# ওষুধের চাহিদা ও হারানো বিক্রি / Medicine Requests & Lost Demand
**Portal:** Pharmacy · **Menu:** স্টক → মেডিসিন রিকোয়েস্ট (also top-level "রিকোয়েস্ট" for pharmacist, cashier, sales_staff, purchase_manager; bottom nav for cashier, store, sales_staff, inventory_manager) · **Routes:** `/pharmacy/requests` · **Who:** all pharmacy roles create; MGMT/purchase roles send to suppliers · **Plan/add-on:** all plans (nearby pharmacies = Pro Stock Network; SMS needs SMS credit) · **MVP phase:** 1 (requests + notify); 2 (need types, supplier feed, daily review, lost-demand stats)

## 1. What it does
The digital "ওষুধ আনতে হবে" notebook. When a customer asks for a medicine that is out of stock, low, not stocked, or not in the catalog, staff record it in one tap — from POS, Care Desk, Rx Inbox, Stock or here. The same medicine is **aggregated** into one open request (each ask becomes an event), so lost demand is counted without duplicates. Each ask has a need type: 🔴 কাস্টমার অপেক্ষায় (nearby pharmacies now), 🟠 আজই দরকার (suppliers today, pharmacy chooses the offer), 🟢 সাধারণ রিস্টক (demand feed / daily review). The request moves চাওয়া হয়েছে → কেনার তালিকায় → অর্ডার দেওয়া → মাল এসেছে → জানানো হয়েছে → দেওয়া শেষ; when goods arrive the waiting customers get an SMS and the item can be held for 24 h. Unknown medicines are matched, created, or closed with a reason. Top cards show lost demand: asks, customers sent away, estimated lost sales, most-asked items.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Lost demand stats (`LostDemand`) | স্টক নেই — চাওয়া হয়েছে · কাস্টমার অপেক্ষায় ছিলেন · আনুমানিক হারানো বিক্রি · সবচেয়ে বেশি চাওয়া | — |
| চাহিদা যাচাই ও পাঠানো (`RequirementReview`) | one line per medicine (most urgent first): ask count, company, known qty, need dot, "নিজে থেকে গেছে · X" / "আপনার নিয়ম" badge; **per-line supplier dropdown** (preselected from the rule / best supplier, plus "নিজে কিনে আনব") + "কাছে" (nearby pharmacies for that medicine); "সব বাছুন" + **bulk "বাছাই করা N টা → একই সাপ্লায়ার"**; plan line under the button ("Rahman: ৩টা · নিজে কিনব: ১টা") | পাঠান (N) |
| Unknown requests (`UnknownRequests`) + Resolve Drawer | আছে এমন ওষুধ (match) · নতুন ওষুধ (create + link) · বন্ধ (cancelled / জোগাড় করা যায়নি / অন্য জায়গা থেকে নিয়েছে + note + SMS preview) | সমাধান করুন |
| "এলাকার সব সাপ্লায়ারকে পাঠান" | groups open requests → one zone supplier request (top pack, rounded up) | send |
| ChipTabs চলমান / মাল এসেছে / সম্পন্ন | request cards: name, qty, id, time, "N বার চাওয়া", reason & need badges, customer + call, 6-step progress | কেনার তালিকায় দিন · সাপ্লায়ারকে অর্ডার দিয়েছি · কাস্টমারকে জানান · ২৪ ঘণ্টা তুলে রাখুন · বিক্রি করুন |
| "সবাইকে SMS দিন" | received requests with phone not yet notified | SMS all |
| New request FormDrawer | medicine (or free name), qty, unit, customer, phone, normal/urgent | সেভ |
| Network settings Drawer (`NetworkSettingsSheet`) | my stock sharing level; **রিকোয়েস্ট কার কাছে যাবে** (`SupplierRules`: one card per catalog company → supplier / "অটো — best supplier" / "নিজে কিনে আনব", and "নিজে থেকে যাবে / আমি দেখে পাঠাব"); default auto-share for companies without a rule; open network manual/auto; urgent instant; daily digest time | — |
| Out-of-stock sheet (`OutOfStockSheet`, Drawer) — from POS etc. | **(2026-11-21: one form — see the section at the end)** কত লাগবে / জানি না, phone, কেন দরকার? 3 cards → nearby list+map / supplier pick / restock confirmation (says where it went + optional "কোথা থেকে আনবেন?" dropdown: পরে ঠিক করব · supplier — এখনই পাঠান · নিজে কিনে আনব, and "কাছের ফার্মেসি থেকে আনুন") | রিজার্ভ · রোগীকে পাঠান · আনিয়ে নিন · সাপ্লায়ারদের পাঠান |

## 3. User flows
1. **POS, stock 0, customer waiting** (cashier): tap "স্টক নেই" → 🔴 কাস্টমার অপেক্ষায় → demand recorded (event, outcome customer_waiting) → nearby list/map (sharing-aware) → "রোগীকে পাঠান" (SMS with shop name, address, map link) or "রিজার্ভ" / "আনিয়ে নিন" (P2P borrow) → stock-network.md.
2. **Need today**: 🟠 → supplier list preferred → connected → local with ETA → pick suppliers → urgent supplier request (`need_type=today`) → offers → pharmacy chooses (purchase-orders-grn.md).
3. **Normal**: 🟢 → recorded → routed by the owner's rule (`routeFor`): rule "নিজে থেকে যাবে" (or no rule + auto-share on + connected supplier) → added to that supplier's **running demand list** (one open list per supplier, one line per medicine, "N বার চাওয়া"; the supplier sees it in its Demand Feed as "জমা চাহিদা — নিজে থেকে আসে" and can quote); otherwise it waits in "চাহিদা যাচাই". The cashier can change it right there (এখনই পাঠান / পরে / নিজে কিনব) — optional, default needs zero extra taps.
3b. **Review & send (owner, any time)**: চাহিদা যাচাই → each line shows its supplier → change one line, or tick several and pick one supplier for all → "পাঠান" → one supplier request per supplier (qty = Σ known base qty rounded up to the top pack); "নিজে কিনব" lines go to `planned` with "নিজে কিনব" (shown in "নতুন কেনা"'s waiting list); "কাছে" opens Stock Network for that medicine.
4. **Goods arrive** (purchase/GRN) → requests `received` → "সবাইকে SMS দিন" ("আপনার ওষুধ এসেছে") → optionally "২৪ ঘণ্টা তুলে রাখুন" → customer comes → "বিক্রি করুন" → POS → `fulfilled`.
5. **Unknown "Tofen 1 mg"** → সমাধান করুন → match to existing / create local medicine (Admin review) / close "জোগাড় করা যায়নি" with SMS "দুঃখিত, … আনা সম্ভব হচ্ছে না".

## 4. Business rules
- **Aggregation**: one open request per (outlet, medicine) while status ∈ {requested, planned}; a new ask adds a `medicine_request_events` row (qty/unit/customer/phone/need/outcome); `urgent` = any event not normal; request need = most urgent event (waiting > today > normal). Unknown names aggregate by normalized name.
- Reason derived at first ask: catalog + some stock → `low_stock`, catalog + no stock → `out_of_stock`, not in catalog → `unknown`; manual: `customer`, `not_stocked`.
- Quantity optional ("জানি না") — still counts as demand; supplier qty uses known qty only (min 1 top pack).
- **Sharing**: customer-waiting demand is also a restock need and is shared like any other; auto-share only to **connected** suppliers carrying the company when `auto_share_connected`; open-network publishing needs pharmacy approval unless `publish_public = auto`.
- Supplier choice for "today": ranked suppliers carrying the company (preferred → connected → local), then connected non-carriers; pharmacy picks recipients; no first-accept-wins.
- **Supplier rules** (`network_settings.rules`, per company): `{ supplier_id | self, mode: auto | manual }`. Resolution: rule → else best supplier (above) with mode auto only when `auto_share_connected` and that supplier is connected. `self` = owner buys it himself (market / another shop) — never sent. Auto to a supplier not on the app = included in the daily SMS digest, not one SMS per ask.
- **Running demand list**: per (pharmacy, supplier) at most one open auto list; a new ask for the same medicine adds base qty + ask count to its line; once the supplier quotes, the next ask starts a new list. Re-routing a request removes it from any open list first (never on two lists).
- An already-routed open request keeps its route when more customers ask; only new requests follow the rule.
- Status flow: requested → planned (in purchase list / sent to supplier) → ordered (PO/offer accepted) → received (stock-in of that medicine) → notified (SMS) → fulfilled (sold); end states: cancelled, unable, sourced_elsewhere (with note).
- **Reserve 24 h** ("তুলে রাখুন"): creates a `stock_reservations` row that reduces **sellable** stock for others until `reserved_until`; released automatically at expiry or on sale.
- Lost demand value = Σ events (qty or 1) × base × MRP (estimate, labelled আনুমানিক).
- Redirect SMS contains shop name, address, distance and a public map link — never the patient's location.
- SMS respects SMS credit and quiet hours (no SMS 22:00–08:00 except urgent).

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `medicine_requests` | `id`, `pharmacy_id`, `outlet_id`, `number` (RQ-301), `pharmacy_medicine_id` null, `requested_name`, `normalized_name`, `qty`, `unit_code`, `reason` (low_stock/out_of_stock/unknown/customer/not_stocked), `need_type` (waiting/today/normal), `urgent`, `need_by`, `status` (requested/planned/ordered/received/notified/fulfilled/cancelled/unable/sourced_elsewhere), `shared_to_supplier_id` null, `outcome` (customer_waiting/redirected…), `matched_from`, `closed_note`, `closed_at`, `rx_id` null, `care_case_id` null, `created_by`, `at` | partial unique open per `(outlet_id, pharmacy_medicine_id)`; index `(pharmacy_id, status)` |
| `medicine_request_events` | `id`, `medicine_request_id`, `at`, `qty`, `unit_code`, `customer_id` null, `customer_name`, `phone`, `need_type`, `outcome`, `source` (pos/care/rx/stock/manual), `by` | every ask |
| `medicine_request_logs` | `medicine_request_id`, `action` (matched/created/cancelled/unable/sourced_elsewhere/notified/reserved), `detail`, `by`, `at` | prototype `stk_requestLog` |
| `stock_reservations` | `id`, `pharmacy_id`, `outlet_id`, `pharmacy_medicine_id`, `qty_base`, `source_type` (request/online_order), `source_id`, `customer_phone`, `reserved_until`, `status` (active/consumed/expired/released) | subtracted from sellable stock |
| `network_settings` | `pharmacy_id`, `sharing_level` (none/availability/approximate/quantity), `auto_share_connected`, `publish_public` (manual/auto), `digest_time`, `urgent_instant` | |
| `demand_review_runs` | `pharmacy_id`, `at`, `request_count`, `supplier_request_ids` json | prototype `net_reviewLog` |
| `sms_messages` | outbound log (kind request_arrived / redirect / unable) | cross/notifications-sms.md |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/pharmacy/medicine-requests` | `tab` (open/arrived/done), `q` | `MedicineRequestResource[]` (events count, waiting) | `requests.view` |
| POST | `/api/v1/pharmacy/medicine-requests/demand` | `medicine_id?`, `name?`, `qty?`, `unit_code?`, `need_type`, `customer_name?`, `phone?`, `need_by?`, `outcome?`, `source` | `{ id, aggregated, shared_to }` | `requests.create` (all roles) — `net_recordDemand` / `addRequest` |
| PATCH | `/api/v1/pharmacy/medicine-requests/{id}/status` | `status` (planned/ordered/notified/fulfilled) | resource | `requests.manage` — `setRequestStatus` |
| PATCH | `/api/v1/pharmacy/medicine-requests/{id}/outcome` | `outcome` | resource | `requests.create` — `net_logOutcome` |
| POST | `/api/v1/pharmacy/medicine-requests/{id}/match` | `medicine_id` | resource | `requests.manage` — `stk_matchRequest` |
| POST | `/api/v1/pharmacy/medicine-requests/{id}/create-medicine` | brand, generic, strength, form, company, mrp, per_strip, strips, rx | `{ medicine_id }` | `medicines.add` — `stk_createMedicineFromRequest` |
| POST | `/api/v1/pharmacy/medicine-requests/{id}/close` | `status` (cancelled/unable/sourced_elsewhere), `note`, `notify_customer` | resource | `requests.manage` — `stk_closeRequest` |
| POST | `/api/v1/pharmacy/medicine-requests/{id}/reserve` | `hours` (24) | `ReservationResource` | `requests.manage` — `pcReserveRequest` |
| POST | `/api/v1/pharmacy/medicine-requests/notify-arrived` | `ids[]?` (default all received with phone) | `{ sent }` | `requests.manage` — `pcNotifyAll` |
| GET | `/api/v1/pharmacy/medicine-requests/review` | — | grouped lines + target supplier | `requests.manage` |
| POST | `/api/v1/pharmacy/medicine-requests/review/publish` | `request_ids[]`, `picks{ request_id: supplier_id \| "self" }` | `{ supplier_request_ids[], self_ids[] }` | `purchase.create` — `net_publishReview` |
| POST | `/api/v1/pharmacy/medicine-requests/{id}/route` | `choice` (supplier_id \| self \| later) | request | `requests.create` — `net_routeRequest` |
| PUT | `/api/v1/pharmacy/network-settings/rules/{company}` · DELETE | `supplier_id \| self`, `mode` | rules | `purchase.create` (MGMT) — `net_setRule` |
| POST | `/api/v1/pharmacy/medicine-requests/to-zone` | `request_ids[]` | `{ supplier_request_id }` | `purchase.create` — Requests `toSuppliers` → `sendSupplierRequest` |
| GET | `/api/v1/pharmacy/lost-demand` | `from`, `to` | `{ signals, redirected, value, top[] }` | `requests.view` |
| GET/PATCH | `/api/v1/pharmacy/network-settings` | fields of `network_settings` | settings | owner/MGMT — `net_setSettings` |

## 7. Backend responsibilities (not visible on screen)
- `DemandService::record()` — transaction with `FOR UPDATE` on the open request for (outlet, medicine) (or `INSERT … ON CONFLICT` on the partial unique index) so two counters never create duplicates; computes reason, need, auto-share target (`suppliersFor`).
- Status transitions driven by other modules: `PurchasePosted`/`GoodsReceived` → requests of received medicines `received` (+ reservation suggestion); `OfferAccepted` → `ordered`; POS sale of that medicine to the waiting customer → `fulfilled`.
- Lost-demand stats computed server-side from events (date-filtered), cached 5 min.
- Scheduler: `demand:daily-digest` at `digest_time` (default 18:00) → notification with unreviewed normal demand; `demand:auto-publish` (if `publish_public = auto`) at digest time; `reservations:expire` every 15 min → release stock, notify staff; `requests:stale` weekly → open > 14 days → suggest close.
- Events: `DemandRecorded` (urgent + `urgent_instant` → push to connected suppliers' feed immediately), `RequestArrived` → SMS to waiting customers (queue `sms`), `RequestClosed(unable)` → SMS apology.
- Policies: `MedicineRequestPolicy` (create = any pharmacy role; manage = MGMT, purchase, store, inventory, pharmacist).
- Audit: match/create/close, publish review, reservation, settings change (sharing level).

## 8. Integrations with other modules
- POS / Care Desk / Rx Inbox / Stock → `OutOfStockSheet` / "চাহিদায় লিখুন".
- Stock Network (nearby, P2P borrow, redirect SMS), Purchase orders (supplier requests, offers), Purchase & GRN (arrival), Medicines (create local medicine + Admin submission), Supplier portal demand feed, Reports (lost demand report), Notifications (digest).

## 9. Edge cases
- Same customer asks twice → two events (counts as repeat demand); dedupe by phone within 10 min for stats.
- Medicine arrives but less than the waiting total → notify in order of first ask; reservation per customer.
- Unknown request later matched to a medicine that already has an open request → merge events into it.
- Customer phone missing → no SMS, still counted.
- Reservation while stock drops to 0 by another sale → reservation becomes `failed`, staff alerted.

## 10. Open questions
- Should "অন্য ফার্মেসিতে পাঠানো" redirects be shown to the owner as lost sales or as "network help"?
- Reservation length options (24 h fixed in prototype) and whether a deposit is taken.
- Quiet-hours rule for SMS.
- `publish_public = auto` — allowed at all, or always manual (privacy of demand)?

## 11. Prototype reference
- Screens: `src/portals/pharmacy/Requests.jsx`; `src/portals/pharmacy/flows/OutOfStock.jsx` (`OutOfStockSheet`, `RequirementReview`, `LostDemand`, `NetworkSettingsSheet`, `useOutOfStock`); `P2_shared.jsx` (`UnknownRequests`, `ResolveSheet`).
- Actions: `addRequest`, `setRequestStatus` (store); `net_recordDemand`, `net_logOutcome`, `net_nearbyAction`, `net_publishReview(ids, picks)`, `net_routeRequest`, `net_setRule`, `net_setSettings` (network; helpers `routeFor`, `defaultPick`, `supplierChoices`, `SELF`, running list `shareInto`/`unshare`); request fields `supplierId`, `pick`, `sharedTo`, `routedBy` (rule/auto/you); auto lists = `supplierRequests` rows with `auto: true` and lines `{ base, asks, reqIds }`; seed rules Square → Rahman (auto), Incepta → নিজে কিনব; `stk_matchRequest`, `stk_createMedicineFromRequest`, `stk_closeRequest` (pharmacyStock); `pcReserveRequest`, `pcNotifyAll` (pharmacyCare); `sendSupplierRequest` (shared).
- State: `requests` (RQ-301 Azithrocin urgent, RQ-303 Tofen unknown, …), `net_settings`, `net_reviewLog`, `stk_requestLog`, `NEED`, `SHARING`, `REQUEST_END`.
- Tour id: `oos-why`.
- Prototype gaps: "২৪ ঘণ্টা তুলে রাখুন" only stores `reservedUntil` — sellable stock is not reduced; close SMS is a preview only.

- **Bulk order (2026-11-15):** চলমান tab — tick asked-for medicines (catalog medicine, status requested / planned) or "সব বাছুন"; sticky bar "N টা চাহিদা বাছাই" + supplier name or "M জন সাপ্লায়ার — প্রত্যেকের আলাদা অর্ডার হবে" → **অর্ডার দিন**: one PO per supplier (same supplier rule as Stock low tab), several requests for the same medicine combine into one line (rounded up to the top pack), requests become "সাপ্লায়ারকে অর্ডার দিয়েছি", opens Purchase orders.

## সহজ চাওয়া তালিকা (২০২৬-১১-২০, মালিক + Gemini / ChatGPT আলাপ: "existing ui complex — guide follow koro")
- **পাতা এখন একটাই তালিকা:**
  - উপরে এক লাইনে হারানো বিক্রি (`LostDemand compact`), তারপর অজানা ওষুধের ঘর।
  - তার নিচে সার্চ (ওষুধ / কাস্টমারের নাম / মোবাইল) আর ৪টা চিপ: **কিনতে হবে · অর্ডার দেওয়া · মাল এসেছে · সম্পন্ন**।
  - চিপের সংখ্যা মানে কয়টা ওষুধ।
  - আগের "চাহিদা যাচাই ও পাঠানো" কার্ড আর আলাদা তালিকা মিলে এক হয়েছে। দুটো সমান্তরাল পথ আর নেই। `RequirementReview` কম্পোনেন্ট রাখা আছে, এই পাতায় ব্যবহার হয় না।
- **এক ওষুধ = এক কার্ড:**
  - একই ওষুধ আর একই ধাপের সব চাওয়া এক কার্ডে থাকে।
  - একজন চাইলে এক লাইনে নাম আর ফোন। কয়েকজন চাইলে "N জন কাস্টমার চেয়েছেন ▾" চাপলে প্রত্যেকের নাম, কতটা, কখন আর ফোন দেখায়।
  - নাম ছাড়া চাওয়া = "দোকানের জন্য"।
- **নতুন চাওয়া আগের চাহিদায় জোড়া লাগে:**
  - `addRequest` (POS "তালিকায় নেই", নতুন চাহিদা ফর্ম) আর `net_recordDemand` (স্টক নেই শিট) দুটোই একই কাজ করে: খোলা (requested / planned) চাহিদা থাকলে নতুন সারি না বানিয়ে `events`-এ যোগ করে।
  - অজানা ওষুধ নাম দিয়ে মেলে।
- **কিনতে হবে কার্ডে যা থাকে:**
  - দোকানে এখন কত আছে।
  - "কে আনবেন" ড্রপডাউন (`defaultPick`: আগের পছন্দ → কোম্পানির নিয়ম → সেরা সাপ্লায়ার; সাথে "নিজে কিনে আনব")।
  - "কত কিনবেন" ঘর বড় প্যাকে। শুরুর মান = চাওয়া মোট পরিমাণ, বড় প্যাকে উপরের দিকে গোল করা। কাস্টমারের চাওয়া আর দোকানের কেনা আলাদা থাকে।
  - "কাছের ফার্মেসিতে আছে কি না দেখুন" লিংক।
- **নিচের বার:**
  - টিক দিলে দেখায়: N টা ওষুধ · আনুমানিক ৳ · "Rahman: ২টা · ABC: ১টা"।
  - "কে আনবেন" বাছা না থাকলে লাল লেখা আসে আর বোতাম বন্ধ থাকে।
  - **অর্ডার দিন:** সাপ্লায়ার ধরে নিজে ভাগ হয়, প্রতি সাপ্লায়ারে একটা PO (`createPO`) হয়, চাহিদা যায় `ordered`-এ। "নিজে কিনব" লাইনগুলো যায় `net_publishReview`-এর SELF পথে।
  - **আগে দাম জানুন:** `net_publishReview`। সাপ্লায়ার দাম পাঠান, সেটা দরদামে আসে।
  - **শেয়ার:** অ্যাপে নেই এমন সাপ্লায়ারের তালিকা লেখা হিসেবে যায় (ফোনের শেয়ার, নয়তো কপি → WhatsApp / SMS)।
- **অর্ডার দিলে চাহিদা মোছে না:** "অর্ডার দেওয়া"-তে থাকে, সাথে লেখা "আবার অর্ডার দেবেন না"। মাল এলে (কেনা সেভ / GRN) নিজে থেকে "মাল এসেছে"-তে যায়, যেমন আগে যেত।
- **নেওয়া হয়নি, কারণসহ:**
  - Gemini-র ৫ ধাপের আলাদা পাতা: একই কাজ আলাদা পাতায় করলে জটিল হয়।
  - দোকানের "রাজি" ছাড়া নিজে থেকে অর্ডার: টাকা আর মেয়াদের ঝুঁকি।
  - মাল এলে সবাইকে নিজে থেকে SMS: "সবাইকে SMS দিন" এক চাপেই হয় (SMS খরচের নিয়ম)।
  - আধা-আসা মালের আলাদা হিসাব: GRN-এ আগে থেকেই আছে।
- **POS-এর সাথে জোড়া:**
  - স্টক নেই কার্ডের "চাওয়া রাখুন" বোতাম আর "স্টকে নেই" লেখার উপরে চেপে বসে না।
  - দোকানে তোলা নেই কিন্তু মূল তালিকায় আছে এমন ওষুধ খুঁজলে আসে: "আপনার দোকানে তোলা নেই", সাথে "চাওয়া রাখুন" (ওষুধটা স্টক ০ নিয়ে "আমার ওষুধ"-এ ওঠে, তারপর স্টক-নেই শিট খোলে) আর "তবু বিক্রি"।
- **যাচাই (২০ নভেম্বর, ফোন ৩৭৫px):**
  - POS-এ "Cipro" খুঁজলে "দোকানে তোলা নেই" এল। "চাওয়া রাখুন" চাপতেই ক্যাটালগে উঠল (স্টক ০)। সাধারণ রিস্টক বাছায় Rahman-এর কাছে গেল।
  - নতুন চাহিদা ফর্মে Rahim Uddin ৩ স্ট্রিপ দিলাম। "আগের চাহিদার সাথে যোগ হলো — এখন ২ বার চাওয়া" এল। এক কার্ডে মোট ৪ স্ট্রিপ, তালিকায় দুজন।
  - সব বাছুন করতেই বার দেখাল ৩টা · ৳১,৯৮৯ · Rahman ২ · ABC ১ → "২টা অর্ডার দিন" → সব "অর্ডার দেওয়া"-তে গেল।
  - Build পাস। পরীক্ষার ডেটা ফেরানো হয়েছে।

## ChatGPT-র devil's advocate (§১–৮) থেকে যা যোগ হলো (২০২৬-১১-২০)
মূল কথা: মালিককে বেশি সেটিং করতে বাধ্য করা যাবে না। অ্যাপ নিজে বুঝে পরামর্শ দেবে, মালিক শুধু রাজি দেবেন। সাপ্লায়ার অ্যাপে না থাকলেও পুরো কাজ চলবে।
1. **কে চেয়েছেন (§৮):**
   - প্রতিটা চাওয়ার সাথে `src` আর `by` থাকে: `src` = customer / shop (স্টাফ বা মালিক, কাস্টমার ছাড়া) / auto (অ্যাপ: স্টক শেষ হয়ে আসছে), `by` = কে লিখেছেন।
   - কার্ডে লেখা থাকে "২ জন কাস্টমার · দোকানের জন্য ১ · অ্যাপের হিসাব"। তালিকায় প্রত্যেকের পাশে "দোকানের জন্য — Hasan" বা "অ্যাপ: স্টক শেষ হয়ে আসছে"।
   - পুরোনো চাওয়ায় `src` না থাকলে নাম দেখে ধরা হয়।
2. **বিক্রি দেখে কত কিনবেন (§৬):**
   - কার্ডে আসে "অ্যাপের হিসাব: ৪ দিনে শেষ হবে · করিম চেয়েছেন — ২ বক্স কেনা ভালো"। হিসাবটা `buyNeed()` থেকে আসে, কেনার তালিকা আর হোমও এটাই পড়ে, তাই হিসাব একটাই।
   - "কত কিনবেন" ঘরের শুরুর মান = কাস্টমারের চাওয়া আর অ্যাপের পরামর্শের মধ্যে যেটা বড়। মালিক বদলাতে পারেন।
3. **কেউ না চাইলেও অ্যাপ জানায় (§৬, §৮ "Auto Low Stock"):**
   - "কিনতে হবে"-র মাথায় ভাঁজ করা ঘর: "Nটা ওষুধ শেষ হয়ে আসছে — কেউ চাননি, কিন্তু বিক্রির গতি দেখে অ্যাপ বলছে কিনতে হবে"।
   - একটা করে "তুলুন" বা "সবগুলো তুলুন" চাপলে সেই ওষুধ একই তালিকায় ওঠে (`src: 'auto'`)।
   - শুধু সেই ওষুধ আসে যেগুলোর কোনো খোলা চাহিদা নেই, আর অর্ডার, তালিকা বা দরদামে নেই।
4. **দুবার অর্ডার ঠেকানো (§৪):**
   - মালিক ফোনে বা SR-কে অর্ডার দিয়ে অ্যাপে না লিখলে অ্যাপ আবার কিনতে বলত। তাই কার্ডে **"ফোনে / SR-কে অর্ডার দিয়েছি"** বোতাম: চাহিদা `ordered` হয় (`orderedVia: 'phone'`, PO ছাড়া)।
   - `inProgress()` এখন এমন চাহিদাও "চলমান" ধরে। ফলে হোমের "আজকের অর্ডার", কেনার তালিকা আর অ্যাপের হিসাব কেউই এটা আবার বলে না।
   - কোনো ওষুধ আগেই অর্ডার, দরদাম বা কেনার তালিকায় থাকলে কার্ডে হলুদ লেখা আসে "অর্ডারে আছে (PO-…) — আবার অর্ডার দেবেন না", আর টিক দেওয়া যায় না।
5. **সাপ্লায়ার জোড়া বাধ্যতামূলক নয় (§৩):** মালিকের কোম্পানি-নিয়ম না থাকলে "কে আনবেন"-এ আগে থেকে বসে **গতবার যার কাছ থেকে কেনা** (`lastBoughtFrom`: কেনা → অর্ডার), তারপর কোম্পানির সাপ্লায়ার। ৩,০০০ ওষুধে হাতে সাপ্লায়ার বসাতে হয় না।
6. **অ্যাপে না থাকলেও কাজ চলে:**
   - অ্যাপের বাইরের সাপ্লায়ার: "শেয়ার" দিয়ে WhatsApp / SMS-এ তালিকা পাঠানো যায়, অথবা "ফোনে অর্ডার দিয়েছি"।
   - মাল এলে কেনা সেভ করলেই চাহিদা "মাল এসেছে" হয়।
   - অ্যাপের বাইরের কাস্টমার: "সবাইকে SMS দিন" এক চাপে, অথবা ফোন।
   - গোপনীয়তা: সাপ্লায়ার কখনো কাস্টমারের নাম বা ফোন দেখেন না। শুধু ওষুধ আর পরিমাণ দেখেন (যাচাই করা হয়েছে, supplier portal-এ কাস্টমারের কোনো তথ্য নেই)।
- **নেওয়া হয়নি:**
  - Auto order (রাজি ছাড়া): ChatGPT-ও বলেছে এটা শেষ পর্যায়ের জিনিস।
  - আলাদা "Purchase Planning" মেনু: কেনার তালিকা আগে থেকেই আছে, নতুন মেনু বানালে জটিলতা বাড়ত।
  - আলাদা reservation table: "২৪ ঘণ্টা তুলে রাখুন" আগে থেকেই আছে।
- **যাচাই (২০ নভেম্বর, ফোন):**
  - Azithrocin কার্ডে "১ জন কাস্টমার · দোকানের জন্য ১", "অ্যাপের হিসাব: শেষ হয়ে গেছে · Abdul Karim চেয়েছেন — ২ বক্স কেনা ভালো", কে আনবেন: ★ Rahman, কত: ২ বক্স।
  - "ফোনে / SR-কে অর্ডার দিয়েছি" চাপার পর `buyNeed` থেকে Azithrocin সরে গেল (আগে Azithrocin, Monas, Maxpro ছিল; পরে Monas, Maxpro)।
  - Build পাস। পরীক্ষার ডেটা ফেরানো হয়েছে।

## POS-এর চাওয়া পপআপ — এক ফর্ম (২০২৬-১১-২১, মালিক: "বেশি ক্লিক বা সিদ্ধান্ত যেন নিতে না হয়")
- আগে স্টক-নেই শিটে প্রথমে "কেন দরকার?"-এর ৩টা কার্ড বাছতে হতো। এখন এক ফর্ম:
  1. **কত লাগবে** (+ / −, শুরুতে ১) আর একক। "জানি না" নেই — জরুরিতে সাপ্লায়ার পরিমাণ ছাড়া কিছু পান না।
  2. **কাস্টমার** (ঐচ্ছিক): আগে মোবাইল, পুরোনো কাস্টমার হলে নাম নিজে বসে। খালি রাখলে "দোকানের জন্য"।
  3. একটা টিক: **"জরুরি — সাপ্লায়ারকে এখনই জানান"**। টিক দিলে নিচে লেখা আসে "যাবে: Rahman, ABC" — অ্যাপ নিজে বাছে (কোম্পানির সাপ্লায়ার, আজই দেন এমন আগে, সর্বোচ্চ ৩ জন)। চাইলে "বদলান"।
  4. একটাই বোতাম: "তালিকায় রাখুন" / টিক দিলে "তালিকায় রাখুন ও সাপ্লায়ারকে জানান"।
  5. নিচে ছোট লিংক: "কাস্টমার দাঁড়িয়ে আছেন? কাছের দোকানে খুঁজুন" (আগের কাছের-দোকান ধাপ)।
- সেভের পরে পপআপ বন্ধ হয়, নিচে ছোট বার্তা: "Azithrocin চাওয়া তালিকায় উঠল (আগের চাওয়ার সাথে যোগ হলো) · মালিক দেখে পাঠাবেন"। আগের ফলাফল-কার্ড আর "কোথা থেকে আনবেন?" ড্রপডাউন কাউন্টার থেকে সরানো হয়েছে — সেটা চাওয়া তালিকার কার্ডে "কে আনবেন"-এ আছে (এক কাজের এক দরজা)।
- **নেওয়া হয়নি:** Gemini-র পপআপের "মাল এলে অটো SMS যাবে" লেখা (SMS খরচের নিয়ম — মাল এলে এক চাপে জানানো হয়)।
- যাচাই (২১ নভেম্বর, ফোন ৩৭৫px): Azithrocin → সাধারণ সেভে বার্তা "আগের চাওয়ার সাথে যোগ হলো · মালিক দেখে পাঠাবেন"; 01711-223344 লিখতেই নাম Abdul Karim বসল; জরুরি টিকে "যাবে: Rahman Medicine Distribution, ABC Pharma Distributor" → সেভে "…-কে জানানো হলো"। Build পাস। পরীক্ষার ডেটা ফেরানো হয়েছে।
- কোড: `src/portals/pharmacy/flows/OutOfStock.jsx` (`Flow`, `SupplierPick`; পুরোনো `WhyCard`, `Today`, `RouteLine`, `RouteChoice` মোছা)। সাহায্য-ট্যুর `o-oos`-এর লেখা বদলানো হয়েছে (`src/tour/scripts.js`)।
- **কোথায় খোলে (২০২৬-১১-২১, পরে):** POS-এ স্টক-নেই কার্ড বা তার "চাওয়া রাখুন" চাপলে ফর্মটা **কার্ডের পাশেই পপআপ** হয়ে খোলে (লাইন-ছাড়ের বক্সের মতো; জায়গা দেখে ডানে / বাঁয়ে / উপরে / নিচে সরে)। শিরোনামে ওষুধের নাম, তাই উপরের ওষুধ-ঘর বাদ। "তালিকায় রাখুন" বোতাম নিচে স্থির — ছোট পর্দাতেও লুকায় না। ফোনে নিচ থেকে ওঠা শিট। কেয়ার ডেস্ক, যোগ-বক্স, Rx স্ক্যান বা কাছের-দোকান তালিকা → আগের মতো ড্রয়ার। সাইট-জুড়ে একটা হেল্পার: `AnchoredPanel` + `anchorOf(e)` (`src/ui/overlays/AnchoredPanel.jsx`, নিয়ম `UI_PATTERNS.md`-এ)। যাচাই: কম্পিউটারে কার্ডের পাশে খুলল, ফোনে শিট, সেভে বার্তা এল; Build পাস; পরীক্ষার ডেটা ফেরানো।

## বাকি ৫টা কাজ (২০২৬-১১-২১)
1. **সাপ্লায়ার কখন দেখবেন:**
   - নেটওয়ার্ক সেটিং-এ নতুন ঘর "সাধারণ চাওয়া সাপ্লায়ার কখন দেখবেন": ১ জন চাইলেই / **২ জন চাইলে** (শুরুতে) / ৩ জন চাইলে। ঘরটা `net_settings.minAsks`।
   - স্টক একদম শেষ হলে বা জরুরি টিক দিলে সাথে সাথে যায়।
   - সীমার নিচে থাকলে চাওয়া তালিকায় থাকে। কার্ডে লেখা আসে "আরও ১ জন চাইলে ABC নিজে দেখবেন — না চাইলে এখনই অর্ডার দিন"।
   - POS-এর বার্তাতেও একই কথা আসে। সীমা পার হলে পরের চাওয়ার সাথে সাথে সাপ্লায়ারের তালিকায় যায় (`net_recordDemand`)।
   - সীমা কমালে আগের জমা চাওয়া নিজে থেকে যায় না, পরের চাওয়াতে যায়।
2. **"অর্ডার দেওয়া" কার্ডে "মাল এসেছে? বুঝে নিন":**
   - সাপ্লায়ার অ্যাপে "পাঠিয়েছি" দিয়ে থাকলে অর্ডার পাতার মাল বুঝে নেওয়ার শিট খোলে (`?grn=`)।
   - অর্ডার থাকলেও সাপ্লায়ার "পাঠিয়েছি" না দিলে, বা সাপ্লায়ার অ্যাপে না থাকলে, মাল কেনা ওই অর্ডার দিয়ে ভরা অবস্থায় খোলে (`?po=`)।
   - ফোনে অর্ডার (অ্যাপে অর্ডার নেই) হলে মাল কেনা ওই একটা ওষুধ দিয়ে ভরা খোলে (`?med=&qty=&sup=`)।
   - কম মাল এলে কার্ডে লেখা আসে "আংশিক এসেছে: ৬ বক্স · বাকি ৪ বক্স আসছে" (বাকি মালের অর্ডার `backorderOf` থেকে)।
   - চাওয়া তালিকা থেকে অ্যাপের বাইরের সাপ্লায়ারকে অর্ডার দিলে এখন `offApp` ধরা হয়।
3. **মাল কেনা সেভের পরে "সবাইকে SMS দিন (N জন)":** অপেক্ষার ঘরে এক চাপে SMS যায়, নিজে থেকে নয় (SMS খরচের নিয়ম)। পাঠালে লেখা আসে "✓ SMS গেছে"।
4. **২ দিনেও না নিলে:** "মাল এসেছে" কার্ডে লেখা আসে "N দিন হলো নেননি — আবার ফোন দিন, নয়তো বন্ধ করুন", সাথে ফোন আর "বন্ধ করুন" (বাতিল, নোট "কাস্টমার নেননি")। দিন গোনা হয় `notifiedAt` / `receivedAt` থেকে (নতুন ঘর)।
5. **"বিকল্প দিয়েছি":** অজানা ওষুধ বন্ধ করার নতুন কারণ (`substituted`)।
   - কোনো SMS যায় না।
   - হারানো বিক্রিতে গোনা হয় না।
   - শুধু "বাতিল" আর "জোগাড় করা যায়নি" বাছলে দুঃখপ্রকাশের SMS-এর কথা দেখায়।
- **ঠিক করা ভুল:** লিংক থেকে মাল কেনা খুললে dev mode-এ একই লাইন দুবার উঠত। এখন একবারই ওঠে।
- **যাচাই (ফোন ৩৭৫px):**
  - Monas-এর "বুঝে নিন" → মাল কেনায় Monas (Karim, আগের দাম)।
  - সেভ → "সবাইকে SMS দিন (১ জন)" → "✓ SMS গেছে"।
  - ৩ দিন আগের জানানো → "৩ দিন হলো নেননি"।
  - Tofen → বন্ধ → "বিকল্প দিয়েছি" (SMS নেই লেখা)।
  - Maxpro কার্ডে "আরও ১ জন চাইলে ABC… দেখবেন"। সেটিং "১ জন চাইলেই" করতেই লেখাটা গেল।
  - Build পাস। পরীক্ষার ডেটা ফেরানো হয়েছে।
  - ব্রাউজারে পরীক্ষা হয়নি: অ্যাপের সাপ্লায়ার "পাঠিয়েছি" দেওয়ার পরের পথ (`?grn=`) আর আংশিক-আসার লেখা। কোড আর build ঠিক আছে।
- **পপআপে বিকল্প আর ভাঁজ-করা কাস্টমার ঘর (২০২৬-১১-২১):**
  - **বিকল্প আগে:** একই জেনেরিক আর শক্তির অন্য ওষুধ স্টকে থাকলে পপআপের মাথায় সবুজ লাইন আসে: "বিকল্প আছে (একই ওষুধ) · Zimax 500 · ৳১৫ কম / স্ট্রিপ" আর **কার্টে দিন** বোতাম।
    - চাপলে বিকল্প কার্টে যায় আর পপআপ বন্ধ হয়।
    - বিক্রির খাতায় বদলের হিসাব আগের মতোই থাকে (`subFor`)।
    - এই পথে কোনো চাওয়া লেখা হয় না, কারণ বিক্রি হয়ে গেছে।
    - বিকল্প ঠিক করে POS-এর `findSubstitutes`, কার্ডের বোতামও এটাই দেখায়।
  - **কাস্টমার ঘর ভাঁজ করা:** শুরুতে এক লাইন "কাস্টমারের নম্বর দিন — ঐচ্ছিক, মাল এলে জানাতে পারবেন"।
    - চাপলে খোলে আর কার্সর সরাসরি মোবাইলের ঘরে যায়।
    - POS-এ আগে থেকে কাস্টমার বাছা থাকলে খোলা অবস্থায় আসে, নম্বর বসানো থাকে।
    - কারণ: বেশিরভাগ walk-in কাস্টমার নম্বর দেন না। খোলা দুটো ঘর পপআপ লম্বা করত, স্ক্রল লাগত।
  - **যাচাই:**
    - কম্পিউটারে Azithrocin → বিকল্প লাইন → "কার্টে দিন" চাপলে Zimax 500 কার্টে গেল ("১✓"), পপআপ বন্ধ হলো।
    - নম্বরের লাইন চাপলে মোবাইলের ঘরে কার্সর গেল।
    - ফোনে (৩৭৫px) পুরো পপআপ স্ক্রল ছাড়াই আঁটে।
    - Build পাস। পরীক্ষার ডেটা ফেরানো হয়েছে।
- **পপআপ ছোট করা (২০২৬-১১-২১):**
  - **"তাকে আসলে আছে? গুনে দিন":** এখন এক সরু লাইন (▾)। চাপলে গোনার ফর্ম খোলে, আবার চাপলে বন্ধ হয়।
  - **কাস্টমারের ঘর:** এক লাইন "কাস্টমারের নম্বর (ঐচ্ছিক) ▾", চাপলে খোলে বা বন্ধ হয়। বন্ধ করলেও লেখা হারায় না, লাইনে দেখায় "Abdul Karim · 01711-223344"।
  - **বাকি ঘর ছোট:** কত লাগবে / একক ৪০px (`QtyStepper size="sm"`, অন্য জায়গায় আগের মাপ), জরুরি ঘর পাতলা, সেভ বোতাম সাধারণ মাপের, ঘরের ফাঁক কম।
  - **যাচাই:**
    - কম্পিউটারে (১২৮০px) পপআপ ৫২৫px, স্ক্রল নেই।
    - দুই টগলই খোলে-বন্ধ হয়, নম্বর দিলে বন্ধ লাইনে নাম আর নম্বর দেখায়।
    - ফোনে (৩৭৫px) পুরোটা এক পর্দায়, প্রতিটা ঘর এক লাইনে।
    - Build পাস। পরীক্ষার ডেটা ফেরানো হয়েছে।
- **ফোনে চাওয়া তালিকা যাচাই (২০২৬-১১-২১):**
  - ৩৭৫ আর ৩২০px-এ চারটা ট্যাব দেখা হয়েছে, সব ভাঁজ খোলা অবস্থায়। সাথে নতুন চাহিদা, নেটওয়ার্ক সেটিং আর সমাধান করুন ড্রয়ার। কোথাও কিছু চেপে বসে না, পাতা পাশেও স্ক্রল হয় না।
  - **নিচের বার ছোট করা হয়েছে:** টিক দিলে নিচে যে বার আসে, সেটা ফোনে ২১৫px উঁচু ছিল। শেয়ার আলাদা লাইনে নামত, আর স্ক্রল করলে পর্দার এক-তৃতীয়াংশ ঢেকে দিত। এখন ১৩৩px:
    - সাপ্লায়ারের লাইন এক লাইনে ("…"), পুরোটা মাউস রাখলে দেখা যায়।
    - তিন বোতাম এক সারিতে: অর্ডার দিন · দাম জানুন · শেয়ার (শুধু আইকন)।
    - "আগে দাম জানুন" এখন "দাম জানুন"।
  - **৩২০px:** "২টা অর্ডার দিন" বোতামের ভেতরে তিন লাইনে ভেঙে বাইরে বেরোত। এখন এক লাইনে থাকে, আর এত ছোট ফোনে কার্টের আইকন লুকায়।
  - **জানা সীমা:** কার্ডের "কে আনবেন" বাক্সে লম্বা সাপ্লায়ার নাম শেষে কাটা দেখায় ("Rahman Medicine Distri")। ফোনের নিজস্ব dropdown-এ "…" বসানো যায় না। খুললে পুরো নাম দেখা যায়।

## আপডেট ২০২৬-১১-২৮ (শর্ট লিস্ট)
- ফর্ম: একটাই খোঁজার বাক্স (স্টকসহ), লিস্টে না থাকলে যেমন লেখা তেমন; মোবাইল দিলে আগের কাস্টমারের নাম নিজে।
- কারণ "নেই / কম" আসল স্টক থেকে (store `addRequest`)। ফোনসহ walk-in = কাস্টমার।
- জানানো: `pcTellArrived(ids)` — অ্যাপে থাকলে অ্যাপে ফ্রি, নইলে SMS। বিক্রি করুন → কার্টে ওষুধ + কাস্টমার (`sendToPos`)।
- ⚡ থেকে লিখলে অর্ডারের কার্টে আলাদা করে যায় না — অর্ডার দিন → লাগবে-তে নিজে দেখায়।
- সার্ভার: backend/changes-2026-11-26.md §REQ-১

## আপডেট ২০২৬-১১-২৮ (পরে): মাল এলে নিজে জানানো + তুলে রাখা, রোগী অ্যাপে আসল অবস্থা, বাকি মাল অন্য সাপ্লায়ারে
মালিক: "real life a sotti need hoy" — কাউন্টার "জানান" চাপতে ভুলে যায়, তারপর ওষুধটা অন্যজনকে বিক্রি হয়ে যায়।
- **একটাই নিয়ম** `src/lib/requestArrive.js` — মাল কেনা (`savePurchase`) আর অ্যাপের অর্ডারে "মাল বুঝে নিন" (`receivePO`) দুই পথে একই:
  1. **কে আগে পাবে** (`serveRequests`): যতটা মাল এলো ততটার মধ্যে — আগে তুলে রাখা, তারপর জরুরি, তারপর যে আগে চেয়েছে। যার পুরোটা হয় না সে অপেক্ষায় থাকে (মিথ্যা "এসেছে" নয়)। আগে মাল কেনায় ১ স্ট্রিপ এলেও ৫ জনই "এসেছে" হয়ে যেত — ঠিক হলো।
  2. **নিজে জানানো + ২৪ ঘণ্টা তুলে রাখা** (`arrivedPatch`): ফোন নম্বর থাকলে — অ্যাপে থাকলে অ্যাপে ফ্রি নোটিস, না থাকলে SMS ("… এসেছে — ২৪ ঘণ্টা আপনার জন্য রাখা আছে"); এক ফোনে একবার; অবস্থা "জানানো হয়েছে"। ফোন নেই (দোকানের নিজের লাগবে) → শুধু "মাল এসেছে", কিছু তোলা হয় না। toast: "… · ২ জনকে জানানো হলো (১ অ্যাপে ফ্রি, ১ SMS) — ২৪ ঘণ্টা তুলে রাখা"।
  3. তুলে রাখা মাল POS-এ অন্যকে বিক্রি করতে গেলে আগের মতোই সতর্ক করে (`reservedIn`); ২৪ ঘণ্টা পার হলে নিজে ছাড়া হয় (সময় দেখে, আলাদা কাজ নেই)।
  - "কাস্টমারকে জানান" বাটন থাকল — পরে ফোন নম্বর যোগ হলে বা আবার জানাতে; একই action।
- **রোগী অ্যাপ** (`/patient/waiting` + বেল): দোকানের শর্ট লিস্টই এক রেকর্ড — `asksOnPhone(st, phone)` আমার ফোনে যত চাওয়া (কাউন্টারে বলা হলেও) দেখায়: অপেক্ষায় · দোকান অর্ডার দিয়েছে · **আপনার জন্য রাখা — ২৯/১১ দুপুর ২:২২ পর্যন্ত** · এসেছে। অ্যাপ থেকে চাইলে `pat_waitlist` লাইনে `requestId` থাকে, অবস্থা দোকানের রিকোয়েস্ট থেকে। কাউন্টারে বলা লাইনে মুছুন / টগল নেই ("দোকানে বলেছিলেন — দোকান লিখে রেখেছে")। অন্য কারো জন্য রাখা স্টক রোগীর "স্টকে এসেছে"-তে গোনা হয় না। নিচের লেখা "উত্তর দিন YES / NO / DELIVERY" (যা ছিলই না) বদলে "মাল এলে অ্যাপে জানাবে (ফ্রি), আর ২৪ ঘণ্টা রেখে দেবে"।
- **বাকি মাল → অন্য সাপ্লায়ার** (`po_moveToOther`, orderDeal slice): "বাকি মাল" অর্ডার (কম এসেছিল / "পরে দেব") খুললে ছোট লিংক "অন্য সাপ্লায়ার থেকে আনুন" → অর্ডার বাতিল (সাপ্লায়ার সেই দোকানের হিস্ট্রিতে "বাতিল" দেখে) + লাইন অর্ডারের লিস্টে, কোম্পানি রাখে এমন অন্য সাপ্লায়ার বাছা → "দেখে পাঠান" খোলে। নতুন অর্ডারের পথ নয় — আগের লিস্ট → দেখে পাঠান।
- **ইচ্ছে করে বানানো হয়নি** (devil's advocate): বিকল্প ওষুধ নিজে বদলানো, অটো PO, কাস্টমারের আলাদা নোটিফিকেশন সেটিং পেজ, ETA-র আলাদা SMS, রাখা সময় পার হলে "আসেননি" SMS। "দামি / কম চলে এমন ওষুধে অগ্রিম নিন" পরামর্শও নয় — অগ্রিমের ঘর আগেই আছে, মালিক জানেন কখন নিতে হয়।
- ডেমো: সিডে এখনো কোনো চাওয়ায় ফোন নেই — দেখতে হলে শর্ট লিস্টে "লিখে রাখুন" → মোবাইল 01644-112299 (Nasrin, অ্যাপে) → ওই ওষুধ কিনুন / বুঝে নিন → রোগী অ্যাপ → স্টকের অপেক্ষায়।
- সার্ভার: backend/changes-2026-11-28.md §REQ-২।
- **পুরোটা না হলে আবার "কিনতে হবে"** (একই দিন পরে, মালিক: "real life need hole karo"): মাল এলো কিন্তু কারো পুরো চাওয়া হলো না, আর ওই ওষুধ আর কোথাও আসছে না → তার চাওয়া "অর্ডার দেওয়া" / "অর্ডারের লিস্টে" থেকে নিজে ফেরে "কিনতে হবে"-তে, কার্ডে কমলা লাইন "৩ ট্যাবলেট এসেছিল — পুরোটা হয়নি, আবার কিনতে হবে" (`stillShort`)। আগে চিরকাল "অর্ডার দেওয়া" থাকত, বাকিটা কেউ অর্ডার দিত না। ফেরে না যখন: এই মালেরই "বাকি মাল" অর্ডার খোলা, অন্য অ্যাপ অর্ডার খোলা, বা অন্য সাপ্লায়ারকে ফোনে অর্ডার দেওয়া। কাউকে অর্ধেক দেওয়া হয় না (ভাঙা কোর্স নয়) — কাস্টমার নিজে "যা আছে দিন" বললে কাউন্টারে POS-এ।
- **কার্ডে বিক্রির স্টক আর "রাখা"** (একই দিন পরে): কার্ডের স্টক = বিক্রি করা যায় এমন (অন্যের জন্য তুলে রাখা আর মেনে নেওয়া অনলাইন অর্ডার বাদ — POS-এর সতর্কবার্তার একই `reservedIn`)। রাখা থাকলে লেখা "বিক্রির জন্য নেই · ১ স্ট্রিপ রাখা (Rokeya)" (কয়েকজন হলে "২ জন"); না থাকলে আগের মতো "দোকানে এখন …"। কিনতে হবে-র ব্যাজ "স্টক নেই / স্টক কম" এখনকার বিক্রির স্টক থেকে (চাওয়ার সময়ের লেখা পুরোনো হয়ে যায়)। `reservedIn` এখন নাম নেয় চাওয়াগুলো (events) থেকে — আগে "Walk-in" দেখাত, POS-এর সতর্কবার্তাতেও।

## ২০২৬-১১-২৮ — ChatGPT + Gemini মিলিয়ে বদল
দেখুন [backend/changes-2026-11-28.md](../backend/changes-2026-11-28.md) §FLOW-৮। এই পাতার জন্য: POS-এ স্টকের বেশি চাইলে "বাকি … শর্ট লিস্টে রাখুন — এলে জানাব"; মাল এলে রোগী "স্টকে এলে" বন্ধ রাখলে নোটিস / SMS নয়, তবু ২৪ ঘণ্টা তোলা (`arrivedPatch` → quiet); বিকল্প ওষুধে খাওয়ার পথ মেলে (`routeOf`).
