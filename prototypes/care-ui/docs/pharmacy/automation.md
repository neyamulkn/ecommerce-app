# Automation & AI that replace the paper khata — অটোমেশন
**Portal:** Pharmacy · **Where:** Home (আজকের অর্ডার, নজরে রাখুন), Customers (খাতার ছবি, বাকির SMS), POS (মাইক, তাকে আছে?), AI সহকারী (মাইক) · **Who:** owner / manager (order, leak watch = owner only), cashier (voice, shelf count) · **Plan/add-on:** auto order, leak watch, due SMS = core (SMS credit used); khata photo & voice = `ai_scan` (khata: first 3 pages free in onboarding) · **MVP phase:** 1 (auto order, due SMS, shelf count), 2 (leak watch, khata photo, voice)

## 1. What it does
The owner stops being the shop's memory. Five things the khata-kolom shop does by hand happen on their own and only ask for one tap:
1. **আজকের অর্ডার** — the app works out what to order, from whom, how much, every morning.
2. **নজরে রাখুন** — it reads day-close, voids, returns, discounts and stock counts and points at money or medicine slipping away.
3. **খাতার ছবি থেকে বাকি** + **তাকে আছে?** — move from paper in minutes; sell on day one without counting the whole shop.
4. **মুখে বলে বিক্রি / প্রশ্ন** — "নাপা দুই পাতা আর সেকলো এক বক্স" → cart; "আজ কত লাভ?" → assistant.
5. **বাকির SMS নিজে থেকে** (with bKash/Nagad pay link) and **রিফিল "1 লিখে রেখে দিন"**.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Home → আজকের অর্ডার (`auto/AutoCards.jsx TodayOrderCard`) | One row per supplier: N medicines · ETA · total; tap to see lines with the reason ("৩ দিনে শেষ হবে", "কাস্টমার অপেক্ষায়"), ✕ to drop a line | পাঠান / সব পাঠান |
| Home → নজরে রাখুন (`LeakCard`, owner only) | Red/amber facts per person or medicine, last 30 days | প্রমাণ দেখুন (N) · দেখেছি |
| প্রমাণ drawer (`auto/LeakProof.jsx`) — 2026-11-23 | The rows behind one alert: date, time, what, person, note (customer / medicine), bill no. (link to বিক্রির ইতিহাস `?q=INV`), ৳ | দেখেছি · ঠিক করার জায়গা |
| বিক্রির হিসাব → কর্মী (2026-11-23) | Same alerts above the staff list + "নজরে N" chip on each person (owner / `view_cost`) | → প্রমাণ |
| Customers → বাকির SMS bar (`auto/DueAuto.jsx`) | One line: rule, min due, pay link, last sent | বদলান (popover) |
| Customers → খাতার ছবি থেকে বাকি (`auto/KhataScanSheet.jsx`) | Photo(s) → rows name · phone · due; amber rows first; phone match → added to existing customer | N জনের বাকি তুলুন |
| POS → out-of-stock sheet → তাকে আসলে আছে? (`auto/ShelfCount.jsx`) | Only for a medicine never entered; qty + MM/YY → Opening Stock batch | স্টকে তুলুন, বিক্রি চালু রাখুন |
| POS → 🎤 (`auto/VoiceSheet.jsx`) | Speak; parsed list with ✓ / "পাওয়া যায়নি" | N টা ওষুধ কার্টে দিন |
| AI সহকারী → 🎤 | Speak a question; it lands in the box | পাঠান |

## 3. User flows
1. Morning: owner opens Home → আজকের অর্ডার shows Rahman (৪টা · ৳১২,৪০০), ABC (২টা) → taps "সব পাঠান" → POs created; on-app suppliers see them at once, others get SMS. Lines already on an open PO never repeat.
2. Weekly: leak watch shows "Rahim-এর দিনশেষে ক্যাশ কম — ৩০ দিনে ৩ বার, মোট ৳৩২০" → owner opens day close, turns on two-person count; taps দেখেছি.
3. Day 1 of a new shop: Customers → খাতার ছবি → 3 pages → 40 dues imported in 5 minutes. Cashier sells; a medicine shows "স্টক নেই" but it is on the shelf → "তাকে আছে?" → 4 strips, 08/27 → sale continues.
4. Rush hour: cashier taps 🎤, says the order, checks two green lines, taps add, takes payment.
5. Saturday (shop's rule): every customer with বাকি ≥ ৳২০০ gets "আপনার বাকি ৳X। বিকাশ/নগদে দিন: link". Refill SMS: "রেখে দিতে 1 লিখে উত্তর দিন" → reply reserves the medicine for 24 h.

## 4. Business rules
- **Reorder level is automatic** (`auto/reorder.js`): level = daily × (delivery days + 4 safety days); daily = 0.6 × 7-day + 0.4 × 28-day average (seasons already in the history). Delivery days: supplier `sameDay` → 1, else 2. Order qty = daily × (delivery + 12 cover days) − stock + waiting customers − already on open POs, rounded up to the buying unit. Rate = cheapest recent rate (rate book). Runs once a day; a level the owner sets by hand (`reorderManual`) is never overwritten. Settings → "কখন আবার কিনবেন — পরামর্শ দিন" off = no automatic levels.
- **Leak watch** (`auto/leakWatch.js`, window 30 days): cash short 3+ times or ৳250+ per person; 3+ voids per person (red if 2+ after 8 pm); 4+ near-cap discounts; same medicine short in 2+ counts (red when controlled); **2026-11-23:** 3+ returns paid back in cash by one person (`cashReturnTimes`), 3+ বাকি bills to customers with no phone number by one person (`dueNoPhoneTimes` — the made-up-name pattern). Every alert carries `rows` (proof). Red alerts (cash short, antibiotic without Rx) also go to the bell (owner / `view_cost`, hidden once দেখেছি) → বিক্রির হিসাব → কর্মী. Text states facts and a fix ("নোট ধরে গোনা চালু রাখুন"), never blames. Owner only; "দেখেছি" hides it for the day it was seen. Thresholds are settings in the real build.
- **Khata import**: AI never creates a customer silently — the owner taps import. Same phone → amount added to that customer's due (`openingDue` kept for audit), never a duplicate. Unreadable phone → amber until fixed or cleared. Default credit limit = due rounded up to ৳500 (min ৳2,000).
- **Shelf count (soft start)**: shown only when the medicine has no batch at all (never entered) and `aw_softStart` is on. Needs qty + expiry; cost = current WAC (fixed by the next purchase). Writes an `Opening Stock` movement (source `shelf`). Turn soft start off when the first full count is done.
- **Voice**: nothing goes to the cart without the tap; unknown names are listed as "পাওয়া যায়নি" and skipped; quantity words (এক…দশ, ১–৯, দুইটা, আধা) and units (পাতা/স্ট্রিপ, বক্স, টা/ট্যাবলেট, বোতল) are understood; Rx-only / controlled lines still go through the Rx gate at payment.
- **Due SMS**: rule weekly (weekday) or "over limit"; minimum due; optional pay link; runs once a day; uses SMS credit; customers without phone are skipped; a customer can reply STOP (backend) to stop reminders.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `reorder_levels` | pharmacy_id, outlet_id, medicine_id, daily, lead_days, safety_days, level, manual bool, computed_at | nightly; `medicines.reorder` in prototype |
| `auto_orders` | id, pharmacy_id, date, supplier_id, lines json, status (suggested/sent/dropped), po_id | what was suggested vs sent (learning) |
| `leak_alerts` | id, pharmacy_id, key, kind, staff_user_id, medicine_id, amount, count, window_from, window_to, seen_at | nightly; owner card + weekly SMS |
| `customer_imports` | id, pharmacy_id, file_paths json, raw_json, rows, total, created_by | khata photo audit |
| `due_reminder_rules` | pharmacy_id, on, rule, weekday, min_due, pay_link | one row per pharmacy (`aw_dueAuto`) |
| `sms_log` | + auto bool, kind | existing |
| `refill_holds` | id, pharmacy_id, customer_id, medicine_id, base_qty, until, from_sms_id | created by inbound SMS "1" |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | /api/v1/pharmacy/auto/today-order | — | groups by supplier (lines, why, total) | PURCHASE |
| POST | /api/v1/pharmacy/auto/today-order/send | supplier_ids[], dropped line ids | POs created | PURCHASE |
| PATCH | /api/v1/pharmacy/medicines/{id}/reorder | level \| null (back to auto) | level | INVENTORY |
| GET | /api/v1/pharmacy/auto/leaks · POST /{key}/seen | — | alerts | owner |
| POST | /api/v1/pharmacy/customers/khata-scan | image[] | rows (shape in `auto/khataScan.js`) | CUSTOMERS + `ai_scan` |
| POST | /api/v1/pharmacy/customers/khata-import | rows | created/updated customers | CUSTOMERS |
| POST | /api/v1/pharmacy/stock/shelf-count | medicine_id, unit, qty, expiry | batch | SELLERS (soft start on) |
| POST | /api/v1/pharmacy/pos/voice-parse | text | lines (same as `parseSpoken`) | SELLERS |
| PUT | /api/v1/pharmacy/settings/due-reminders | rule | rule | owner |
| POST | /api/v1/sms/inbound (webhook) | from, text | — (refill hold / STOP) | gateway signature |

## 7. Backend responsibilities (not visible on screen)
- Scheduler (per tenant, local time Asia/Dhaka): `RecalcReorderLevels` 05:00, `BuildTodayOrder` 07:00 (push to owner), `LeakWatch` 02:00 + weekly owner SMS line (Saturday 21:00), `SendDueReminders` 10:00 on the rule's day, `ExpireRefillHolds` hourly. All idempotent per (tenant, date).
- Festival uplift: a platform calendar (Eid ul-Fitr, Eid ul-Adha, Ramadan start, winter, monsoon) multiplies `daily` for categories that rise (ORS, fever, antacid, allergy) for the 2 weeks before.
- Leak watch reads only server data (closings, voids, returns, overrides, count adjustments); thresholds per pharmacy; staff can never see it (policy `LeakAlertPolicy@view` = owner/co-owner).
- Khata OCR + voice parse run on queue `ocr`; keep images private (S3) and raw JSON for audit and model improvement; meter usage per tenant.
- Inbound SMS webhook: "1" → `refill_holds` (reserve stock, counter notification); "STOP" → opt out of due reminders.

## 8. Integrations with other modules
Stock (levels, opening stock), Purchase orders (auto POs), Suppliers (delivery days, SMS), Day close (cash short), Sales (voids, returns, overrides), Stock count (shortages), Customers (dues, SMS), POS (voice, shelf count), Settings (reorder auto, SMS credit), AI assistant (voice).

## 9. Edge cases
No sales history for a medicine → no automatic level (manual stays). Supplier not on the app → PO goes by SMS. Two outlets → levels per outlet. Owner drops a line → remembered in `auto_orders` so tomorrow it is not suggested again unless stock falls further. Khata row with the same phone twice → summed. Voice in a noisy shop → typed box + samples; nothing is added without the tap.

## 10. Open questions
Leak thresholds per shop size; whether managers may see leak watch for their own outlet; SMS cost of weekly reminders on the Starter plan; festival calendar source.

## 11. Prototype reference
`src/mock/slices/pharmacyAuto.js` (state + actions, demo staff history), `src/portals/pharmacy/auto/` (`reorder.js`, `leakWatch.js`, `AutoCards.jsx` + `useDailyJobs`, `khataScan.js`, `KhataScanSheet.jsx`, `DueAuto.jsx`, `ShelfCount.jsx`, `voice.js`, `VoiceSheet.jsx`), Dashboard / Customers / POS / OutOfStock / Assistant wiring.

## Demand plan — বিক্রির গতি, শেষ হতে চলা, মৌসুম (2026-11-15)
Owner's need: "কোন ওষুধ বেশি বিক্রি হয় / কম বিক্রি হয়, বেশি বিক্রির ওষুধ কমে গেলে জানাও, আর মৌসুমের আগে (জ্বর / শীত) বলে দাও কোনটা বাড়তি রাখতে হবে।"
Code: `src/portals/pharmacy/auto/demandPlan.js` (calc), `auto/SpeedTab.jsx` (Stock → **বিক্রির গতি**), bell items in `menu.js` notifications, `SeasonHint` in `auto/AutoCards.jsx` (dashboard, under আজকের অর্ডার).

### 1. Speed class (ABC by money)
- daily sale (base units) = same as auto reorder: `0.6 × avg(last 7 days) + 0.4 × avg(last 28 days)` (`F_engine.demand`).
- value per day = daily × MRP. Sort by value; running share of total:
  - **বেশি বিক্রি** = medicines that make the first ~70% of sale value (never let these run out)
  - **মাঝারি** = next ~20% · **কম বিক্রি** = last ~10% · **বিক্রি নেই** = no sale in 28 days
- days left = sellable stock ÷ daily. List shows "দিনে ~X", stock, "~N দিন চলবে"; red when ≤ delivery + 6 days, amber "বেশি কেনা" when > 90 days.

### 2. Fast seller running out (bell)
- `fastRunningOut`: class **বেশি বিক্রি** and days left ≤ supplier delivery days (`leadDaysOf`: same-day 1, else 2) + safety 4 + 2.
- Bell: "বেশি বিক্রির Nটা ওষুধ শিগগির শেষ — Napa 500 (২ দিন)…" → Stock → বিক্রির গতি. They are already on আজকের অর্ডার (auto reorder); the alert makes the owner look, because these lose customers. Id = medicine ids → a new medicine running out is a new unread alert.

### 3. Season look-ahead (next month)
- From the sales history, per medicine: average daily sale in each calendar month (all past years).
- **lift = (next month's history average ÷ this month's history average) − 1**. The shape comes from history only; it is applied to today's pace: next daily = today's daily × (1 + lift). So a shop that grew or shrank still gets the right extra.
- Flag when lift ≥ 25% (below that is normal noise). Extra to keep = (next daily − today daily) × days in next month, rounded up to the buying unit (box).
- Reason text by category **only in its real months** (জ্বর / ডেঙ্গু Jun–Oct, এলার্জি / শীত Nov–Apr, শ্বাসকষ্ট / ঠান্ডা Nov–Mar, ভিটামিন Nov–Feb, গরমে পেটের অসুখ Apr–Aug); otherwise "গত বছরগুলোতে এই মাসে বেশি বিক্রি হয়েছে".
- Shown in the **last 20 days** of the month (bell + dashboard line); always visible on the বিক্রির গতি tab.
- **আগাম অর্ডার:** items start ticked → "আগাম অর্ডার দিন" → one PO per supplier (bulk rule), note "`<মাস>`-এর মৌসুমের আগাম অর্ডার". An item with an open PO carrying that note shows "✓ আগাম অর্ডার দেওয়া" and drops out of the bell / dashboard (no nagging).
- Demo: `F_engine.history()` = 760 days with seasons (`SEASON`: Napa / Napa Extra / Napa Syrup / Orsaline ×1.5 Jul–Sep; Fexo / Monas ×1.3 Dec–Apr; Ceevit ×1.2 Dec–Jan). In mid-November the tab shows December: Fexo +37%, Monas +28%.

### Real build (Laravel)
- Nightly job `DemandPlan` per tenant + outlet (queue `reports`), reading `sale_lines` (base qty, outlet, date):
  - table `medicine_demand_daily` (outlet_id, medicine_id, date, qty_base) — rolled up by `AggregateDailySales`
  - table `medicine_demand_month` (outlet_id, medicine_id, month 1–12, avg_daily, days_seen) — refreshed monthly
  - table `medicine_speed` (outlet_id, medicine_id, daily, value_per_day, class fast|mid|slow|none, days_left, computed_at)
- API: `GET /api/v1/pharmacy/demand/speed?class=`, `GET /api/v1/pharmacy/demand/season?month=`, `POST /api/v1/pharmacy/demand/season/order` (creates POs per supplier, note = season).
- Notifications: `FastSellerRunningOut` (daily, after stock change too), `SeasonAhead` (from day 10 of the month, once per item per season).
- Tunables (pharmacy settings, defaults as above): ABC cut 70 / 90, season threshold 25%, look-ahead window 20 days, safety days 4.
- Later (owner's choice): festival calendar (Eid / Ramadan / পূজা, moving dates) as extra lifts; area-level seasons from the network (dengue reports) as a hint.

### 4. Festival calendar — রমজান, ঈদ, পূজা … (2026-11-15)
Code: `auto/festivals.js` (calendar + calc), `auto/FestivalCard.jsx` (Stock → বিক্রির গতি → **সামনের উৎসব**), bell item in `menu.js`, dashboard line in `SeasonHint`.
- **Who sets the dates:** NK keeps a national calendar (`PLATFORM_FESTIVALS`: রমজান, ঈদুল ফিতর, পহেলা বৈশাখ, ঈদুল আজহা, দুর্গাপূজা — demo 2027 dates, each with days, reminder days, category lifts and a reason). The pharmacy owner can **move a date** ("তারিখ"), **turn one off** (✕, turn on again from "বন্ধ রাখা"), or **add a local event** (name, date, days, which kinds of medicine sell more, how much %). State: `aw_festivalEdits` { [id]: { start?, off? } }, `aw_ownFestivals` [ … ] (slice pharmacyAuto: `aw_editFestival`, `aw_addFestival`, `aw_removeFestival`).
- **Yearly (kept simple — owner's decision 2026-11-15):** when a festival is over it comes back on the **same date next year** by itself. Eid / Ramadan / Puja really move with the moon / almanac — the row says "চাঁদ দেখে বদলাতে পারে" and the owner moves the date when needed (NK can also publish the new year's dates). No Hijri / almanac maths.
- **What to stock:** for each medicine whose category the festival lifts and which sells now: extra = today's daily sale × lift × festival days, in the buying unit. List with ticks → "`<উৎসব>`-এর আগাম অর্ডার" → one PO per supplier (note = "`<উৎসব>`-এর আগাম অর্ডার"); ordered items show ✓ and stop the reminder.
- **Reminders:** each festival has its own lead time (রমজান 30 days, ঈদুল আজহা 21, ঈদুল ফিতর / পূজা 14, বৈশাখ / own events 7). Inside that window (and something still to order) → bell "`<উৎসব>` N দিন পরে — আগে থেকে রাখুন" + dashboard line.
- **Real build:** table `festival_calendar` (platform: id, name, start_date, days, moon bool, notify_days, lifts json, reason, year) edited in Admin; `pharmacy_festival_overrides` (pharmacy_id, festival_id, start_date, off); `pharmacy_festivals` (own events). Job `FestivalAhead` daily; API `GET /api/v1/pharmacy/demand/festivals`, `PATCH …/festivals/{id}` (move / off), `POST …/festivals` (own), `POST …/festivals/{id}/order`.

### 5. UX review fixes (2026-11-15)
- **Easy to find:** menu স্টক → "বিক্রির গতি ও মৌসুম"; on the Stock page (any other tab) a one-line `SpeedNudge` appears when there is something to act on ("বেশি বিক্রির N টা ওষুধ শেষ হতে চলেছে · ডিসেম্বরে N টার চাহিদা বাড়বে · রমজান N দিন পরে → বিক্রির গতি"). The overflow chip is now just "আরও".
- **Urgent first:** running-out card → season card (only while something is left to order; otherwise one green line "… আগাম অর্ডার দেওয়া হয়েছে") → festivals (only the ones needing action + the next one; "সব উৎসব দেখুন (N)") → the speed list. The Stock search box is hidden on this tab (it did not search it).
- **Words:** the classes are by money — the list says so and every row shows "দিনে ~X (~৳Y)", so an expensive medicine with few sales in "বেশি বিক্রি" makes sense.
- **Per outlet:** `F_engine.demand` and the season history now read the outlet whose stock is open (`stockOutlet`), not always Main — speed, auto reorder, today's order and season follow the outlet. Gap: a warehouse has no sales of its own; its reorder should come from the shops it supplies (sum of their demand) — not built yet.

### স্টক কমলে নিজে — একসাথে অনেক ওষুধ, আর "কত আনবেন" (২০২৬-১১-২০)
- **একসাথে অনেক ওষুধ:**
  - কেনার তালিকা → নিজে থেকে: প্রতিটা ওষুধে টিক, সাথে "সব বাছুন"। টিক দিলে নিচে বার আসে, "একসাথে বসান" চাপলে শিট খোলে।
  - শিটের প্রতিটা ঘর শুরুতে **"যেমন আছে"**। তাই আলাদা সাপ্লায়ারের ওষুধ একসাথে বাছলেও শুধু যে ঘর বদলান সেটাই বদলায়।
  - কে আনবেন: যেমন আছে / অ্যাপ বেছে দিক / সবগুলো একজন / এলাকার সবাই / বন্ধ।
  - সীমা: যেমন আছে / অ্যাপের হিসাবে। সবার জন্য এক সংখ্যা দেওয়া যায় না, কারণ প্যাক আলাদা।
  - প্রতিবার কত আনবেন: যেমন আছে / অ্যাপ হিসাব করবে / নির্দিষ্ট N বড় প্যাক।
- **কত আনবেন (`rs_rules[id].qty`):** ফাঁকা থাকলে অ্যাপ হিসাব করে (সীমার দ্বিগুণ − স্টক)। নির্দিষ্ট দিলে সাপ্লায়ারের প্রস্তাবে সেই পরিমাণ যায়।
- **"সাপ্লায়ার জিজ্ঞেস করবেন" আলাদা মোড রাখা হয়নি:** সব প্রস্তাবই দোকান "রাজি" দেওয়ার আগে দেখে, আর তখন পরিমাণ বদলাতে পারে। তাই ওই মোড একই কাজ দুবার করত।
- **শুরুর সেটিং (২০২৬-১১-২০, মালিক: "konta best hobe"):**
  - **সাপ্লায়ার স্টক দেখেন = "শুধু কমলে": চালু।** শুধু দোকান যাঁদের সাথে নিজে যুক্ত হয়েছে, তাঁরাই দেখেন। "রাজি" ছাড়া কিছু অর্ডার হয় না।
  - **বাছা নেই এমন ওষুধ এলাকার সবাই দেখবেন: শুরুতে বন্ধ** (`RS_DEFAULTS.open = false`)। মালিক সেটিং থেকে চালু করবেন। ChatGPT-র রায়ও এটাই: "Supplier Demand Network — নেটওয়ার্ক তৈরি হওয়ার পর"।
  - হাতে পাঠানোর "এলাকার সব সাপ্লায়ারকে দেখান" বোতাম আগের মতোই আছে।
  - নেটওয়ার্ক সেটিংয়ের পুরোনো মানও এই পথেই: `autoShareConnected: true` (শুধু যুক্ত সাপ্লায়ার), `publishPublic: 'manual'`।

### "নিজে থেকে" পাতা — Gemini-র auto_purchase_request_rules ফাইল থেকে যা নেওয়া হলো (২০২৬-১১-২০)
1. **নিয়ম এক বাক্যে:**
   - ওষুধ খুললে সবুজ ঘরে লেখা থাকে, যেমন: "Azithrocin 500-এর স্টক ২ বক্স + ২ স্ট্রিপে নামলে Rahman জানবেন, এখনকার হিসাবে ৫ বক্স আনার প্রস্তাব দেবেন — আপনি রাজি দিলে তবেই অর্ডার।"
   - বন্ধ, কেউ বাছা নেই, আর অ্যাপে নেই এমন সাপ্লায়ার: তিনটার জন্য আলাদা বাক্য।
2. **সাপ্লায়ার দিয়ে ছাঁকনি:** সব / প্রতিটা সাপ্লায়ার / কেউ বাছা নেই / বন্ধ। একজন বাছলে "সব বাছুন"-এর জায়গায় আসে **"Rahman-এর সব বাছুন (৩টা)"**, তারপর "একসাথে বসান"।
3. **উপরে ৩টা সংখ্যা:** নিয়ম চালু (১৪/১৬) · এখন সীমার নিচে · অর্ডারে / পথে।
4. **প্রতিটা সারিতে চালু/বন্ধ সুইচ:**
   - বন্ধ করলে সাপ্লায়ার = 'off' (নিজে কিনব)।
   - চালু করলে আগের মতো অ্যাপ নিজে বাছে (কোম্পানির নিয়ম, নয়তো সেরা সাপ্লায়ার)।
5. **সাপ্লায়ারের প্রস্তাবে ছোট বার্তা:** সাপ্লায়ারের রিস্টক পাতায় "দোকানকে কিছু বলবেন? (ঐচ্ছিক)" ঘর (১২০ অক্ষর পর্যন্ত)। `rs_offer(lines, note)` আগে থেকেই note নিত, আর দোকানের দরদাম কার্ড (`DealCard`) সেটা দেখায়।
- **নেওয়া হয়নি:**
  - "Confirm via Msg": রাজি দেওয়ার সময় পরিমাণ এমনিতেই বদলানো যায়।
  - প্রতি ওষুধে Notify / Watch টিক: একবারের "সাপ্লায়ার দেখবেন" সেটিংই সব ওষুধে খাটে।
  - সাপ্লায়ারের আলাদা Watch Threshold: একই ওষুধে দুটো সীমা থাকলে গোলমাল হয়।
  - Save বোতাম: সাথে সাথে সেভ হয়।
  - pcs (পিস) হিসাব আর বড় টেবিল।
- **যাচাই (২০ নভেম্বর, ফোন ৩৭৫px):**
  - তিনটা সংখ্যা দেখাল: ১৪/১৬ · ৭ · ৪।
  - Rahman বাছতেই "Rahman Medicine Distribution-এর সব বাছুন (৩টা)" এল। Azithrocin খুললে নিয়মের বাক্য ঠিক এল।
  - সুইচ বন্ধ করতেই ১৪/১৬ থেকে ১৩/১৬ হলো, ওষুধটা "বন্ধ" ছাঁকনিতে চলে গেল।
  - সাপ্লায়ারের বার্তার ঘর build পাস করেছে, কিন্তু ব্রাউজারে খুলে দেখা হয়নি।
  - পরীক্ষার ডেটা ফেরানো হয়েছে।
