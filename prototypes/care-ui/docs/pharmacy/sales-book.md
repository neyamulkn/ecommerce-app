# Sales book / বিক্রির হিসাব
**Portal:** Pharmacy · **Menu:** রিপোর্ট → বিক্রির হিসাব (first item) · **Route:** `/pharmacy/sales-book?by=&pin=&p=` · **Who:** `pharmacy-reports-view` (profit column / লাভ card only with `view_cost`) · **MVP phase:** 1

Decided 2026-11-23 after the owner's ChatGPT discussion ("সেল অ্যানালিটিক্স মেনু") + reference images. ChatGPT proposed 10 report
categories with ~60 sub-menus; we kept **one page** (one door per job, short pages) and took only what a counter owner really asks.

## 1. What it answers
- "নাপা আজ কত পিস, কত টাকার বিক্রি হলো?"
- "Square-এর ওষুধ এই মাসে কত টাকার বেচলাম?" (company tells us its target / asks our sales)
- "রহমান ফার্মা থেকে আনা মাল কত বিক্রি হলো?"
- "কোন কর্মী কত বেচলেন?", "কোন কাস্টমার কত কিনলেন?"
- any day range: আজ · গতকাল · ৭ দিন · এই মাস · গত মাস · ৬ মাস · এই বছর · তারিখ বাছুন

## 2. Screen (top → bottom)
| Part | What |
|---|---|
| Header | **পাঠান** (share), Excel (CSV) |
| (removed 2026-11-24) | saved looks (`sb_views`) and the dates row are gone — the dates sit at the start of the small line under the cards |
| ১ কবেকার হিসাব? | period chips + two date boxes for "তারিখ বাছুন"; the date range is shown in words |
| ২ কী দিয়ে দেখবেন? | 6 big buttons: ওষুধ · কোম্পানি · সাপ্লায়ার · জেনেরিক · কর্মী · কাস্টমার |
| ৩ নির্দিষ্ট কিছু? | one search box for medicine / company / supplier / generic → amber chip "শুধু কোম্পানি: Square ✕" |
| 4 cards | বিক্রি (নিট) with ↑↓ vs the same period before · কত পিস (one medicine) / কত রকম ওষুধ / কতটা বিল · ছাড় + ফেরত · ওষুধের লাভ (`view_cost`) |
| Target card | when the pinned company has a monthly target: progress bar, "আর ৳… · N দিন বাকি · দিনে ৳… লাগবে" (all branches together) |
| নিজে থেকে চোখে পড়েছে | max 3 plain lines from comparing with the period before: biggest rise, biggest fall, a regular seller that sold nothing this time; tap = open it |
| List | rank · name · pieces (box/strip/piece) or "N রকম ওষুধ" / "N টা বিল" · share bar · ৳ net · ↑↓ or "নতুন" · লাভ. Tap company / supplier / generic → its medicines; tap a medicine → medicine sheet |
| Medicine sheet (drawer) | pieces, money, profit, stock now + "এই হারে ~N দিন চলবে", 7 bars over the period, which supplier's goods sold, links: ওষুধের পাতা · কেনার তালিকায় · {company}-এর সব |
| Note | নিট মানে কী; "আনুমানিক" why; customers = app bills only; supplier ≠ purchase |

Share popup: plain text, **only pieces and money — never cost or profit** → WhatsApp (wa.me) or copy.

## 3. Rules
- **One calculation**: `portals/pharmacy/salesBookCalc.js` reads `computePnl` (the same sales records as লাভ-লোকসান). Numbers on both pages always match.
- Net = gross − discount − returns. Pieces shown via `fmtQty` (box + strip + piece).
- **Company** = `medicine.company` (exact).
- **Supplier** = the batch the sale took (sale → movement batch → purchase line batch → supplier) — exact. When the batch is unknown
  (old records / shops that skip batch), the medicine's sale is split by how much was bought from each supplier; failing that, by the
  suppliers that carry the company. Those parts are **আনুমানিক**: one amber line above the list when all rows are guesses, a badge per row
  when only some are. Never shown as fact.
- Supplier sales ≠ purchases. Purchases, payments and dues stay on the supplier page (link in the note).
- The demo "rest of catalogue" line is its own row ("তালিকার বাইরের ওষুধ" / "অন্য কোম্পানি"), last, never "সাপ্লায়ার জানা নেই".
- Comparison: same length just before; "আজ" compares with yesterday until this time. No % when the earlier number is 0 or below → "নতুন".
- Page = the outlet the user works in (session). Company targets count all branches (label says so when there is more than one).
- Customer view uses only bills made in the app (history has no customer names).

## 4. Automation (bell, owner / manager with `view_cost`; in-app only — no SMS, per the SMS cost rule)
- **Night summary**: after closing time → "আজকের বিক্রি ৳… (গতকালের চেয়ে ↑…%)" + profit + top medicine; after midnight until 6 am →
  yesterday's. Tap → বিক্রির হিসাব.
- **Company target**: ≥80% → "Square-এর টার্গেট ৮৩% — আর ৳…, দিনে ৳… বেচলেই হবে"; ≤5 days left and below 80% → amber warning;
  100% → green "পূরণ হয়েছে — কোম্পানি / MR-কে বলুন: {reward}".
- Ids carry the day / month so a dismissed item does not come back the same day / month.

## 5. Links in
- Medicine drawer (stock card) → "কত বিক্রি হলো — দিন ধরে দেখুন →" (`?pin=med:ID&p=this_month`)
- Supplier → সারাংশ → "এর আনা মাল কত বিক্রি হলো →" (`?pin=supplier:ID&p=this_month`)
- Medicine sheet → "{company}-এর সব"
- Reports page: link card on top. Old `reports?r=sales` / `?r=staff` redirect here (`?by=staff`).

## 6. Data (prototype)
- `src/mock/slices/salesBook.js`: `sb_targets [{ id, company, amount, reward, at, demo? }]`, `sb_seen`.
  Actions `sb_saveView`, `sb_dropView`, `sb_setTarget` (one per company, upsert), `sb_dropTarget`, `sb_markSeen`.
- Samples ("নমুনা"): views "Square · এই মাস", "নাপা · আজ"; targets Square ৳24,000 (2% off / free goods), Beximco ৳1,20,000.
- Backend: [../backend/changes-2026-11-23.md](../backend/changes-2026-11-23.md).

## 7. Not built (on purpose)
Pivot builder, 60-report menu, donut charts, email digest, Customer Lifetime Value wording, separate "AI advisor" module (the one AI
engine can answer these later by filling the same filters), store map / outlet comparison screen (outlet picker comes with multi-outlet).
"আসা কমেছে" (regular customers coming less) is built in Customers — see [customers-dues-loyalty.md](customers-dues-loyalty.md) §12; the কাস্টমার view links to it.

## 8. কর্মী view — নজরে রাখুন (2026-11-23)
Not a second system: the existing leak watch (`auto/leakWatch.js`, [automation.md](automation.md)) shows above the staff list (owner / `view_cost`),
each person's row gets "নজরে N", tap → প্রমাণ drawer (`auto/LeakProof.jsx`) with the exact bills. Facts, never blame — the drawer ends with
"একজনকে ধরার আগে বিল আর CCTV / খাতা মিলিয়ে দেখুন, তাঁর কথাও শুনুন".
