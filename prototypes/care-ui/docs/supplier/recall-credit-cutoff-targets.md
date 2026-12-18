# রিকল · টাকা দেওয়ার অভ্যাস · গুদামের মেয়াদ দাবি · অর্ডারের শেষ সময় · MR টার্গেট
**Portal:** Supplier (+ pharmacy side of recall / ETA) · **MVP phase:** 2 · Prototype data: `src/mock/slices/supplierOps.js`

## 1. ব্যাচ রিকল
- **Supplier:** গুদামের স্টক → "ব্যাচ রিকল" (pick any batch held or ever sent) or "রিকল" on a batch row → reason chips (কোম্পানির নির্দেশ · DGDA নির্দেশ · মান খারাপ · ভুল লেবেল) → the drawer shows the godown qty and **which shops got it, how much** (from dispatch / memo records) → "N টা দোকানে খবর দিন". The godown batch is blocked (never picked again); shops not on the app get an SMS; "চলমান রিকল" card tracks each shop: app shop "দোকান অ্যাপে ফেরত দেবে", others "ফেরত পেয়েছি" (MR ticks).
- **Pharmacy (on the app):** the batch stops selling at once (`batches[].hold` → POS / stock skip it); a red card on top of the Dashboard "রিকল: Seclo 20 — ব্যাচ SC2502 · আপনার কাছে ৪ বক্স — বিক্রি বন্ধ" → **সাপ্লায়ারকে ফেরত দিন** = normal purchase return (credit note on both books) → supplier sees "ফেরত এসেছে". Also a card in the "কথা" chat.
- Backend: `batch_recalls`, `batch_recall_targets`; recall reach from `dispatch_picks` (batch-level); pharmacy-side block in the stock ledger; DGDA report export.

## 2. টাকা দেওয়ার অভ্যাস (credit decisions)
`payHabit` (supplier `util.js`): last 90 days, FIFO money → invoices: average days to pay, late count (beyond the shop's credit days), bounced cheques → 🟢 ভালো · 🟡 নজর রাখুন (avg > terms or ≥2 late) · 🔴 নগদে দিন (bounce or avg > 2× terms). Shown in "অর্ডার নিন", the dispatch credit box (Orders) and "আজ কোথায় টাকা তুলবেন". Read-only from the books — nothing to type.

## 3. গুদামের মেয়াদ / ভাঙা → কোম্পানির দাবি
"স্টক ঠিক করুন" with মেয়াদ শেষ / ভাঙা-নষ্ট (stock going down) also writes a credit-note row `own: true` ("নিজের গুদাম", company of the medicine, qty × cost) → it appears in **কোম্পানির হিসাব → দাবি পাঠানো বাকি** next to pharmacy returns; one claim per company as before. Not shown in the pharmacy-facing ledger. Batches expiring within 90 days show "মেয়াদ কাছে — দোকানে অফার দিয়ে আগে বিক্রি করুন" (→ hot deals).

## 4. অর্ডারের শেষ সময় ও ডেলিভারি
Supplier Settings → "অর্ডারের শেষ সময় ও ডেলিভারি": cut-off time (default ২টা), today's delivery by (বিকেল ৫টার), closed days (শুক্র). `etaText` → "আজ বিকেল ৫টার মধ্যে" / "কাল সকাল ১১টার মধ্যে" / "শনিবার …". Shown to the pharmacy in the chat header ("এখন অর্ডার দিলে: …"), the "আজই দরকার" supplier list (supplier 1) and the MR-order confirm card — so nobody needs to call "কখন আসবে?".

## 5. MR টার্গেট ও ইনসেনটিভ (লাইভ)
Team page "এই মাসের টার্গেট (লাইভ)" + Dashboard "MR টার্গেট — এই মাস": per MR, sales (orders they took — app shops and memos, not cancelled) and collection (cash / bKash they collected; unconfirmed / disputed not counted) vs the month target, with a marker for where they should be today (day of month); amber when > 5 points behind. Incentive rule (owner, one popover): sales % + collection % once both reach N % of target (default 1% + 0.5% from 80%) → "ইনসেনটিভ এখন পর্যন্ত ৳…" or "শুরু হতে আর বিক্রি ৳… ও আদায় ৳… লাগবে". Target edit per MR (✏️). Demo seeds the part of the month before the demo data as `carry`.

## Prototype reference
`supplierOps.js` (`recallReach`, `openRecallsForPharmacy`, `etaText`, `cutoffLabel`, `mrProgress`; actions `sup_recall`, `sup_recallReturned`, `sup_setCutoff`, `sup_setTarget`, `sup_setIncentive`; seeds `sup_recalls`, `sup_cutoff`, `sup_targets`, `sup_incentive`), `supplierTrade.js` (`recalled` batches skipped; `sup_adjustStock` → own credit note), `store.jsx` (`hold` batches never sell), `portals/supplier/Recall.jsx`, `PayHabit.jsx`, `Targets.jsx`, `Stock.jsx`, `Settings.jsx` (`CutoffCard`), `Dashboard.jsx` (`TeamPace`), `util.js` (`payHabit`), pharmacy `RecallAlert.jsx`, `PurchaseOrders.jsx`, `flows/OutOfStock.jsx`, `ui/TradeChat.jsx`.
