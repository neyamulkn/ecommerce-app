# ড্যাশবোর্ড / Partner dashboard
**Portal:** Partner · **Menu:** ড্যাশবোর্ড · **Routes:** `/partner` · **Who:** partner, assistant (own numbers) · **Plan/add-on:** — · **MVP phase:** 2

## 1. What it does
The agent's day: this month's paid conversions vs target (progress bar, target 8), pipeline counts per stage (খুঁজে পেয়েছি · কথা হয়েছে · ডেমো দেখানো · ট্রায়ালে · টাকা দিয়েছে) linking to filtered leads, today's / upcoming visits (next visit dates), and earnings (approved, pending, balance to withdraw).

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Target card | paid this month / target | → My Pharmacies |
| Pipeline list | stage counts (44 px rows) | → `/partner/leads?tab=<stage>` |
| Next visits | leads with `nextVisit` soon (EmptyState "কোনো ভিজিট ঠিক করা নেই") | → lead `?open=<id>` |
| Earnings card | approved / pending / balance | → Commissions |
| Primary FAB | "নতুন লিড" | add lead |

## 3. User flows
1. Morning: opens app → 2 visits today → taps Jaigirhat Pharmacy → lead drawer → logs visit note.
2. Checks progress 3/8 → focuses on trial pharmacies to convert.

## 4. Business rules
- "Paid this month" = leads with `paidAt` in the current month.
- Balance = approved + paid commissions − payouts (requested or paid) (`payoutBalance`).
- Assistant sees only own leads; partner sees all of their team's.

## 5. Data (tables & key columns)
Reads `partner_leads`, `partner_commissions`, `partner_payouts`, `partners.target`.

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/partner/dashboard` | — | target, pipeline counts, next visits, earnings | partner / assistant |

## 7. Backend responsibilities (not visible on screen)
- Counts via grouped query; cache 60 s.
- Visit reminder push/SMS at 08:00 for today's `next_visit` (`PartnerVisitReminderJob`).

## 8. Integrations with other modules
Leads, My Pharmacies, Commissions, admin partner targets.

## 9. Edge cases
- No target set → hide progress.

## 10. Open questions
- Who sets the monthly target (admin per partner?).

## 11. Prototype reference
`src/portals/partner/Dashboard.jsx`, `util.js` (`STEPS`, `thisMonth`, `payoutBalance`), `business.js` (`ptn_profile.target`, `ptn_leads`, `ptn_commissions`).

## 12. আজকের কাজ (২০২৬-১১-১৫ যোগ হয়েছে)
হোমের একদম উপরে একটা কার্ড। পার্টনারকে নিজে ঠিক করতে হয় না আজ কোন দোকানে যাবেন — সিস্টেম লিস্ট বানিয়ে দেয়, জরুরি কাজ আগে।

| ক্রম | কোন লিড আসে | লেখা | বোতাম |
|---|---|---|---|
| ১ | `trial` ধাপে, সেটআপের পরের ধাপ বাকি (`ONBOARDING`: ওষুধের তালিকা → স্টক → কর্মী → প্রথম বিক্রি) | "… — কর্মী যোগ করা বাকি" + `ONBOARDING_HINT` | কল · খুলুন |
| ২ | `nextVisit` আজ বা পেরিয়ে গেছে (পেরোলে লাল) | "আজ ভিজিট" / "ভিজিটের দিন পেরিয়ে গেছে" | কল · **পরের ধাপে: …** · খুলুন |
| ৩ | `contacted` / `demo` ধাপে, ৭ দিন বা বেশি কোনো নোট নেই | "… দিন কথা হয়নি" | কল · পরের ধাপে · খুলুন |

- একটা লিড একবারই আসে (ট্রায়ালের সেটআপ বাকি থাকলে ভিজিটের সারিতে আর আসে না)।
- প্রথম সারিতে "আগে এটা" লেবেল।
- **পরের ধাপে** এক চাপে তিনটে কাজ করে: ধাপ বদলায় (`ptn_setLeadStatus`), নোট লেখে "ধাপ বদল: …" (`ptn_addNote`), আর পরের ভিজিট ৩ দিন পরে বসায় (টাকা দিয়েছে হলে বসায় না)। তাই আলাদা করে নোট বা তারিখ দিতে হয় না।
- Progress: আজ যে লিডে নোট পড়েছে সেগুলো "হয়ে গেছে"; % = হয়ে গেছে ÷ (বাকি + হয়ে গেছে)। বার `progress-fill` দিয়ে আঁকা।
- তোলার মতো কমিশন থাকলে (`payoutBalance` > 0) নিচে "৳… কমিশন তোলা যাবে — bKash-এ নিন" লিংক।
- কিছু বাকি না থাকলে লেখা আসে: "আজকের সব কাজ শেষ — নতুন দোকান খুঁজুন"।
- টার্গেট বারও এখন `progress-fill` দিয়ে আঁকা হয়।

**Backend:** `GET /api/v1/partner/dashboard` রেসপন্সে `today_tasks[]` (`lead_id, kind: onboarding|visit|silent, priority, text, next_status`) দিতে হবে। একই নিয়ম সার্ভারে চলবে। "পরের ধাপে" = `POST /api/v1/partner/leads/{id}/advance` → status বদল + নোট + `next_visit = today+3` এক transaction-এ।
