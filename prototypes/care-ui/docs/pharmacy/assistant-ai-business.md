# Business Assistant (AI) & Planner — ব্যবসার AI সহকারী ও ব্যবসার পরিকল্পনা
**Portal:** Pharmacy · **Menu:** ব্যবসার AI সহকারী (top level, add-on) · রিপোর্ট ও বিশ্লেষণ → ব্যবসার পরিকল্পনা · **Routes:** `/pharmacy/assistant`, `/pharmacy/planner` · **Who:** Assistant: MGMT; answers with money need `view_cost`. Planner: OWNERS · **Plan/add-on:** Assistant = add-on `ai_business` (locked EmptyState + "অ্যাড-অন চালু করুন" otherwise); Planner = all plans · **MVP phase:** 3

## 1. What it does
**Assistant (≠ AI Healthcare):** the owner asks business questions in plain Bangla ("এই মাসে আসল লাভ কত?", "কী অর্ডার করা উচিত?", "হাতে কত টাকা আছে?"). Every number in the answer is computed from the shop's own data by the same services as P&L/Finance/Analytics; the AI only picks the right computation and explains it. Each answer shows a source line "হিসাব থেকে: … · period · time" and a link to the page. Above the chat, proactive alerts (sales falling, expense jump, cash short at day close, cash crunch vs supplier dues, overstock, near-expiry value, stock-outs in 5 days, customer dues > 30 days, late supplier payments, recurring expenses to confirm) can be dismissed for the day.
**Planner:** (1) নতুন ফার্মেসি — startup calculator (investment, opening stock, rent, salaries, bills, margin, daily sales, target profit → monthly cost, break-even sales, monthly profit, payback months, ROI, sales needed for target, stock turns); scenarios can be saved. (2) আমার দোকান — live break-even for this month from the real P&L.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Assistant: alerts strip | Computed alerts (`alerts()`), tone, link | Open / আজকের জন্য লুকান |
| Assistant: suggested chips (`SUGGESTED`) | 9 common questions | Ask |
| Assistant: chat | User bubble; AI bubble with text + rows (k/v, tone) + tips + source + link | Ask (text; voice later) |
| Clear chat (ConfirmDialog) | Delete messages, not data | চ্যাট মুছুন |
| Planner tabs | নতুন ফার্মেসি · আমার দোকান | — |
| Startup calculator | Inputs + result cards; saved scenarios list (max 10) | সেভ / মুছুন |
| Live break-even | On-track card, progress bar sold vs break-even, stats (monthly costs, margin per ৳100, needed per day, month-end profit estimate), "হিসাবটা কীভাবে" | → P&L this month |

## 3. User flows
1. Owner taps "এই মাসে আসল লাভ কত?" → server classifies intent `pnl.net_profit`, period `this_month` → `PnlService` → answer "এ মাসে আসল লাভ ৳…" + rows (net sales, gross profit, losses, expenses, charges) + source + link `/pharmacy/profit-loss?p=this_month`.
2. Owner asks "কী অর্ডার করা উচিত?" → forecast → top medicines with days left and suggested qty + link to Purchase.
3. Unknown question → "এটা এখনো বুঝি না — এগুলো জিজ্ঞেস করুন…" with suggested chips (never a guessed number).
4. Planner: owner enters rent ৳18,000, salaries ৳40,000, bills ৳5,000, margin 15% → break-even ৳4,20,000/month → saves "Mirpur 2 নতুন শাখা".
5. Live break-even: "খরচ তুলতে এ মাসে আরও ৳… বিক্রি লাগবে — বাকি দিনগুলোতে দৈনিক ৳…".

## 4. Business rules
- **AI never invents numbers.** Architecture: LLM (or the deterministic `answer()` fallback) maps the question to an **intent + parameters** from a fixed tool list (pnl, compare, top_medicines, expenses_by_category, stock_value, stuck_stock, reorder_suggestions, receivables, payables, balances, sales_today); the server executes the tool; the LLM may only rephrase the tool result. Output numbers are validated against the tool result before display.
- Without `view_cost` → "লাভ/খরচের হিসাব দেখার অনুমতি আপনার নেই" for money questions.
- Period words: আজ / গতকাল / এই সপ্তাহ / গত সপ্তাহ / এই মাস / গত মাস / এ বছর (default this month).
- Alerts thresholds (`alerts()`): sales last 7 days < 92% of previous 7 → red; ≥3-day falling streak → amber; category expense last month > 120% of month before and ≥ ৳500 → amber; any day-close cash short → red; supplier dues within 7 days > liquid balance (cash+bkash+nagad+bank) → red; overstock items value ≥৳1,000 and > 120 days cover → amber; near-expiry (≤60 days) value → amber; ≤5 days stock left → red; customers due > 30 days → amber; supplier due date passed → red; recurring expenses due → blue. Dismiss hides an alert key for today only.
- **Live break-even:** fixed = max(last month expenses, this month expenses so far); margin = gp% − charges% − loss% (min 1); break-even = fixed / margin; on-track if MTD net ≥ break-even × elapsed fraction; projection = MTD net / elapsed days × days in month; month-end profit = projection × margin − fixed.
- **Startup:** monthly = rent + salary + other; break-even = monthly / margin; monthly profit = daily × 30 × margin − monthly; payback = investment / profit (if > 0); ROI = profit × 12 / investment; daily sales for target = (target + monthly) / margin / 30; stock turns = monthly COGS / opening stock.
- Chat history per **user** (prototype stores one shared `fin_chat` per tenant, last 60 messages).
- Label: "AI সহায়তা — সংখ্যা আসে হিসাব থেকে"; no medical advice here.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `assistant_messages` | id, pharmacy_id, user_id, role (`user`/`ai`), text, intent, params json, result json (rows, tips, source, link), model, tokens_in/out, latency_ms, created_at | `fin_chat`; keep 90 days |
| `dismissed_alerts` | pharmacy_id, user_id, alert_key, date | `fin_dismissed` |
| `business_plans` | id, pharmacy_id, user_id, name, inputs json, created_at | `fin_plans` (max 10) |
| `medicine_forecasts`, `daily_sales_summaries` | see analytics.md | inputs |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/pharmacy/assistant/alerts` | — | alerts[] (`alerts`) | MGMT + addon `ai_business` |
| POST | `/api/v1/pharmacy/assistant/alerts/{key}/dismiss` | — | ok (`fin_dismissAlert`) | same |
| GET | `/api/v1/pharmacy/assistant/messages` | — | history | same |
| POST | `/api/v1/pharmacy/assistant/ask` | question | `{text, rows[], tips[], source, link, unknown?}` (`answer` + `fin_chatPush`) | same (+ `view_cost` for money intents) |
| DELETE | `/api/v1/pharmacy/assistant/messages` | — | 204 (`fin_chatClear`) | self |
| GET | `/api/v1/pharmacy/planner/break-even` | — | live break-even payload | OWNERS |
| POST | `/api/v1/pharmacy/planner/calculate` | inputs | results (pure; could stay client-side) | OWNERS |
| GET/POST/DELETE | `/api/v1/pharmacy/business-plans` (`/{id}`) | name, inputs | (`fin_savePlan`, `fin_deletePlan`) | OWNERS |

## 7. Backend responsibilities (not visible on screen)
- `AssistantService`: intent classification (LLM with tool-calling on queue `ai` with a sync timeout ~8 s, fallback to rule-based `answer()`), tool execution through existing services (PnlService, FinanceService, ForecastService), response validation (every number must exist in tool output), Bangla phrasing template.
- Rate limit per tenant (e.g. 100 questions/day on the add-on), usage metering for billing.
- Alerts computed nightly + on demand (cache 10 min).
- No PII to the LLM beyond what's needed (customer names in "কার কাছে কত বাকি" can be masked or answered by the tool directly).
- Audit: add-on usage counts; no audit per question.

## 8. Integrations with other modules
P&L, Finance (balances, receivables, payables, recurring), Analytics (forecast, stuck stock, medicine profit), Day close (cash short), Stock (near expiry), Settings (add-on), Admin (AI usage/billing).

## 9. Edge cases
- New shop with no history → alerts empty; answers say "এখনো যথেষ্ট তথ্য নেই".
- LLM down → rule-based answers continue (same as "গাইডেড" fallback idea in Care).
- Very large month (break-even with zero sales) → guard against division by zero (margin min 1, dayNo min 0.05).

## 10. Open questions
- LLM provider and data residency; whether answers can mention customer names.
- Voice input for the assistant (Care has 🎤 demo; assistant doesn't).
- Should Planner be part of the `ai_business` add-on or free?
- Chat per user vs shared per shop.

## 11. Prototype reference
- Files: `src/portals/pharmacy/Assistant.jsx`, `Planner.jsx` (`LiveBreakEven`, `Startup`), `F_engine.js` (`alerts`, `answer`, `SUGGESTED`, `computePnl`, `forecast`, `balances`, `payables`, `receivables`, `stockInfo`, `rangeFor`).
- Actions: `fin_chatPush`, `fin_chatClear`, `fin_dismissAlert`, `fin_savePlan`, `fin_deletePlan` (finance.js).
- State: `fin_chat`, `fin_dismissed`, `fin_plans`.
