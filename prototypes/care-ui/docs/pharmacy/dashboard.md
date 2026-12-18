# Dashboard — ড্যাশবোর্ড (আজকের ব্যবসা / আজকের কাউন্টার / আজকের কাজ)
**Portal:** Pharmacy · **Menu:** ড্যাশবোর্ড (bottom nav "হোম") · **Routes:** `/pharmacy` · **Who:** all roles (`ALL`); content is role-aware · **Plan/add-on:** all plans; outlet compare = Enterprise/multi-outlet; owner summary SMS needs SMS credit · **MVP phase:** 1

## 1. What it does
The first screen after login (cashiers land on POS). One role-aware page that answers "how is today going and what must I do now?": KPIs for the selected outlet (or সব আউটলেট for owners), a short daily checklist **আজকের কাজ** (top 3 + আরও), alerts (low/out of stock, expiring, dues, online orders, Rx, supplier dispatch, offers, follow-ups, offline oversell), quick actions, and for owners an all-outlet comparison and a one-tap daily summary by SMS/WhatsApp. Cost/profit numbers appear only with `view_cost`. The shell's global search and notification bell (from `menu.js` `pharmacyShell`) live on every page and are described here.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Header | Title by role (আজকের ব্যবসা / আজকের কাউন্টার / আজকের কাজ / স্টক ও কেনা), greeting, outlet, role badge, plan + trial days | — |
| Setup banner (owner, `setupDone=false`) | "সেটআপ শেষ হয়নি" | → `/onboarding` |
| BusinessView (owner, co-owner, managers, accountant…) | KPIs: sales, invoices, collected, due, profit*, expense, stock value*, low/out/expiring; payment split; register card; inbox (online orders, Rx, requests, POs); recent sales | Quick actions: নতুন বিক্রি, মাল কেনা, ওষুধ খুঁজুন, চাওয়া ওষুধ |
| OutletCompare (owner, outlet = all) | Per outlet: sales, collected, due, profit*, expense, stock value*, low/out | Switch outlet |
| OwnerSummary | Prefilled text "Shifa Pharmacy — আজ: বিক্রি ৳…, জমা ৳…, বাকি ৳…, লাভ ৳…" | SMS / WhatsApp পাঠান |
| CashierView | Today's own sales, cash in drawer, held, dues list, quick actions (কাস্টমার, চাওয়া ওষুধ, ফেরত/বিল) | নতুন বিক্রি |
| PharmacistView | Rx inbox, Care Desk cases (own/shared only), follow-ups, sell-first (≤60 days expiry), controlled reminders | Rx · Scan Rx · Care Desk |
| StoreView | Reorder list (≤ reorder level), expiring, incoming POs, requests | নতুন কেনা · মাল বুঝে নিন · স্টক গণনা |
| আজকের কাজ card (`today-tasks`) | Progress %, tasks by role; auto tasks tick themselves from data, others are ticked by the user | Tap task → page |
| Notification bell (shell) | Live items (see §4) | Tap → target page |
| Global search (shell) | Medicines (stock badge, Sell / Find nearby / Packaging), customers (due), invoices (Return), Rx, suppliers | Open / action |

\* only with `view_cost`.

## 3. User flows
1. **Owner morning:** login → Dashboard (outlet main) → আজকের কাজ shows "ক্যাশ ড্রয়ার খুলুন" auto-done (cashier opened) → bell "৩টা ওষুধ কম স্টকে" → taps → Stock low tab.
2. **Owner night:** outlet সব আউটলেট → compares branches → OwnerSummary → WhatsApp to own number → logged.
3. **Cashier:** login lands on POS; Dashboard via হোম shows own counter: today's bills, dues to collect, tasks open / orders / dues / close.
4. **Pharmacist:** tasks orders · rx · expiry · requests; Care Desk "Rx এসেছে — Nasrin" → one tap loads the Rx into POS.
5. **Global search:** type "napa" → medicine row with stock badge → "বিক্রি করুন" sends 1 Strip to POS draft; out of stock → "আশেপাশে খুঁজুন" → Stock Network.

## 4. Business rules
- **Phone home is short (2026-11-14):** below 768 px the owner/manager home shows only today's money (sales, collected, due, profit), quick actions, আজকের কাজ, and the attention row (online orders, Rx, goods in transit, low/out stock, expiring). Expense, extra income, owner summary, AI tips, trend, register, stock health, requests, recent sales and add-ons sit behind one "আরও দেখুন" card (with "কম দেখান" at the end). Desktop/tablet unchanged.
- A register row without `status` is treated as open (seed rows carry only `openedAt`); open since an earlier day → task "DD/MM-এর দিনশেষ করুন".
- Owner daily summary is the **all-outlet** total; when there is more than one outlet it says so under the title so it is not confused with the single-outlet KPI cards above. All AI tip / alert text uses Bangla digits (`F_engine.js` push + `tk`).
- **Role views:** cashier → CashierView; pharmacist → PharmacistView; store → StoreView; owner/manager and all other roles → BusinessView (`isOwner` only for owner).
- **Task sets (`TASK_ROLES`):** cashier & sales_staff: open, orders, dues, close · pharmacist: orders, rx, expiry, requests · store: receive, low, expiry, requests · others: all 10. Supplier tasks: **receive** "আসা মাল বুঝে নিন" (auto: no dispatched PO) and **supplier** "সাপ্লায়ারের আদায় নিশ্চিত করুন" when a connected supplier wrote a collection waiting for us (auto), else "সাপ্লায়ারের বাকি দেখুন" with total payable (manual tick). Auto tasks: open (register opened or closed today), orders (no `new` online orders), rx (no new Rx), close (register closed today). Manual ticks (expiry, dues, requests, low) are per user per day (prototype: localStorage).
- **KPIs (today, selected outlet):** sales = Σ total; invoices; collected = Σ paid; due = sales − collected; profit = Σ sale profit (WAC snapshot); expense = today's approved expenses; payment split by method; stock value = sellable qty × WAC; low = 0 < stock ≤ reorder; out = stock ≤ 0; expiring = batches with qty > 0 expiring in ≤90 days. **Voided sales must be excluded** (prototype includes them).
- **Outlet scope:** owner/co-owner may pick `all`; others see their assigned/own outlet only (`sessionSetOutlet` rejects `all`).
- **Notifications (bell), computed live:** new online order; Care Case `rx_ready` ("Rx এসেছে — patient") and follow-up due; Rx access granted (not linked to a case); offline oversell "স্টক মেলান"; N medicines low; N out of stock; N batches expiring ≤30 days; PO dispatched by supplier; supplier offers on a request; follow-ups due ≤5 days; customers with due > 30 days. Read state per user (`ses_notifRead`).
- **Search:** min 2 chars, normalised (no spaces/dashes), max 30 results; real build uses `searchMeds` rules (Bangla, aliases, sound keys, typos — see cross/search-names).
- **Owner summary text** from server numbers; channel SMS or WhatsApp; logged in SMS log as `owner_summary`; scheduled daily at Settings `notify.ownerTime` (22:00) when `notify.ownerDaily`.
- Care cases shown only if opened by / booked by / shared to this pharmacy.

## 5. Data (tables & key columns)
Mostly reads. Own tables:
| Table | Key columns | Notes |
|---|---|---|
| `notifications` | id, pharmacy_id, user_id (nullable = role/outlet broadcast), outlet_id, kind (`online_order`/`rx_ready`/`care_followup`/`rx_access`/`stock_alert`/`low_stock`/`out_of_stock`/`expiring`/`po_dispatched`/`supplier_offer`/`followup_due`/`due_overdue`), title, body, link, tone, ref_type/ref_id, created_at | Laravel database notifications; dedupe key per (kind, ref, day) |
| `notification_reads` | notification_id, user_id, read_at | prototype `ses_notifRead` |
| `daily_task_ticks` | user_id, date, task_key, done_at | prototype localStorage `care-ui-tasks-YYYY-MM-DD` |
| `owner_summary_logs` | id, pharmacy_id, channel (`sms`/`whatsapp`), to, text, sms_id, at | `ses_summaryLog` |
| `daily_sales_summaries` | see analytics.md | KPIs for closed days / outlet compare |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/pharmacy/dashboard?outlet_id=|all` | — | `{view, kpis{sales, invoices, collected, due, profit?, expense, stock_value?, low, out, expiring, by_method}, outlets[]?, register, inbox{online_orders, rx, requests, pos}, recent_sales[], tasks[]}` | any role; outlet in scope; cost fields need `view_cost` |
| POST | `/api/v1/pharmacy/dashboard/tasks/{key}/tick` | done bool | task state | self |
| GET | `/api/v1/pharmacy/notifications?unread=` | — | list | self |
| POST | `/api/v1/pharmacy/notifications/read` | ids[] | ok (`sessionMarkRead`) | self |
| GET | `/api/v1/pharmacy/search?q=` | — | grouped results (medicines, customers, invoices, rx, suppliers) | role-filtered groups |
| POST | `/api/v1/pharmacy/owner-summary/send` | channel, to, text? | log row (`sessionSendSummary`) | OWNERS |
| PATCH | `/api/v1/pharmacy/session/outlet` | outlet_id | session (`sessionSetOutlet`) | scope check |

## 7. Backend responsibilities (not visible on screen)
- `DashboardService` builds the role payload; today's numbers live (indexed by outlet + sold_at), other outlets from `daily_sales_summaries` + today's partial summary; cached 30–60 s per (tenant, outlet, role).
- Notifications are **generated by events**, not by scanning on every page load: `OnlineOrderPlaced`, `CareCaseRxReady`, `FollowUpDue` (scheduler), `RxAccessGranted`, `StockOversold`, `LowStockReached`/`OutOfStock` (after stock movements, deduped daily), `BatchExpiringSoon` (nightly), `PurchaseOrderDispatched`, `SupplierOfferReceived`, `DueOverdue` (nightly). Broadcast via Laravel Reverb/Pusher for live bell + push.
- Scheduler: `SendOwnerDailySummary` at `notify.ownerTime` (queue `sms`), nightly expiry/due scans 01:00.
- Search: tenant search index (medicines incl. aliases, customers by phone/name, invoice no exact/prefix, Rx code, suppliers); permissions filter groups (e.g. no supplier rows for cashier).
- Audit: outlet switch (optional), owner summary sent.

## 8. Integrations with other modules
POS, Sales, Day close (register card/tasks), Customers (dues), Stock (low/out/expiring, sell-first), Purchase orders (dispatched), Requests (open), Online orders, Rx Inbox, Care Desk, Finance (expense), Settings (notify switches, plan/trial), Onboarding wizard.

## 9. Edge cases
- New shop with no sales → empty states with next step ("প্রথম বিল করলে এখানে দেখাবে").
- Outlet without live data (prototype uses demo `ses_outletToday`) → zeros.
- User whose role has no outlet → error "আউটলেট দেওয়া হয়নি".
- Many notifications → group counts (low/out are already aggregated).

## 10. Open questions
- Should manual task ticks be shared per outlet (any cashier ticks "dues") or per user?
- Notification retention / auto-clear when the condition is resolved (e.g. low stock refilled)?
- Which KPIs for accountant / inventory / purchase managers (today they get BusinessView)?

## 11. Prototype reference
- Files: `src/portals/pharmacy/Dashboard.jsx` (`useKpis`, `TodayTasks`, `BusinessView`, `OutletCompare`, `OwnerSummary`, `CashierView`, `PharmacistView`, `StoreView`, `RegisterCard`, `HealthGrid`), `menu.js` (`search`, `notifications`, `pharmacyShell`, `pharmacyBottomNav`).
- Actions: `sessionSetOutlet`, `sessionSendSummary`, `sessionMarkRead` (session.js); `sendToPos` (store.jsx).
- State: `ses_outletToday` (demo), `ses_summaryLog`, `ses_notifRead`, `stk_outlets`, `stk_outletStock`.
- data-tour: `today-tasks`.

- **Per-outlet live KPIs (2026-11-14):** every outlet's cards and the owner's compare / "সব আউটলেট" totals come from that outlet's own live bills, expenses and batches (`useKpis` + `lib/outlets` `batchesOf`); the old demo `ses_outletToday` numbers are no longer used. See cross/tenancy-multi-outlet §12.

- **২০২৬-১১-১৫:** "আজকের কাজ"-এ নতুন দুটো কাজ, দুটোই কাজ হয়ে গেলে নিজে থেকে টিক পড়ে:
  - **মাসিক প্যাকেট:** আজ বা দেরিতে যেগুলো বাকি। ফার্মাসিস্ট আর মালিক দেখেন।
  - **শিফট বুঝে নিন:** বুঝিয়ে দেওয়া হয়েছে কিন্তু কেউ গুনে নেয়নি। ক্যাশিয়ার আর বিক্রয়কর্মী দেখেন।

- **Expiry loss line (2026-11-15):** the owner's "নজরে রাখুন" card (LeakCard) shows this month's expiry / damage loss or not-yet-returned bad stock first, from `expiryLoss.js`; opens Expiry Claims. See pharmacy/expiry-claims.md.


## আপডেট ২০২৬-১১-১৬ — হোম ছোট করা (মালিক: "কোন অংশ দরকার আছে?")
নিয়ম: **প্রতিটা কাজের একটাই দরজা।** হোম = এখনই কী করব (বোতাম) + দিন কেমন যাচ্ছে (সংখ্যা) + সবচেয়ে জরুরি কাজ। পুরো দিনের বিস্তারিত "আজ" পাতায়, সব পাতা সাইডবারে। কিছুই মোছা হয়নি — শুধু ঠিক জায়গায় সরানো।
- **শিরোনাম:** "মালিক · PRO · ট্রায়াল" লেবেল সরানো (রোল প্রোফাইলে, প্ল্যান সেটিংসে)। ট্রায়াল শেষ হতে **৩ দিন বা কম** থাকলে শুধু একটা ছোট হলুদ লাইন "ট্রায়াল আর N দিন — প্ল্যান বাছুন" → সেটিংস → প্ল্যান ও অ্যাড-অন (`?sec=subscription`)।
- **ওপরের বোতাম সারি থাকছে:** বিক্রি · বাকি আদায় · খরচ · আয় · নেই — লিখে রাখি (⚡ দ্রুত কাজ, [quick-actions.md](quick-actions.md))।
- **দ্বিতীয় বোতাম সারি সরানো** (মালিক / ম্যানেজার): কেনার তালিকা, মাল কেনা, ওষুধ খুঁজুন, চাওয়া ওষুধ — প্রত্যেকটার আগে থেকেই দরজা আছে (সাইডবার, ওপরের বার "+ মাল কেনা", ওপরের খোঁজা, ⚡ "নেই", আর কাজ থাকলে "আজকের কাজ")।
- **"আজকের অর্ডার" কার্ড সরানো** (মালিক আর স্টোরের হোম): একই হিসাব (`auto/reorder.js todayOrder`) এখন "আজকের কাজ"-এর এক লাইনে — "কম স্টকের ওষুধ অর্ডার দিন · ৩টা ওষুধ · ৩ জন সাপ্লায়ারকে — কেনার তালিকায় পাঠান" → কেনার তালিকা। কারণ: কার্ডটা এক চাপে সরাসরি অর্ডার (PO) বানাত, কেনার তালিকা → অর্ডার কার্ড → সাপ্লায়ারের উত্তর ([../cross/order-deal.md](../cross/order-deal.md)) পাশ কাটিয়ে — দুই রকম অর্ডারের পথ থাকলে দাম আর অর্ডার মেলানো গোলমাল হয়। `TodayOrderCard` (auto/AutoCards.jsx) এখন কোথাও দেখানো হয় না।
- **"আজ রোগী সেবা"** শুধু সেদিন কিছু থাকলে (আজকের রোগী, পাঠানো, ফলো-আপ, Rx, বুকিং, অপেক্ষায় — যেকোনো একটা > ০)। রোগী সেবা না করা ছোট দোকান কখনো খালি কার্ড দেখে না।
- **"ওষুধের বাইরে আয়" (এই মাস)** হোম থেকে **লাভ-লোকসান → সারাংশ**-এ — মাসের হিসাব, রোজের নয়। কার্ড এখন আলাদা ফাইল `src/portals/pharmacy/ExtraIncomeCard.jsx`। রোজের "আয়" লেখার বোতাম ওপরের সারিতে।
- **যাচাই:** হোমে আর নেই — লেবেল, দ্বিতীয় সারি, আজকের অর্ডার, ওষুধের বাইরে আয়; "আজকের কাজ"-এ কম স্টকের লাইনে সাপ্লায়ারের সংখ্যা; লাভ-লোকসানে "ওষুধের বাইরে আয় · এই মাস ৳৩,২২০"; ফোনে পাতা পাশে বেরোয় না; build পাস।
- **বাকি (একই নিয়মে, পরে):** ক্যাশিয়ার / ফার্মাসিস্ট / স্টোরের হোমের পুরোনো বোতাম সারিতে যা দুবার আছে (যেমন "চাওয়া ওষুধ" বনাম ⚡ "নেই"), সেটা মাঠে দেখে।

### ক্যাশিয়ার আর স্টোরের হোম — একই নিয়মে (২০২৬-১১-১৬)
প্রতিটা হোমে **একটাই বোতামের সারি** (`QuickRow`, রোল নিজের বোতাম দেয়); ওপরের সাধারণ সারি ক্যাশিয়ার আর স্টোরে দেখায় না।
- **ক্যাশিয়ার** (`CashierView`):
  1. বড় "নতুন বিক্রি শুরু করুন" — সবার ওপরে।
  2. হোল্ডে বিল থাকলে শুধু তখন এক লাইন "হোল্ডে N টা বিল — খুলুন" (আগে আলাদা বোতাম)।
  3. এক সারি: বাকি আদায় · খরচ · নেই — লিখে রাখি (⚡ শীট) · ফেরত (অনুমতি না থাকলে "বিল")।
  4. আমার আজকের বিক্রি · আমার ক্যাশ · কাস্টমারের মোট বাকি → আজকের কাজ → ক্যাশ ড্রয়ার + আমার শেষ বিক্রি।
  - সরানো: পুরোনো দ্বিতীয় সারি (হোল্ড, কাস্টমার, চাওয়া ওষুধ, ফেরত) আর "বাকি আদায় করুন" তালিকা — ⚡ বাকি আদায় একই মানুষ দেখায়, পুরো টাকা এক চাপে। কাস্টমার পাতা নিচের মেনুতে আছে।
- **স্টোর** (`StoreView`):
  1. কম স্টক · শেষ · মাল রাস্তায় · সাপ্লায়ারকে দিতে হবে (বা চাওয়া ওষুধ)।
  2. এক সারি: মাল বুঝে নিন · মাল কেনা · কেনার তালিকা · স্টক গণনা — বিক্রি / বাকি / খরচ এই রোলের কাজ নয়, তাই নেই।
  3. আজকের কাজ → মৌসুমের পরামর্শ → স্টকের অবস্থা।
  - সরানো: "আবার অর্ডার দরকার" আর "সাপ্লায়ারের মাল রাস্তায়" তালিকা — ওপরের সংখ্যা আর "আজকের কাজ" (কম স্টকের ওষুধ অর্ডার দিন → কেনার তালিকা; আসা মাল বুঝে নিন) একই কথা বলে।
- **সেলস স্টাফ** মালিকের মতো হোম পায় (৫ বোতামের সারিসহ) — আগের মতোই।
- **যাচাই:** ক্যাশিয়ার Rahim — এক সারি "বাকি আদায় · খরচ · নেই — লিখে রাখি · বিল", হোল্ডের লাইন আছে, বাকির তালিকা নেই; স্টোর Jewel — এক সারি, দুই পুরোনো তালিকা নেই, "স্টকের অবস্থা" আছে; ফোনে (৩৭৫px) সারি ১৬–৩৫৯px, পাশে বেরোয় না; build পাস।

### ফার্মাসিস্টের হোম — একই নিয়মে (২০২৬-১১-১৬)
- **এক সারি** (PharmacistView, নিজের QuickRow; ওপরের সাধারণ সারি এই রোলে দেখায় না): বিক্রি · প্রেসক্রিপশন (Starter প্ল্যানে: AI স্ক্যান থাকলে প্রেসক্রিপশন স্ক্যান, নইলে কাস্টমার) · কেয়ার ডেস্ক (AI কেয়ার না থাকলে রেজিস্টার) · নেই — লিখে রাখি।
- তারপর **আজকের কাজ** (প্রেসক্রিপশন, অনলাইন অর্ডার, মেয়াদ, প্যাকেট, চাওয়া ওষুধ) → **আজ রোগী সেবা** (কিছু থাকলে) → **আগে বিক্রি করুন** (মেয়াদ ≤৬০ দিন — ব্যাচ আর তাক, কাউন্টারের আসল কাজ) → **নিয়ন্ত্রিত ওষুধ** (শুধু দোকানে থাকলে)।
- সরানো: তিনটা গোনার বাক্স (প্রেসক্রিপশন অপেক্ষায়, অনলাইন অর্ডার, খোলা কেয়ার কেস — আজকের কাজ আর আজ রোগী সেবায় আছে), দ্বিতীয় বোতামের সারি (বিক্রি দুবার ছিল), আর "স্টকের অবস্থা" কার্ড (স্টোরের কাজ; অপেক্ষার চাওয়া ওষুধ আজকের কাজে)।
- যাচাই: Farhana হিসেবে — এক সারি, কার্ড ঠিক, পুরোনোগুলো নেই; ফোনে সারি ১৬–৩৫৯px; মালিকের হোম (চাওয়া ওষুধের তালিকা) ভাঙেনি; build পাস।
