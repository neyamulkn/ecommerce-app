# মার্কেটপ্লেস / Marketplace (consults, orders, disputes, refunds, settlements)
**Portal:** Admin · **Menu:** মার্কেটপ্লেস · **Routes:** `/admin/marketplace` (tabs consultations, orders, disputes, refunds, commission, settlements) · **Who:** Finance, Support (disputes), Super Admin · **Plan/add-on:** — · **MVP phase:** 3 (orders part: 2)

## 1. What it does
Oversight of money that passes **through the platform**: online doctor consultations (patient pays at booking, platform holds until the visit is done), online medicine orders (patient → pharmacy), complaints between parties (অভিযোগ), refunds to patients, commission rules for non-booking flows, and weekly settlements (বাকি মেটানো) paying doctors and pharmacies their net amount. Booking fees/commission for doctors are defined in Fees & plans, not here.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Tab পরামর্শ | consults: নম্বর, ডাক্তার, রোগী, ধরন ও সময়, ফি, অবস্থা (PAID / IN_PROGRESS / COMPLETED / SETTLEMENT_PENDING / SETTLED / DOCTOR_NO_SHOW / PATIENT_NO_SHOW / REFUNDED) | drawer |
| Tab অর্ডার | online orders: অর্ডার, ফার্মেসি, আইটেম, পেমেন্ট (COD/bKash), status | drawer |
| Tab অভিযোগ | DS-14 "ভিডিও কল ৩ মিনিটে কেটে গেছে, ফি কেটেছে" ৳500 — পক্ষ, অভিযোগ, টাকা, অবস্থা | resolve (resolution text) / "অভিযোগ খারিজ" / refund |
| Tab টাকা ফেরত | কাকে, টাকা, method, কারণ, pending/done | "ফেরত সম্পন্ন" (txn ref) |
| Tab কমিশনের নিয়ম | scope (Online medicine order 3% of order value, payer pharmacy; Partner — paid conversion 30% of first month) | edit rate |
| Tab বাকি মেটানো | settlements: payee, kind (doctor/pharmacy), period, gross, commission, net, method, status | "পেইড" (txn ref) |

## 3. User flows
1. **Dispute → refund:** patient complains about a dropped call (AP-903) → Support reads consult log (join times) → resolve "Full refund" → refund row RFD (bKash, ৳500) pending → Finance pays via gateway refund API → done → patient SMS; consult state REFUNDED; doctor's settlement excludes it.
2. **Weekly settlement:** Monday job builds STL rows for ১–৭ নভেম্বর: doctor gross = Σ completed platform consults, commission = Σ snapshots, net = gross − commission − refunds → Finance reviews → pays (bKash/bank) → `paid` + payout receipt to doctor.
3. **Order complaint:** "১ স্ট্রিপ কম পেয়েছি" ৳28 → pharmacy asked → partial refund or reject with note.

## 4. Business rules
- Platform holds patient-paid consult money until COMPLETED; then SETTLEMENT_PENDING → SETTLED by the weekly run. Doctor no-show → full refund (source or credit); patient no-show → policy (50% demo); auto-cancel (nobody joined in N min) → full refund.
- Settlement net never negative; negative carried forward.
- Pharmacy-collected visit fees (cash at counter, POS service line) and doctor↔partner credit accounts are **not** settled here — they are between the parties (doctor partner statements).
- Online medicine order commission 3% (demo) on delivered orders only; COD orders invoiced to the pharmacy monthly (open).
- Refunds go to the original method; patient credit only if the patient chose credit (in-app booking).
- Dispute statuses: open → resolved (resolution) | dismissed (reason). Every decision audited.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `consults` (= `doc_consults`) | id (CN-…), appointment_id, doctor_id, patient_id, kind, fee, channel (platform/cash), paid_by, method, state, refund_state, refund_to, platform_rate, commission, case_id, note | global |
| `orders` | id, patient_id, pharmacy org/outlet, rx_id, status, payment, delivery_charge, lines | see pharmacy online-orders |
| `disputes` | id (DS-…), type (consultation/order), ref_type, ref_id, party_a, party_b, issue, amount, status, resolution, resolved_by, at | |
| `refunds` (= `adm_refunds`, `pat_refunds`) | id, ref_type, ref_id, patient_id, amount, method, account (masked), reason, status (pending/processing/done/failed), gateway_ref, done_at | |
| `commission_rules` | id, scope, rate, base, payer, active | |
| `settlements` | id (STL-…), payee_type (doctor/pharmacy), payee_id, period_start, period_end, gross, commission, refunds, net, method, status (pending/paid), txn_ref, paid_at | lines in `settlement_items` (consult/order ids) |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/admin/consults?state=` | — | list | Finance/Support |
| GET | `/api/v1/admin/orders?status=` | — | list | Finance/Support |
| GET | `/api/v1/admin/disputes` / PATCH `{id}` | `{ status, resolution }` | dispute | Support (`bizUpdate adm_disputes`) |
| POST | `/api/v1/disputes` | `{ type, ref, issue, amount }` | dispute | patient / pharmacy / doctor |
| GET | `/api/v1/admin/refunds` | — | list | Finance |
| POST | `/api/v1/admin/refunds` | `{ ref, to, amount, method, reason }` | refund | Finance (`bizAdd adm_refunds`) |
| PATCH | `/api/v1/admin/refunds/{id}` | `{ status: done, gateway_ref }` | refund | Finance |
| GET/PATCH | `/api/v1/admin/commission-rules/{id}` | `{ rate }` | rule | Finance |
| GET | `/api/v1/admin/settlements?period=` | — | list | Finance |
| PATCH | `/api/v1/admin/settlements/{id}` | `{ status: paid, txn_ref }` | row | Finance |

## 7. Backend responsibilities (not visible on screen)
- `WeeklySettlementJob` (Monday 02:00) builds settlements in a transaction from COMPLETED platform consults and delivered online orders of the previous week; marks consults SETTLEMENT_PENDING.
- `RefundService` calls gateway refund API (bKash/SSLCommerz); failure → `failed` + Finance alert; idempotency key = refund id.
- Consult state machine owned by the doctor module; marketplace only reads and moves to REFUNDED / SETTLED.
- Events: `DisputeOpened` → Support bell; `RefundCompleted` → patient SMS; `SettlementPaid` → doctor/pharmacy notification.
- Audit everything.

## 8. Integrations with other modules
Doctor consults & earnings/payouts (`doc_payouts`), patient payments/refunds/credits, pharmacy online orders, Fees (commission snapshot), Partner commissions (rule cm4), Reports (revenue), AutoRunner jobs.

## 9. Edge cases
- Refund requested after settlement paid → claw back from next settlement.
- Doctor disputes a no-show (network logs show patient never joined) → Support overrides state with note.

## 10. Open questions
- Settlement cycle (weekly vs bi-weekly) and minimum payout.
- Online order commission: 3% kept? who pays for COD?
- Partner rule cm4 (30%) vs hard-coded ৳240 commission in the partner slice.

## 11. Prototype reference
`src/portals/admin/Marketplace.jsx`, `business.js` (`adm_disputes`, `adm_refunds`, `adm_commissionRules`, `adm_settlements`), `doctor.js` (`doc_consults` states, `doc_noShow`, `doc_payouts`, `feeSplit`), `patient.js` (`pat_refunds`, `pat_credits`, `pat_completeRefund`), shared `orders`.
