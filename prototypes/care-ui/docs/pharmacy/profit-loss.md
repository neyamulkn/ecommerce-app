# Profit & Loss / লাভ-লোকসান
**Portal:** Pharmacy · **Menu:** রিপোর্ট ও বিশ্লেষণ → লাভ-লোকসান · **Routes:** `/pharmacy/profit-loss?p=today|yesterday|this_week|last_week|this_month|last_month|this_year|custom` · **Who:** MONEY roles **and** permission `view_cost` (else "লাভ দেখার অনুমতি নেই" — `pnl-blocked`) · **Plan/add-on:** all plans · **MVP phase:** 2

## 1. What it does
Shows the real profit of a period in a simple story first — আয় − খরচ = লাভ — and the full statement on tap. It compares with the previous period (today vs "yesterday until this time"), lists the top reasons the profit moved (only from computed numbers), splits by outlet / category / payment method / cashier, and warns when the number is not complete yet (recurring expenses not confirmed, salary not posted). Core rule: **Profit ≠ Cash ≠ Stock value** — buying stock is not an expense, supplier payment settles a due, owner drawings/capital are shown separately and never deducted.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Period picker (DatePopover presets) + outlet picker | Range and outlet ('all' / outlet id) | Change |
| Story card (`pnl-story`) | Net sales, total cost, net profit, vs previous with ↑/↓ | Tap → statement |
| Warnings | "N নিয়মিত খরচ এখনো কনফার্ম হয়নি", "এ মাসের বেতন এখনো খরচে আসেনি" | Link to fix |
| "কেন বদলেছে" (`explain`) | Up to 5 ranked reasons: sales %, margin per ৳100, discount share, category expense change ≥৳300, loss change ≥৳200, pending expenses, drawings > profit | — |
| Statement (DetailDrawer / section) | Gross sales − discount − returns = net sales; − COGS (WAC) = gross profit (gp%); − losses (expiry, damage, adjustment, quarantine); − expenses by category; − MFS/card charges = net operating profit; owner drawings / capital (below the line) | Export |
| Breakdown tabs | আউটলেট · ক্যাটাগরি · পেমেন্ট · ক্যাশিয়ার | — |
| Charges settings popover | MFS/card % per method | Save (`fin_setCharge`) |

## 3. User flows
1. Owner opens P&L → default "আজ" → story card "আজ লাভ ৳3,060, গতকাল এই সময় ৳2,710".
2. Taps "এই মাস" → warning "দোকান ভাড়া কনফার্ম হয়নি" → taps → Finance → expenses → confirm → back, profit reduced.
3. Reads reasons ("ডিসকাউন্ট বেড়েছে: বিক্রির 4.1% (আগে 2.8%)") → opens Reports → medicine profitability.
4. Switches outlet to Mirpur 1 → losses shown only for main (prototype limitation) → see open questions.

## 4. Business rules
- **Net sales** = Σ line gross (MRP × base qty) − discounts − returns (amount refunded), voided sales excluded. Service lines: doctor visit fee is **not** pharmacy revenue (pass-through to doctor); care fee (সেবা ফি) is revenue in its own line *(prototype ignores both in P&L because `liveSales` only reads medicine lines)*.
- **COGS** = Σ `sale_line.cost_amount` (WAC snapshot at sale time) − returned good stock at its original unit cost. Prototype uses the **current** `medicine.cost` for every past sale — must be replaced by the snapshot.
- **Gross profit** = net sales − COGS; `gp% = gp / net`.
- **Losses (realised):** stock adjustments (Damage → damage, Expired → expiry, others → adjustment) valued at WAC; destruction register value; quarantine disposed (cost); claim/challan shortfall (value − credit) and rejected claims/challans.
- **Expenses:** approved only, by category, in range and outlet; pending listed separately; rejected excluded. Salary = earned amount (not net after advance).
- **Payment charges:** Σ received per method × charge % (`fin_settings.charges`).
- **Net operating profit** = gp − losses − expenses − charges.
- **Owner money:** drawings and capital in range (outlet = all only) shown below the line; warning if drawings > net operating profit.
- **Today comparison:** previous = yesterday with the same fraction of the day (`dayFraction`), expenses after the current clock time excluded.
- Round-off on invoices is part of revenue/profit.
- Numbers are always server-computed; AI/Assistant reuses the same service.

## 5. Data (tables & key columns)
Reads (no own tables):
| Table | Used for | Notes |
|---|---|---|
| `sales`, `sale_lines` (`net_amount`, `cost_amount`, `item_discount`, `cart_discount`), `sale_services` | revenue, discount, COGS, care fee | voided excluded |
| `sale_returns`, `sale_return_lines` (`unit_cost`) | returns + COGS reversal | |
| `stock_adjustments`, `destruction_entries`, `quarantine_items`, `expiry_claims`, `supplier_return_challans` | losses | owned by D2 modules |
| `expenses` | expenses by category | status approved |
| `money_transactions` (type charge) or `finance_settings.charges` | MFS charges | |
| `finance_transactions` | drawings/capital | |
| `daily_sales_summaries` | fast ranges | built by aggregation job: pharmacy_id, outlet_id, date, invoices, gross, discount, returns, net, cogs, by_method json, by_cashier json, by_category json |
| `daily_loss_summaries` | fast ranges | optional |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/pharmacy/reports/pnl?from=&to=&preset=&outlet=` | — | PnlResource: gross, discount, returns, net, cogs, gp, gp_pct, losses{expiry,damage,adjustment,quarantine,total,rows}, expenses{by_cat,total,pending,pending_rows}, charges{by_method,total}, net_op, drawings, capital, by_outlet, by_method, by_cashier, by_category, by_day, invoices (`computePnl`) | MONEY + `view_cost` |
| GET | `/api/v1/pharmacy/reports/pnl/compare?preset=&outlet=` | — | `{current, previous, reasons[]}` (`explain`) | MONEY + `view_cost` |
| GET | `/api/v1/pharmacy/reports/pnl/warnings?from=&to=` | — | recurring not confirmed, salary not posted | MONEY |
| GET | `/api/v1/pharmacy/reports/pnl/export?…` | format csv/pdf | file | MONEY + `view_cost` |

## 7. Backend responsibilities (not visible on screen)
- `PnlService` (single source for P&L, Dashboard profit, Assistant, Planner): reads daily summaries for closed days + live query for today; outlet filter; caches per (tenant, outlet, range) for 5 min, busted by `SaleCompleted`, `SaleReturned`, `SaleVoided`, `ExpenseDecided`, `StockAdjusted`.
- Aggregation job `AggregateDailySales` (queue `reports`): incremental on events + nightly full rebuild 02:00 for yesterday (idempotent).
- Policy: `view_cost` checked in the controller and in the Resource (never return cost to users without it).
- Audit: P&L export (who, range).
- Explanations are rules on numbers (thresholds above), never generated text with new numbers.

## 8. Integrations with other modules
- **POS/Sales/Returns** (revenue, COGS snapshot), **Stock modules** (losses), **Finance** (expenses, charges, drawings), **Attendance-salary** (salary expense; warning link should go to `/pharmacy/attendance`, prototype links `/pharmacy/staff`), **Reports** (profitability), **Assistant/Planner** (same service), **Dashboard** (today profit).

## 9. Edge cases
- Medicine with no cost (opening stock imported without cost) → COGS 0 → inflated profit; flag "কেনা দাম নেই" on the report.
- Return in a later period than the sale → reduces the later period (cash basis for returns) — confirm.
- Outlet filter: losses currently only counted for main/all; real: by outlet of the batch.
- Very long ranges (this year) → summaries only.

## 10. Open questions
- Should doctor visit fees collected at the counter appear at all (as pass-through) in P&L?
- Is VAT (inclusive 5%) deducted from net sales for profit? Currently not.
- Losses on near-expiry stock not yet disposed — show as "ঝুঁকি" (not loss)?
- MFS charge: estimated from % or from real statements?

## 11. Prototype reference
- Files: `src/portals/pharmacy/ProfitLoss.jsx`, `F_engine.js` (`computePnl`, `explain`, `allLosses`, `allExpenses`, `liveSales`, `rangeFor`, `prevRange`, `dayFraction`, `history` — deterministic pre-demo history), `F_ui.jsx`.
- Actions: `fin_setCharge` (finance.js).
- data-tour: `pnl-blocked`, `pnl-story`.

### ২০২৬-১১-২১ (পরে) — লাভ-লোকসান এখন খাতা থেকে
- `computePnl` (F_engine) — লাভ-লোকসান, রিপোর্ট, আজ, ড্যাশবোর্ড, AI সহকারী, পরিকল্পনা সব পাতা যেটা পড়ে — এখন হিসাবের সংখ্যা (বিক্রি, ছাড়, ফেরত, কেনা দাম, ক্ষতি, খরচ, চার্জ, অন্য আয়, মালিকের টাকা) খাতা থেকে নেয়: `F_ledger.bookPnl`। এক হিসাব, সব পাতায় এক সংখ্যা।
- খাতা শুরুর আগের দিন (`fin_books.start`-এর আগে) পুরনো বিক্রির রেকর্ড থেকে (`salesPnl`), পাতায় লেখা থাকে। ওষুধ / ক্যাশিয়ার / আউটলেট ধরে ভাগ এখনো বিক্রির রেকর্ড থেকে (বিশ্লেষণ, খাতার কাজ নয়)।
- নতুন: সেবা ফি (পরামর্শ, স্বাস্থ্য মাপা) এখন "অন্য আয়"-এ লাভে আসে — আগে বাদ পড়ত। ডাক্তারের ফি আগের মতোই আয় নয়।
