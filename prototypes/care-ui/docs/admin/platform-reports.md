# রিপোর্ট / Platform reports
**Portal:** Admin · **Menu:** রিপোর্ট · **Routes:** `/admin/reports` · **Who:** Super Admin, Finance · **Plan/add-on:** — · **MVP phase:** 1

## 1. What it does
"প্রতিষ্ঠান, আয়, ছেড়ে যাওয়া ও AI খরচ" — platform business numbers: total organizations, MRR, churn this month, AI cost, monthly trend, plan mix, organizations by division/district, and a doctor reliability block (doctors who missed consults in 30 days; "৩০ দিনে সব ডাক্তার সময়মতো যোগ দিয়েছেন" when none). Exports CSV.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| KPI row | মোট প্রতিষ্ঠান · মাসিক আয় (MRR) · ছেড়ে গেছে (এই মাস) · AI খরচ (মাস) | — |
| Trend chart | MRR, tenants, churn, AI cost by month | — |
| Plan mix | count and MRR per plan | — |
| By area | organizations per division/district | — |
| Doctor no-show block | doctor, no-shows in 30 days, warned at | → doctor in Organizations |
| Export | CSV of each block | "এক্সপোর্ট" |

## 3. User flows
1. Finance opens Reports at month end → checks MRR vs last month → exports CSV for accounts.
2. Super Admin sees a doctor with 2 no-shows → opens the doctor → considers unlisting.

## 4. Business rules
- Same MRR definition as Dashboard (active orgs × current plan price) unless invoiced revenue is chosen (open).
- Churn = organizations whose status moved to expired/suspended this month and not renewed within the grace period.
- No-show count = consults with `noShow = doctor` in last 30 days (`doctorNoShows`); threshold `adm_fees.refund.noShowWarn`.
- Reports use aggregate tables; never tenant row data.

## 5. Data (tables & key columns)
`revenue_snapshots` (month, mrr, tenants, churn, ai_cost, addon_revenue, booking_fee_revenue, commission_revenue), `organizations`, `subscriptions`, `consults`, `doctor_no_show_warnings`, `ai_calls` — see `backend/db-map.md`.

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/admin/reports/summary` | `from, to` | KPIs, series, plan mix, by area | Super/Finance |
| GET | `/api/v1/admin/reports/doctor-no-shows` | `days=30` | rows | Super |
| GET | `/api/v1/admin/reports/{block}/export` | same | CSV | Super/Finance |

## 7. Backend responsibilities (not visible on screen)
- `RevenueSnapshotJob` monthly; `DailyPlatformMetricsJob` nightly (tenants, active users, invoices count, AI cost) for the current month line.
- Exports via queued `ExportJob` (queue `exports`) → file link by notification for big ranges.
- Cache report responses 10 min.

## 8. Integrations with other modules
Billing, Fees, Marketplace (fee/commission revenue), AI management (cost), Organizations, doctor consults.

## 9. Edge cases
- Mid-month price change → snapshot stores the price used.
- Timezone: months in Asia/Dhaka.

## 10. Open questions
- Revenue recognition: listed price vs invoiced vs collected.
- Which doctor/patient subscription revenue lines to include.

## 11. Prototype reference
`src/portals/admin/Reports.jsx`, `selectors.js` (`mrr`), `business.js` (`adm_pharmacies`, `adm_plans`, `adm_revenueSeries`), `doctor.js` (`doctorNoShows`, `noShowWarnOf`).
