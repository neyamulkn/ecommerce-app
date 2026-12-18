# Known issues — prototype vs decisions (fix in the real build)

**✅ = fixed in the prototype (2026-11-13 field-test polish)** — the real build must still implement the rule server-side.

The prototype is a demo; these gaps were found while writing the module docs. Each item is also in the relevant module doc (§4 rules / §10 open questions). The real build must implement the **decision**, not copy the prototype behaviour.

## A. Safety & privacy (must be right from day one)

> **মালিকের সিদ্ধান্ত (২০২৬-১১-১৪):** প্রেসক্রিপশনে বাড়তি নিরাপত্তা লাগবে না। Rx code / QR / phone দিয়ে খোলা যেমন আছে তেমন থাকবে। আলাদা consent screen, access log বা মেয়াদওয়ালা access বানানো হবে না। তাই নিচের 2, 3, 4 আর 5 নম্বরের Rx consent / log / expiry অংশ **বাতিল**। বাকি অংশ (যেমন 5-এ "ডাক্তার সব রোগী দেখেন" — শুধু নিজের রোগী দেখাবে) এখনো প্রযোজ্য।
1. ✅ Patient AI quota (Free plan) blocks the whole AI flow incl. red-flag questions → emergency/red-flag triage must never be quota-limited. Month check also ignores the year. — patient/ai-care *(fixed: quota screen now shows the emergency-sign list + ৯৯৯ and "লক্ষণ লিখে যাচাই" always runs; month check uses year+month)*
2. Doctor "ফার্মেসিতে পাঠান" grants pharmacy Rx access without capturing patient consent; `doc_orderForPatient` creates no grant. — doctor/rx-builder, cross/care-case
3. Rx Inbox shows connected doctors' Rx without an access grant; no access log; grants never expire. — pharmacy/rx-inbox-scan
4. Patient `aiSummary` consent ignored; open AI cases auto-attach to bookings. — patient/doctors-booking
5. Doctor "সব রোগী" lists every patient; timeline shows other doctors' Rx regardless of consent. — doctor/patients-records
6. Stock Network loads every pharmacy's raw stock on the client and counts shops that share nothing → server must return only what each sharing level allows. — pharmacy/stock-network
7. Blood donor names/areas visible to everyone → show only to the requester after match/consent. — community/blood-emergency
8. 18+ family members' OTP consent not collected. — patient/family
9. ✅ Community dose-advice screening skips any `doc:` author incl. rural providers; "doctor answer" checks account type not verification. — community/moderation-rules *(fixed: only BMDC-verified, non-provider doctors skip the dose flag)*
10. Permission checks only in the browser (adjustments, transfer approval, POS owner bypass mismatch) → all checks server-side via policies. — cross/roles-permissions
11. Login exists only for pharmacy; other portals use demo switchers. — cross/auth-otp

## B. Money & accounting
12. ✅ Day-close expected cash subtracts expenses paid from bank/bKash and ignores due collected at the counter; no mismatch reason field. — pharmacy/day-close-register *(fixed: only cash expenses of this shift, cash due collections logged in `dueCollections` and added, one-tap mismatch reason in the owner SMS)*
13. ◐ COGS uses current WAC instead of cost snapshot at sale; Reports invents past profit (×15.8%); P&L and Reports compute profit separately → one profit service. — pharmacy/profit-loss, analytics *(prototype: Reports now uses the P&L engine `computePnl`, no invented numbers; cost snapshot at sale remains a backend rule)*
14. ✅ *(prototype 2026-11-14: `lib/saleParts.js` — doctor fees out of dashboard sales/collected, POS today, day close total and P&L; day close + owner SMS show them as the doctor's money; receipt in three parts. Later the same day: doctor fees are no longer taken through the POS at all — the booking screen writes the ডাক্তার ফি খাতা `pc_doctorFees` (`money.js doctorDesk`), day close adds it as its own drawer line. Chamber pack (same day): chamber fees at the desk go to the same book; day-end settlement (deal: per patient / rent / %) hands the doctor's part out of the drawer, the shop's share counts as income. Real build: doctor-payable liability ledger)* Doctor visit fee collected at the counter counted as pharmacy cash; visit/care fees missing from P&L → separate liability ledger "ডাক্তারের টাকা". — pharmacy/finance, care-desk
15. ✅ Two expense writers, two customer-payment paths (one without method/account), counter sales not posted to account balances, Rocket unmapped. — pharmacy/finance *(fixed 2026-11-14: one expense writer — Day close uses `fin_addExpense` (category from the words, account cash) like Finance; one customer-money path — `receiveCustomerPayment(id, amount, method, note)` used by the counter, Customers page (now with ক্যাশ/বিকাশ/নগদ/রকেট/ব্যাংক) and Finance → টাকা পেলাম; it writes dueCollections (day close) AND stk_payments + the account (Finance); counter sales stay computed per method in F_engine; Rocket now has its own account, Card→bank, Cheque→bank, COD→cash)*
16. ◐ Supplier `due` stored and clamped at 0 → overpayments vanish; derive from ledger. — pharmacy/suppliers *(prototype: no longer clamped — overpayment = "অগ্রিম দেওয়া", customer overpayment = customer advance; cheques with clear/bounce; pharmacy ↔ connected-supplier books now move together — purchase/GRN = supplier invoice, payment = collection, return/claim = credit note; supplier-written collections wait for the pharmacy's "ঠিক আছে" (`supplierSync.js`). Ledger-derived due remains a backend rule)*
17. ✅ Patient chamber bookings prepaid in app but recorded as chamber cash; never settled. — doctor/earnings-plans *(fixed 2026-11-14: when the visit ends — doctor's শেষ or the shop desk's “পরের জনকে ডাকুন” — an app-paid chamber visit (`chamberDay.appPaid`) becomes a `channel: 'platform'` consult row with `chamberId` → আসছে → তোলা যাবে; আয় → জায়গা অনুযায়ী shows “প্ল্যাটফর্ম দেবে (অ্যাপে আগে দেওয়া)”; pharmacy-chamber counter fees are `channel: 'shop'`, own-chamber cash `channel: 'cash'`)*
18. ✅ Doctor "আমি যোগ দিতে পারিনি" always refunds as credit → patient must choose credit or original method. — patient/doctors-booking *(fixed 2026-11-14: the doctor's "আমি যোগ দিতে পারিনি" now refunds the same way it was paid; the patient can press "অপেক্ষা না করে এখনই ক্রেডিট নিন" on a refund on its way (`pat_refundToCredit`))*
19. ✅ Patient no-show charge hard-coded 50% → doctor policy. Audio consult uses video fee. Lab cancel creates no refund. Credits never truly expire. — doctor/earnings-plans, patient/* *(fixed 2026-11-14: no-show % is the doctor's own rule (`changePolicy.noShowPct`, Admin cap `change.maxNoShowPct`; Doctor → সময় ও ফি) — the rest goes back to the patient, earnings use it; audio has its own fee `fees.audio` (empty = video fee); lab cancel before sample → `pat_refunds` row "ফেরত আসছে" shown on the booking; credits already stop at `expiresAt` via `creditLive`)*
20. ✅ COD online orders invoiced as fully paid at hand-over; `freeAbove`/`minOrder` not applied. — pharmacy/online-orders *(fixed 2026-11-14: COD hand-over → sale `paid 0, cod.pending` (not the customer's বাকি); "ডেলিভারি হয়েছে · ৳X পেয়েছি" → `sales_codCollected` → cash; patient checkout uses the shop's charge, free above ৳X and minimum order)*
21. ✅ Loyalty points earned on unpaid due sales; group discounts not applied at POS; voided sales counted in dashboard KPIs; no refund path for voiding an earlier day's paid sale. — pharmacy/* *(fixed 2026-11-14: points only on money paid (bill's paid part + due later paid at the counter); group discount (`wf_groups`) auto-applies at POS (higher of own/group); voided bills out of cashier view, Reports, Care report, Sales "আজ" count. voiding an earlier day's paid bill now asks how the money goes back: cash from today's drawer (Cash out row → day close), customer advance, or settled outside (`sales_voidSale(id, reason, { refund })`))*
22. ✅ Discount caps differ (ROLES 10/20% vs Settings 5/10%); manager PIN hard-coded. — pharmacy/staff-roles-permissions *(fixed: dead ROLES table removed, Settings → POS is the only source; demo PIN stays, real build verifies the approver's PIN server-side)*
23. Partner commission: ৳240 fixed vs admin rule 30% of first month. Add-on prices/lists differ between pharmacy and admin. Plan limits differ (PLANS vs adm_plans). — cross/plans-addons-fees

## C. Stock & dispensing
24. Stock increases via many paths besides purchase/GRN (adjust+, count, opening, returns, quarantine release, transfer/P2P receive), some inventing batch/expiry and skipping WAC → one `StockLedger` service; every increase records source, real batch/expiry, cost. — pharmacy/stock
25. ✅ FEFO applied two ways (some paths include expired batches); P2P/doctor orders can come up short silently. — pharmacy/stock *(fixed 2026-11-14: one sale rule — `deductFefo` takes the cashier's picked batch first, then FEFO (or oldest-received when Settings → FEFO is off), never expired/recalled, reports `moves.short`; POS batch pickers hide recalled; P2P/doctor-order checks count sellable stock only)*
26. ✅ Stock count compares to live stock (sales during count become variance) → snapshot at count start. — pharmacy/stock-count *(fixed 2026-11-14: snapshot at count start = sellable shelf stock; post uses counted − snapshot)*
27. ✅ *(prototype 2026-11-14: batch required when `batchMandatory`, expiry required as MM/YY — no default; searchable medicine, last-rate prefill, Enter-to-next-line)* Purchase: expired goods saveable, invoice date not stored. *(AI invoice scan: built in the prototype with a demo reader, 2026-11-14.)* GRN drops damaged/wrong-item counts; accepted can exceed sent; missing expiry defaults to +500 days. — pharmacy/purchase, purchase-orders-grn *(fixed 2026-11-14: expired goods can never be bought (form, invoice scan and `savePurchase` guard); supplier bill date stored (`purchases[].invoiceDate`, scan fills it); GRN keeps received/damaged/wrong per line on the PO, accepted ≤ sent, expired lines can't be accepted, a line with no expiry needs MM/YY typed — no +500-day default, no invented batch)*
28. ✅ *(fixed in prototype 2026-11-14: per-item dispensed base qty, substitutes logged, Rx stays open until all given — `lib/rxDispense.js`)* Partial Rx dispensing broken: sale marks whole Rx dispensed; per-item flag never set. — pharmacy/pos, rx-inbox-scan
29. ✅ Reservations ("২৪ ঘণ্টা তুলে রাখুন", accepted online orders) don't reduce sellable stock. — pharmacy/requests-lost-demand, online-orders *(fixed 2026-11-14: `reservedIn()` (store.jsx) = "তুলে রাখা" requests + accepted/packing online orders; POS warns "সাবধান: … তুলে রাখা" (not a block — the buyer may be that person); online-order stock check and auto-accept use free stock after other reservations)*
30. ✅ Price update ignores "new batches only"; batches have no MRP; no audit/history from catalog edits. — pharmacy/price-update *(fixed 2026-11-14: batches carry their printed `mrp`; "শুধু নতুন ব্যাচে" stamps old batches with the old MRP, "সব স্টকে" re-prices them; POS prices each line from the batch that goes out (picked or FEFO-first); every MRP change (price update, medicine page, supplier feed) writes price history + an audit row)*
31. ✅ Expired batches never auto-quarantined; two overlapping expiry-claim flows. — pharmacy/expiry-claims *(fixed 2026-11-14: AutoRunner moves every expired batch to quarantine (reason Expired, `stk_autoQuarantineExpired`) — never sold or counted; claims are ONE flow — ১ ফেরত দেওয়ার মাল (near-expiry + quarantine) → "ফেরত দিন" → ফেরত চালান (= the claim, print, MR signs) → ৩ ফয়সালা (credit lowers supplier due / rejected = loss); the old one-batch `stk_createClaim` is no longer used, old rows still show and can be decided)*
32. ✅ Registers: type-name mismatches ('Sale Return' vs 'Sales Return', 'Opening Stock'), voided rows counted, demo rows when empty; Rx-only online orders write no dispensing row. — pharmacy/registers *(fixed 2026-11-14: new writes use 'Sales Return' / 'Opening' (old spellings still read + labelled); voided bills leave the book, the counts, CSV and staff/leak stats, and the controlled ledger nets their Sale/Void movements out; no demo rows — an empty book says so; online-order hand-over writes dispensing rows (Rx code/doctor, or "প্রেসক্রিপশন দেওয়া হয়নি"))*
33. ✅ Settings stored but not enforced (hold limit, FEFO toggle, block expired sale, VAT). Offline rules differ between Settings and POS. — pharmacy/settings, cross/offline-pos *(fixed 2026-11-14: hold limit enforced (+ Settings control 3/5/10); FEFO toggle drives the sale; "block expired sale" is no longer a switch — always blocked (law) + auto-quarantine; VAT: exclusive adds on top, inclusive is split out, shown in POS total and receipt, never counted as profit; offline text now matches POS (due for known customers up to ৳500))*
34. ✅ (2026-11-14) Each outlet has its own batches, drawer and records; owner all-outlet view; transfers move real batches. — cross/tenancy-multi-outlet §12

## D. Data model & IDs (normalise in the real DB)
35. Pharmacy–doctor relation stored 5 ways (pc_doctorLinks, doc_connections, doc_partners/accountRows, pc/stk_doctorCredit, pc_consultBills) → one `pharmacy_doctor_links` + one booking-account ledger. — pharmacy/doctor-network, doctor/partners-credit
36. Barcode links in two stores + `medicine.barcode`; audit in `stk_audit` and `adm_audit`. — backend/db-map
37. Same pharmacy has ids `shifa` / `ph1` / `o1`; customers (numeric) not linked to patients (pt*) even with same phone; doctor BMDC differs between files. — backend/db-map
38. ID prefix collisions (CC, AR, RP, FU) → use UUID/ULID + typed public codes. — backend/db-map
39. Care Case status `referral` vs `referred`; recommendations stored as `status='recommendation'`. — cross/care-case
40. Fake-medicine reports in two stores; moderation thresholds differ (2 vs 3 posts; auto-hide counts AI reports in one place only); "verified visit" counts future appointments. — community/* *(◐ fixed: verified visit = finished or past appointment / issued Rx (`visitHappened`); the two fake-medicine stores remain)*
41. Admin AI rules (red flags, protocol versions) not read by the engine → define an executable rule format. Rx-scan confidence bands 90/60 vs 95/75. Demo OTPs 4 vs 6 digits. — cross/ai-care-engine
42. OTC suggestions keyed by seed medicine ids → key by generic/ATC so any pharmacy catalog maps. — pharmacy/care-desk

## E. Copy / small
43. ✅ *(fixed: snooze 30 min everywhere, অ্যালার্জি spelling, Cash = ক্যাশ / Nagad = নগদ on every page, salary link → /attendance; 2026-11-14: menu global search uses `lib/search` — Bangla/English/sound-alike, "hisab" finds হিসাব; 2026-11-26: hero placeholder → "যেমন নাপা বা প্যারাসিটামল")* Snooze 15 vs 30 min; Family spells "এলার্জি" (glossary: অ্যালার্জি); Reports labels Cash as নগদ (clashes with Nagad); P&L salary link goes to /staff not /attendance; menu global search uses plain `includes` instead of lib/search; landing hero placeholder still "Napa, Seclo".

## সেশন-নোট অডিট ব্যাচ (২০২৬-১১-১৪)

- ✅ বিক্রির পর "কীভাবে খাবেন" স্লিপ (প্রিন্ট/SMS)।
- ✅ রিকল ব্যাচের ক্রেতাদের SMS।
- ✅ মেয়াদ-কাছে ব্যাচ বিক্রি হবে কি না অনুমান।
- ✅ কম মাল এলে বাকি অংশ নিজে থেকে "বাকি মাল" অর্ডার; চাহিদা শুধু যতটুকু এসেছে ততটুকু 'received'।
- ✅ POS সতর্কতা (একই জেনেরিক / ইন্টারঅ্যাকশন / অ্যালার্জি)।
- ✅ WhatsApp/SMS অর্ডার পেস্ট → কার্ট।
- ✅ শিশুর সিরাপ ওজন দিয়ে (Care Desk + RxBuilder)।
- ✅ অনলাইন অর্ডার "ব্যস্ত" সুইচ।
- ✅ ডাক্তার রোগীর ডোজ-মিস ও বাসার মাপ দেখেন।
- ◐ Followups রিপোর্টে adherence এখনো নেই; রোগীর অ্যাপে "ব্যস্ত" অবস্থা ব্রাউজারে টেস্ট হয়নি (কোড-পাথ যাচাই)।

- ✅ শিফট বদল (২০২৬-১১-১৪): গুনে বুঝিয়ে দেওয়া → পরের জন আবার গুনে বুঝে নেন → অমিল হলে কোন শিফটে হয়েছে তা আলাদা করে ধরা পড়ে, আর মালিককে SMS যায়। POS-এ ড্রয়ার কার কাছে আছে দেখায়, আর অপেক্ষায় থাকলে নোটিফিকেশন যায়। POS-এর ড্রয়ারের অঙ্ক এখন Dashboard-এর সাথে মেলে। দেখুন docs/pharmacy/shift-handover.md। ◐ এক outlet-এ দুটো ড্রয়ার এখনো নেই।
- ✅ মাসিক ওষুধের প্যাকেট (২০২৬-১১-১৪): SMS নিজে থেকে যায় → রোগী উত্তর দেন → রেডি → POS-এ বিল → মাস শেষ হিসেবে চিহ্নিত। ৭ দিনে কম পড়া ওষুধ চাহিদায় যায়। দেখুন docs/pharmacy/monthly-packets.md। ◐ রেডি করা ব্যাগের মাল এখনো রিজার্ভ হয় না; SMS-এর 1/2 উত্তর গেটওয়ে থেকে আসার অংশ শুধু আসল বিল্ডে।

- ✅ **২০২৬-১১-১৫: AI থেকে ডাক্তার বুকিং পুরো পথ**
  - চ্যাটে "বুক করে দাও" বোঝে।
  - বিভাগ উপসর্গ দেখে ঠিক হয়।
  - ৩ জন নমুনা বিশেষজ্ঞ ডাক্তার যোগ হয়েছে।
  - ডাক্তার খোঁজার পাতা `?specialty=` পড়ে।
  - হোমের ফলো-আপ কার্ডের লিংক ঠিক হয়েছে (`doctor=`)।
  - ডাক্তারের AI প্যানেল থেকে রেফার করা যায়।
- ✅ **২০২৬-১১-১৫: ওষুধ জানুন আর কোর্সের বাজার**
  - ওষুধ জানুন (AI) সব পোর্টালে।
  - কেন্দ্রের কোর্সের বাজার: ফার্মেসি, ডাক্তার, রোগী, সাপ্লায়ার আর কমিউনিটিতে।
  - শিক্ষকের আবেদন।
  - মালিক স্টাফকে কোর্স দিতে পারেন।
- ◐ **এখনো বাকি:**
  - নতুন বাজারের কোর্সে কুইজ বা ভিডিও নেই।
  - ওষুধের তথ্য আছে মাত্র ১৩টা জেনেরিকের।
  - ভয়েস দিয়ে "বুক করে দাও" ধরা এখনো ডেমো।
