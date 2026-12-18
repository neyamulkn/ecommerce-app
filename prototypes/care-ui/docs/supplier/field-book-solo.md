# মাঠের খাতা (Field book) + supplier plans — supplier side without waiting for the owner
**Portals:** Supplier app only (`/field` is just a demo link → `/supplier?ws=field`) · Supplier Settings "প্ল্যান" · Pharmacy (goods + cash confirm) · **MVP phase:** 2

## 0. Decision 2026-11-17 (owner): one supplier app, 3 plans, no separate portal, no "type"
- **One app, one set of pages.** মাঠের খাতা is not its own portal: it is the supplier app for a one-person workspace whose goods + cash belong to an employer who is not on the app (`sup_ws = 'field'`). Same URLs and menu doors as the company app — `/supplier` (হোম), `/supplier/pharmacies` (দোকান ও বাকি), `/supplier/today` (আজকের হিসাব); the page body is the simpler workbook (`portals/field/Home|Shops|Today`, picked by `ByWs` in `supplier/routes.jsx`). Doors open by permission key: `FIELD_KEYS` in `lib/permissions.js` (no roles — one person). Everything else (stock, find pharmacies, finance…) is closed with "অনুমতি নেই".
- **3 plans for a company** (`SUPPLIER_PACKAGES`, prices নমুনা — owner sets in Admin → ফি ও প্ল্যান): **স্টার্টার** (one person, short menu — the old "আমি একা চালাই"), **বিজনেস** (team: staff + roles, MR / delivery, godown, full accounts, profit-loss — owner monitors everyone), **প্রো** (several districts / branches, insights, AI, more searches + offers). Supplier Settings → "প্ল্যান" card. Changing plan only changes what is open — data never moves. Starter is disabled while staff exist; adding the first staff on Starter moves to Business (30-day trial).
- **Plan = which extras are open; daily work never stops (owner, 2026-11-17).** One table `sup_planFeatures` (feature → lowest plan; draft, Admin will edit it): বিজনেস opens অফার / কোটেশন, ক্যাটালগ, হট ডিল ও MRP, রিস্টক, ডেলিভারি রুট, দাবি ও ফেরত, কোম্পানির হিসাব, এলাকা, টিম ও টার্গেট, স্টাফ ও অনুমতি; প্রো adds চাহিদার বিশ্লেষণ. Everything else (orders, shops + dues, cash, messages, demand, stock, finance, today, visits) is on every plan.
  - Upgrade (স্টার্টার → প্রো): everything opens at once. Downgrade (প্রো → বিজনেস / স্টার্টার): the extras leave the menu, their home-page tasks (রিস্টক, রুট, দাবি) stop, a direct link shows "… প্ল্যানে আছে — প্ল্যান দেখুন" (→ Settings); data stays and comes back on upgrade.
  - স্টার্টার with staff: only the owner works; staff logins pause (`userFor` gives no keys), their data stays.
  - Code: menu items carry `planFeature`; `withPlan()` in `supplier/routes.jsx` turns a missing one into the shell's existing plan lock (`tier`, `tierName`, `planAcc`, `planTo`); tasks use `supplierHas(st, feature)`.
- **Plans by menu, set in Admin; the other side never loses (2026-11-17, owner):**
  - Admin → ফি ও প্ল্যান → **সাপ্লায়ারের প্ল্যান** (`portals/admin/SupplierPlans.jsx`): price, people, extra-person price and "মাসে নতুন দোকানে অনুরোধ" limit per plan (`sup_plans`), and EVERY supplier menu item (+ in-page extras like "খোলা সুযোগ") with "সব প্ল্যানে / বিজনেস থেকে / প্রো থেকে" (`sup_planFeatures`, key = `menuKey(item)`). Applies at once.
  - **Fixed to every plan, Admin cannot move them** (`SUPPLIER_DAILY`): daily work + everything a pharmacy relies on — orders, order talk, claims / returns, restock of its own shops, demand, messages, catalog, stock, finance, settings. Rule: a pharmacy on Pro never loses a benefit because its supplier is on Starter (and the other way round). Plan extras are only the supplier's own growth / office tools (offers, deals, open restock opportunities of other shops, route, company accounts, areas, team, staff, insights, find pharmacies if Admin moves it).
  - Change plan any time from Settings → প্ল্যান: up → confirm with price + what opens (payment step: real app), down → confirm with exactly what closes; data never removed.
  - স্টার্টার + staff → staff see one clear page "আপনার লগইন আপাতত বন্ধ" (not "no permission").
  - Limit example: starter 20 / business 100 / pro no limit new-pharmacy connect requests a month — over the limit the request is refused with "বড় প্ল্যানে বেশি পাবেন"; existing customers are never limited.
- **No separate card (2026-11-17, owner):** the "মাঠের খাতা" card was removed from the portal home — it made it look like a separate app. Real app: a sign-up question ("আমি মালিক" / "মালিক অ্যাপে নেই, আমি MR / ডেলিভারি"). Demo: open `/#/field` (→ `/supplier?ws=field`); `/supplier?ws=team` goes back to the company.
- **মাঠের খাতা is free and is not a company plan** — it is the MR's own notebook and the door that brings owners in (night SMS).
- **Owner joins → everyone at once** (§2 "Employer joins", updated): the app finds every workbook that named the owner's phone (other districts too: demo Sohel — চট্টগ্রাম, Jamal — সিলেট, `field_books`), owner asks them in one tap, each says yes on their own phone (both sides agree), owner ticks what moves (disputed cash flagged), → company starts on বিজনেস (trial), each person becomes MR / delivery with their own zone, zones are made from their areas, the old workbooks become read-only. Pharmacies that kept the employer as a local supplier see "… এখন অ্যাপে" — same row, same due (`suppliers[].status = 'connected'`, `joinedAt`).

## Why
Many distributor owners will not take software yet, but their MR visits 30–50 pharmacies a day and fights the same paper problems (order book, memos, who owes what, cash to hand in). Many small suppliers are one person. One supplier product scales: **একা → টিম → বড় ডিস্ট্রিবিউটর**, and a field person can start alone even when the employer is not on the app.

## 1. "আমি একা চালাই" (one-person supplier)
Supplier Settings → "কীভাবে চালান": **আমি একা চালাই** (short menu: হোম, চাহিদা, মেসেজ, অর্ডার, ফার্মেসি, গুদামের স্টক, হিসাব, স্টাফ, সেটিংস) or **টিম আছে** (full). Hidden in solo: offers, catalog, deals, areas, team/targets, insights, company accounts, route, claims/returns tabs. Adding a staff member switches back to the full menu by itself (`org_addMember` → `sup_solo: false`); nothing is lost either way.

## 2. মাঠের খাতা — MR / delivery man whose employer is not on the app
- Sign up with own phone, say who you work for ("Karim Enterprise — অ্যাপে নেই") and the role toggle **আমি MR / আমি ডেলিভারি**.
- **হোম:** আজ মেমো · আজ তুলেছি · হাতে আছে (cash − given to owner) · বাজারে বাকি; "আজ কোথায় যাবেন" (MR: shops with dues, longest unvisited first; delivery: shops ticked "আজ দিতে হবে"); দিনশেষ: "মালিককে কত দিলেন" + the exact SMS the owner gets at 9 pm ("এখনই মালিককে পাঠান").
- **দোকান ও বাকি:** own shop list (name, phone, area; a shop already on the app is recognised by phone → "✓ অ্যাপে"), due, last visit; কল · টাকা · মেমো; delivery: "আজ দিতে হবে".
- **মেমো:** shop, tap medicines, qty, own rate (default from cost; the employer's list replaces it after joining), paid now.
  - Shop **not on the app** → SMS memo in the **employer's** name, signed "MR: Rubel 01715-…".
  - Shop **on the app** → arrives in the pharmacy's "মাল বুঝে নিন" as goods from that supplier (the pharmacy already keeps it as a local supplier) → counted in → stock + due on the pharmacy side.
- **টাকা নিন:** shop on the app → the pharmacy sees "Karim Enterprise-এর MR Rubel লিখেছেন: আপনি ৳… দিয়েছেন — ঠিক আছে / মেলেনি" (Suppliers → that supplier, list badge, Dashboard task); ঠিক আছে = their payment row + due falls.
- **আমার হিসাব:** every memo, collection (with the shop's confirm status), money given to the owner and SMS sent — newest first.
- **Employer joins:** "মালিককে অ্যাপে আমন্ত্রণ পাঠান" (SMS) → owner signs up → **the owner chooses which shops / dues move into the company book** (nothing moves without them) → the person becomes the company's MR (staff role, own area = those shops) and the workbook turns read-only with "কোম্পানির অ্যাপ খুলুন".

## 3. Same for the pharmacy, whoever writes on the supplier side
The pharmacy never needs to know whether the company owner, a company MR or a field-book MR is on the other side:
| Step | Company app (`TakeOrder`) | Field book (`MemoSheet`) | Pharmacy sees |
|---|---|---|---|
| **এখনই দিলাম** (goods handed now) | app shop → goods out of the godown (FEFO) → PO `dispatched`, `handedNow` | memo → PO `dispatched` | "মাল বুঝে নিন" |
| **পরে পাঠাব / পরে দেব** (order first) | app shop → PO `proposed` | memo `ordered` + PO `proposed`; "মাল দিলাম" in আমার হিসাব once the shop said ঠিক আছে (off-app shop: SMS memo at that moment) | "… অর্ডার নিয়েছেন — ঠিক আছে / বাতিল", then "মাল বুঝে নিন" |
| Cash taken | collection `pending` | collection `pending` | "লিখেছেন আপনি ৳… দিয়েছেন — ঠিক আছে / মেলেনি" |
| কথা | TradeChat (AI order draft → TakeOrder) | the same TradeChat (`meName`, `other`, `catalog`, `onMakeOrder` → MemoSheet) | one thread per supplier |
| দুই খাতা | "দুই খাতা মিলেছে" | per app shop: "দোকানের খাতায় ৳X — মিলেছে ✓ / মিলবে ✓ (৳… টাকা নিশ্চিত বাকি · ৳… মাল গুনে নেওয়া বাকি)" (`BooksLine`) | — |
Default answer: app shop → পরে পাঠাব (order first), other shop → এখনই (memo). Pharmacy supplier detail shows ONE "নিশ্চিত করুন" area (MR orders filtered by that supplier + shared-book collections + field-book collections); the list badge says "নিশ্চিত করুন".

**Real life — not a separate app:** the field book is a *mode* of the same supplier app (same sign-up; "আমি মালিক" / "মালিক অ্যাপে নেই, আমি MR / ডেলিভারি"). The prototype shows it as its own card only to demo it side by side.

## 4. Rules
- The workbook is the person's notebook; dues are the employer's money → only what the owner accepts is imported. If the person changes job, their workbook stays with them; the old employer's book stays with the old employer.
- Memos to off-app shops always carry the employer's name; the person's own name/phone as signature.
- Night SMS goes to the employer's phone without any app (one-side rule) — this is also the best invitation.

## 6. API (proposed)
`POST /api/v1/field/workspaces` (name, phone, role, employer name/phone) · `…/shops` · `…/memos` (`lines[]`, `paid`) → SMS or `supplier_orders` (dispatched) for an on-app shop · `…/collections` (pending for on-app shops) · `POST /api/v1/pharmacy/field-collections/{id}/answer` · `…/handovers` · nightly job `field:owner-summary` 21:00 · `POST …/invite-employer` · employer: `GET /api/v1/supplier/field-imports/{workspace}` + `POST …/accept { shop_ids[] }` → creates outlets + opening dues + membership (role mr, outlets).

## 11. Prototype reference
`src/mock/slices/field.js` (`fieldDay`, `summarySms`, `defaultRate`; actions `field_addShop`, `field_memo`, `field_collect`, `field_answerCollection`, `field_handover`, `field_sendSummary`, `field_toggleRoute`, `field_invite`, `field_simJoin` (demo), `field_merge`; seed Rubel Hossain / Karim Enterprise / 4 shops), `src/portals/field/{routes,Home,Shops,MemoSheet,Today}.jsx`, `PortalHome` card "মাঠের খাতা", pharmacy `Suppliers.jsx` (`fieldCashPending`, `FieldCashConfirm`), `Dashboard.jsx` (task count), supplier `routes.jsx` (`SupplierShell`, `soloMenu`), `Settings.jsx` (`SoloCard`), `supplierOps.js` (`sup_solo`, `sup_setSolo`), `orgStaff.js` (`org_addMember` turns solo off).
