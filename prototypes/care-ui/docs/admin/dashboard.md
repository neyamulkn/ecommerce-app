# প্ল্যাটফর্ম ড্যাশবোর্ড / Admin Dashboard
**Portal:** Admin · **Menu:** ড্যাশবোর্ড · **Routes:** `/admin` · **Who:** all admin roles · **Plan/add-on:** — · **MVP phase:** 1

## 1. What it does
The admin's first screen: how many pharmacies are live / on trial / expired, monthly recurring revenue (MRR), AI cost this month, a "নজর দিতে হবে" (needs attention) list with counts that link to the queues, the MRR trend, renewals in the next 7 days, AI usage by tenant, and background job health. It only reads; actions happen on the linked pages.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| KPI row | চালু ফার্মেসি · ট্রায়ালে · মেয়াদ শেষ · মাসিক আয় (MRR) "চালু প্ল্যানের মাসিক দাম" · AI খরচ (এই মাস) | tap → Organizations filtered / Reports |
| নজর দিতে হবে | যাচাই বাকি (pending verifications), ওষুধ তালিকায় নতুন জমা (submissions), দাবি যাচাই (claims + duplicates), খোলা অভিযোগ (open disputes) | tap → queue |
| মাসিক আয়ের ধারা | 6-month MRR / tenants / churn chart (`adm_revenueSeries`) | → Reports |
| রিনিউ (৭ দিনে) | organizations renewing within 7 days (EmptyState "৭ দিনে কোনো রিনিউ নেই") | → org drawer |
| AI ব্যবহার ও খরচ | top tenants by AI cost | → AI usage |
| কাজের সারি | queue names, pending, failed, rate, health | → System jobs |
| Trust notes | "অ্যাডমিন কখনো ফার্মেসির বিক্রি বদলায় না" · "সব কাজ অডিট লগে থাকে" | — |

## 3. User flows
1. Admin logs in → dashboard → sees "যাচাই বাকি ৬" → taps → Verification pending tab.
2. Finance sees 3 renewals this week → opens organization drawer → sends reminder from Billing invoices.
3. Super Admin sees `subscription-invoice` failed 2 → System → Jobs → retry.

## 4. Business rules
- MRR = Σ plan price (`adm_fees.prices.pharmacy_<plan>`) over organizations with status `active` (trial and expired excluded) — prototype `mrr()`; add-on revenue shown separately (open question whether MRR includes add-ons).
- Counts: verifications `status = pending`; submissions without a decision; claims `pending` + duplicates `open`; disputes `open`.
- AI cost = Σ `ai_calls.cost` this calendar month (Asia/Dhaka).
- Renewals: `subscriptions.renews_at` between today and +7 days.
- Job health: `warn` if failed > 0 in last 24 h, `down` if no heartbeat 10 min.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `organizations`, `subscriptions` | status, plan, renews_at | read |
| `verification_requests`, `master_submissions`, `org_claims`, `duplicate_candidates`, `disputes` | status | counts |
| `ai_calls` | tenant, cost, created_at | monthly sum |
| `revenue_snapshots` (= `adm_revenueSeries`) | month, mrr, churn, tenants, ai_cost | written by monthly job |
| `queue_health` (= `adm_jobs`) | name, pending, failed, rate, health, checked_at | written by monitor job |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/admin/dashboard` | — | `{ kpis, attention, revenueSeries, renewals7d, aiTop, jobs }` | any admin |

## 7. Backend responsibilities (not visible on screen)
- `AdminDashboardService` aggregates with cached counts (60 s) — cheap COUNT queries with status indexes.
- `RevenueSnapshotJob` (1st of month 00:30) writes last month's MRR/churn/tenants/AI cost.
- `QueueHealthJob` (every minute) reads Horizon metrics into `queue_health`.
- No audit for reads.

## 8. Integrations with other modules
Organizations, Verification, Medicine Master (submissions), Network Growth (claims, duplicates), Marketplace (disputes), Billing (renewals), AI Management (usage), System (jobs), Reports.

## 9. Edge cases
- Price change in Fees → MRR recalculates at current prices (state that it is "today's price" not invoiced revenue).
- Empty platform → EmptyStates with one action each.

## 10. Open questions
- MRR: list price vs invoiced amount after coupons/credits? Include add-ons and doctor/patient subscriptions?
- Churn definition (expired > 14 days without renewal?).

## 11. Prototype reference
`src/portals/admin/Dashboard.jsx`, `selectors.js` (`mrr`, `PLAN_PRICE`, `ORG_STATUS`), `business.js` (`adm_pharmacies`, `adm_verifications`, `adm_claims`, `adm_duplicates`, `adm_disputes`, `adm_aiUsage`, `adm_jobs`, `adm_revenueSeries`).

## আপডেট ২০২৬-১১-১৫: নতুন করে সাজানো

- **ওপরে বড় সংখ্যা:** প্ল্যাটফর্মের মাসিক আয়, সব মিলিয়ে (রিপোর্টের ধারা থেকে)। পাশে "▲ X% গত মাসের চেয়ে", আর শেষ ৮ মাসের ছোট বার।
  - নিচের ছোট কার্ড "প্ল্যান থেকে (MRR)" আলাদা জিনিস: শুধু চালু ফার্মেসি প্ল্যানের দাম। আগে দুটোর নাম একই ছিল।
- **"আজকের কাজ":** সব কাজের সারি এক তালিকায়, সবচেয়ে জরুরি আগে।
  - ক্রম: খোলা অভিযোগ (টাকা আটকে) → কমিউনিটির রিপোর্ট → যাচাই বাকি (লাইসেন্স, BMDC, কোর্স শিক্ষক) → সাপোর্ট টিকিট → দাবি যাচাই → ওষুধ তালিকায় নতুন জমা → ৭ দিনে রিনিউ।
  - প্রথম যে কাজ বাকি আছে, সেটা লাল **"আগে এটা"** লাইনে দেখায়, সাথে কারণ।
  - **অগ্রগতির বার:** আজ শেষ ÷ (আজ শেষ + বাকি)। "আজ শেষ" গোনা হয় আজকের অডিট লগ থেকে, অর্থাৎ Admin-এর প্রতিটা কাজ (অনুমোদন, উত্তর, মডারেশন)।
- আগের "নজর দিতে হবে" ৪টা কার্ড এই তালিকার ভেতরে চলে গেছে।
- **Backend:** `GET /api/v1/admin/today` → `{ queues:[{ key, n, oldest_at }], done_today }`।
