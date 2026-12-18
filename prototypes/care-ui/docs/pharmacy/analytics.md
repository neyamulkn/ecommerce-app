# Reports & Analytics / রিপোর্ট ও বিশ্লেষণ
**Portal:** Pharmacy · **Menu:** রিপোর্ট ও বিশ্লেষণ → রিপোর্ট · **Routes:** `/pharmacy/reports?r=profit|medprofit|catprofit|purchase|supcompare|pvs|stock|forecast|dead|expiry|lost|vat|controlled` · **Who:** MONEY + inventory_manager + purchase_manager (menu); cost/profit reports need `view_cost` · **Plan/add-on:** Starter: basic (sales, stock value); Pro: "সব রিপোর্ট" · **MVP phase:** 1 (daily sales, payment split, stock value, expiry list), 2 (all others)

> File name note: this is the "Reports" module doc. It is named `analytics.md` because the docs tooling refused the file name `reports.md`.

> **2026-11-23:** দৈনিক বিক্রি (`sales`) আর কর্মী অনুযায়ী (`staff`) এখন [বিক্রির হিসাব](sales-book.md)-এ (`/pharmacy/sales-book`) — পুরনো লিংক সেখানে যায়; এই পাতার ওপরে তার লিংক কার্ড। বাকি রিপোর্ট আগের মতো, প্রথম ট্যাব এখন "লাভ"।

## 1. What it does
One page with report groups — বিক্রি · লাভ · কেনা · স্টক · হারানো চাহিদা · VAT ও রেজিস্টার — each with a few simple reports (bars + table), a period (আজ / ৭ দিন / ৩০ দিন), and CSV export. They answer the owner's daily business questions: how much did we sell and how was it paid, which medicines/categories make money, which supplier is cheaper, what we buy vs sell, how much money is stuck in stock, what will run out, what is dead, what expired, what customers asked for but we didn't have, VAT for the period, and the controlled-drug summary.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Group chips + report chips | Pick group, then report (URL `?r=`) | — |
| দৈনিক বিক্রি (`sales`) | Daily totals (columns), payment-method split, invoices | Period · Export |
| কর্মী অনুযায়ী (`staff`) | Bills + total per staff | Export |
| মোট লাভ (`profit`) | Daily profit at WAC | `view_cost` |
| ওষুধের লাভ (`medprofit`) / ক্যাটাগরির লাভ (`catprofit`) — `F_Reports.jsx` | Qty, sales, profit, margin; sort বেশি লাভ / বেশি বিক্রি / কম মার্জিন | `view_cost` |
| মোট কেনা (`purchase`) | Purchases by supplier | Export |
| সাপ্লায়ার তুলনা (`supcompare`) | Rate book: per medicine, rate per supplier, cheapest, last purchase rate, hot deals | — |
| কেনা বনাম বিক্রি (`pvs`) | Monthly purchase vs sales (6 months) | — |
| স্টকের দাম (`stock`) | Stock value at WAC and at MRP, by category | — |
| কত দিন চলবে / অর্ডার (`forecast`) | Daily demand, days left, suggested order qty (cover 15 days, lead 3) | → Purchase |
| অচল স্টক (`dead`) | In stock, no sale ≥60 days | → Stock Network liquidation |
| মেয়াদ শেষের ক্ষতি (`expiry`) | Expired now (value), adjustments "Expired", claims rejected vs recovered | — |
| হারানো চাহিদা (`lost`) | Requests by medicine: total asks, still open | → Requests |
| VAT (`vat`) | VAT of period (inclusive: total×p/(100+p); exclusive: total×p/100) | Export |
| নিয়ন্ত্রিত ওষুধ (`controlled`) | Controlled dispensing rows + 7-day ledger (from registers) | → Registers |

## 3. User flows
1. Owner opens Reports → দৈনিক বিক্রি, ৭ দিন → sees a dip → taps ওষুধের লাভ → sorts কম মার্জিন → finds over-discounted items.
2. Purchase manager opens কত দিন চলবে → "Napa Extra ৪ দিন" → অর্ডার → Purchase prefilled (proposed deep link).
3. Accountant opens VAT → ৩০ দিন → Export CSV for the VAT return.
4. Pharmacist opens নিয়ন্ত্রিত ওষুধ → jumps to DGDA Registers to print.

## 4. Business rules
- All money figures exclude voided sales; returns reduce sales in the period of the return.
- **Profit at WAC:** use `sale_lines.cost_amount` snapshot (prototype: `total − Σ base_qty × current med.cost`, and past days use a fake `total × 15.8%` — must be real data).
- **Payment split:** by `sale_payments` rows (split bills split across methods; due part separate). Prototype groups by `sale.method` with the full total, so "Split" and partly-due sales are misreported. Label Cash as **ক্যাশ** (Reports labels it নগদ, which collides with Nagad — PayPanel already uses ক্যাশ for this reason).
- **Item profit** revenue = line `net_amount` (prototype pro-rates the invoice total by MRP share).
- **Stock value:** sellable (not expired, not quarantined) base qty × WAC; also at MRP ("possible sales value").
- **Dead stock:** qty > 0 and days since last `Sale` movement ≥ 60.
- **Forecast:** daily demand = average base units/day over recent sales; `days_left = qty / daily`; suggested order = `max(0, daily × (cover + lead) − qty)`, rounded up to the purchase unit (Box). Alerts: ≤5 days left; >120 days cover with value ≥৳1,000 (overstock).
- **Supplier compare:** purchase history + rate book + supplier hot deals; cheapest = lowest rate per base unit.
- **Lost demand:** aggregated requests per medicine (never duplicated per ask); open = status requested/planned/ordered.
- **VAT:** only when Settings `tax.vat_enabled` (prototype ignores the switch); rate `vat_pct`; inclusive vs exclusive formula above. Informational — POS doesn't split VAT per line.
- **Staff:** by `cashier_user_id` (prototype matches by name string).
- Data scope: outlet filter by user scope; cost/profit columns hidden without `view_cost`.
- CSV uses Latin digits.

## 5. Data (tables & key columns)
Reads only (plus export log):
| Table | Used by |
|---|---|
| `daily_sales_summaries` (pharmacy_id, outlet_id, date, invoices, gross, discount, returns, net, cogs, by_method json, by_cashier json, by_category json) | sales, staff, profit, pvs, VAT |
| `daily_medicine_sales` (pharmacy_id, outlet_id, date, medicine_id, base_qty, net, cogs) | medprofit, catprofit, forecast, dead |
| `purchases`, `purchase_lines`, `supplier_rate_book`, `supplier_deals` | purchase, supcompare, pvs |
| `batches`, `medicines` (WAC cost, mrp, category, last_sold_at cache) | stock, expiry, dead |
| `stock_adjustments`, `expiry_claims`, `supplier_return_challans` | expiry |
| `medicine_requests` | lost |
| `dispensing_register_entries` | controlled |
| `medicine_forecasts` (medicine_id, outlet_id, daily_avg, days_left, suggested_qty, computed_at) | forecast, alerts |
| `report_exports` (id, user_id, report_key, params json, file_id, status, created_at) | async exports |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/pharmacy/reports/{key}` | key ∈ sales, staff, profit, medprofit, catprofit, purchase, supcompare, pvs, stock, forecast, dead, expiry, lost, vat, controlled; `from`,`to` or `days`, `outlet`, `sort` | `{ rows[], totals, chart[] }` | `reports.view` (roles above); `view_cost` for profit/medprofit/catprofit/stock-at-cost |
| POST | `/api/v1/pharmacy/reports/{key}/export` | same params, format csv/xlsx/pdf | `{export_id}` | same |
| GET | `/api/v1/pharmacy/reports/exports/{id}` | — | status + signed URL | owner of export |

## 7. Backend responsibilities (not visible on screen)
- `ReportService` per key: summary tables for past days + live query for today; never full scans of `sale_lines` over long ranges.
- Aggregation (queue `reports`): `AggregateDailySales`, `AggregateDailyMedicineSales` incremental on `SaleCompleted/SaleReturned/SaleVoided`; nightly rebuild 02:00 for yesterday (idempotent); `UpdateLastSold`.
- `ComputeForecasts` nightly → `medicine_forecasts` → Assistant alerts, Dashboard, purchase suggestions.
- Large exports queued, stored privately, signed link expires in 24 h, notification when ready.
- Policy gates per key; Resource strips cost fields without `view_cost`.
- Audit: export (who, key, params). Cache per (tenant, outlet, key, range) 5 min.

## 8. Integrations with other modules
POS/Sales/Returns, Purchase/Suppliers (D2), Stock/Requests/Claims (D2), Registers, P&L (`PnlService` shared), Assistant (alerts/forecast), Dashboard, Settings (VAT).

## 9. Edge cases
- Medicines without cost → profit shown with a warning.
- Branch outlets without live data (prototype `ses_outletToday` demo KPIs) — real: always from data.
- Period crossing a price change → item revenue uses actual line net.
- Controlled view with an empty register → prototype shows DEMO rows; real must show an empty state.

## 10. Open questions
- Period presets: here only 1/7/30 days, P&L has full presets — align on DatePopover.
- Dead-stock threshold (60 days) and forecast cover/lead (15/3) — settings?
- Is VAT filed from here (needs Mushak format) or only informational?
- Which views are Starter vs Pro exactly (`PLANS.features`: "বেসিক রিপোর্ট" vs "সব রিপোর্ট")?
- `Reports.jsx` computes profit with its own maths while P&L uses `F_engine.computePnl` — one `PnlService` in the real build.

## 11. Prototype reference
- Files: `src/portals/pharmacy/Reports.jsx` (`REPORTS`, `GROUPS`), `F_Reports.jsx`, `F_engine.js` (`forecast`, `demand`, `rateBook`, `supplierRates`, `cheapest`, `lastPurchaseRate`, `purchaseVsSales`, `salesDaily`, `stockInfo`, `downloadCsv`), `Registers.jsx` (`useDispensing`, `useControlledLedger`).
- Seed: `salesTrend`, `stk_pastPurchases`, `fin_rateBook`, `stk_lastSold`, `requests`.

- **Reports → কর্মী (2026-11-14):** same numbers as Staff → পারফরম্যান্স (`staffStats.js`); names link to the staff profile; role names in Bangla.
