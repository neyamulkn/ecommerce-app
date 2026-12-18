# আয় — Earnings, platform fee, ডাক্তার প্রো / প্রোভাইডার প্লাস, payouts, no-show
**Portal:** Doctor · **Menu:** আয় (Earnings) · **Routes:** `/doctor/earnings` · **Who:** physician, specialist (full ledger); provider (chamber cash summary + plan card); assistant — no access · **Plan/add-on:** Free / ডাক্তার প্রো (doctor) · ফ্রি / প্রোভাইডার প্লাস (provider) · **MVP phase:** 2

## 1. What it does
Shows every consultation's money: gross fee, the platform fee (if any), net "পাওনা", state (টাকা দিয়েছেন → চলছে → শেষ → টাকা আসছে → টাকা পেয়েছেন, plus রোগী আসেননি / ডাক্তার যোগ দেননি / টাকা ফেরত), "তোলা যাবে" balance and payout requests (bKash / Nagad / ব্যাংক). It carries the doctor's plan card (ডাক্তার প্রো removes the commission) and the no-show warning ("৩০ দিনে N বার কলে যোগ দেননি — রোগী পুরো টাকা ফেরত পেয়েছেন"). Doctors **never earn on medicine sales**; partner credit ("বাকি") lives in Partners, not here. Providers see a simplified page: আজ / এই মাসে chamber cash and recent fees.

### জায়গা অনুযায়ী হিসাব (2026-11-14)
One account; every place split out, with **who holds the money** (`PlaceMoneyCard`, pure `placeEarnings(state, doctor, inRange)` in `Earnings.jsx` — backend: `GET /doctor/earnings/places?from&to`). Toggle আজ / এই মাস; top line “মোট N জন · ৳… · পাওনা আছে ৳…”.
| Place | Shows | Money line |
|---|---|---|
| নিজের চেম্বার (no `pharmacyId`) | seen, total, ক্যাশ / bKash (from Queue fee buttons) | “আপনার হাতে” (+ রোগীর বাকি) — no platform cut |
| ফার্মেসি চেম্বার | seen, total, দোকানে নেওয়া (`pc_doctorFees`), অ্যাপে আগে দেওয়া, দোকানের ভাগ, দোকান আপনাকে দিয়েছে (`ch_settlements`) | “দোকান দেবে ৳… — দিনশেষের হিসাব বাকি” or “হিসাব মিটেছে ✓” |
| অনলাইন | consults, পেয়েছেন, প্ল্যাটফর্ম ফি | “প্ল্যাটফর্ম দেবে ৳…” → টাকা তুলুন |
- Fix: finishing a visit at a **pharmacy** chamber no longer marks it paid / “চেম্বারে নগদ” — the consult row gets `channel: 'shop'` (the shop holds it until settlement). Own-chamber cash stays `channel: 'cash'`.
- Also shown on the provider's simple page.
- **App-paid chamber visits** (patient paid in the app, then came to the chamber): when the visit ends (doctor “শেষ” or the shop desk “পরের জনকে ডাকুন”) a `channel: 'platform'` consult row (with `chamberId`) is made → “আসছে” → “তোলা যাবে”, same payout as online. The place card adds “প্ল্যাটফর্ম দেবে ৳… (অ্যাপে আগে দেওয়া)” until it is settled; the অনলাইন card excludes these rows.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Header | "<plan> প্ল্যান · প্ল্যাটফর্ম ফি N%" | "টাকা তুলুন" FormPopover (method, account, amount ≤ available; note "সাধারণত ১–২ কার্যদিবসে") |
| No-show banner | amber at 1, red at ≥ `refund.no_show_warn` (default 2) in 30 days, "অ্যাডমিনকে জানানো হয়েছে" | — |
| Stats | রোগী দেখার আয় (+ চেম্বারে নগদ), দ্বিতীয় মতামত, প্ল্যাটফর্ম ফি (−, + ফেরত), তোলা যাবে (+ আসছে) | — |
| Plan card (`PlanCard`) | current plan, line from Admin fees, savings "গত ৩০ দিনে ফি দিয়েছেন ৳… — প্ল্যান নিলে ৳০" | upgrade → ConfirmDialog "<plan> নেবেন — ৳999/মাস?" |
| Ledger list | tabs সব · চলমান · জমা হয়েছে · না-আসা / ফেরত; row: patient, kind, gross, platform fee text ("−৳70 (১০%)" or "প্ল্যাটফর্ম ফি নেই"), net, state badge | ⋯ রোগী আসেননি · আমি যোগ দিতে পারিনি (ফেরত) (confirm) · টাকা ফেরত দিন (confirm) · ডেমো: ১৫ মিনিটে কেউ আসেনি |
| InfoButton "টাকা কীভাবে আসে?" | plain explanation of the pipeline | — |

## 3. User flows
**Normal online consult**
1. Booking paid → `consultations` row `PAID` with `platform_rate` snapshot and `booking_fee_*` snapshot on the appointment.
2. Visit → `IN_PROGRESS` → finish → `COMPLETED`.
3. Settlement job moves `COMPLETED` → `SETTLEMENT_PENDING` (after the refund/dispute hold) → `SETTLED` (net credited to doctor balance).
4. "টাকা তুলুন" → payout `requested` → finance pays → `paid`.
**Doctor no-show** ("আমি যোগ দিতে পারিনি" or detected by call logs)
5. Full refund of visit fee **and** any booker fee; consultation `DOCTOR_NO_SHOW`, `refund_state=REFUNDED`; patient chooses credit or original method (patient app); partner booking → refund row on that partner's statement. Counted for the no-show warning.
**Patient no-show**
6. "রোগী আসেননি" → `PATIENT_NO_SHOW`; doctor's policy applies (prototype: 50% kept, net = fee/2 × (1 − rate)).
**Auto-cancel**
7. Nobody joined within 15 min → cancelled + full refund (`CANCELLED`, refund to source; credit used goes back to credit).
**Plan upgrade**
8. Doctor confirms ডাক্তার প্রো (৳999/month from Admin settings) → subscription active → **new** bookings get commission 0%; old consults keep their snapshot.

## 4. Business rules
- **ONE platform fee per booking, never both sides** (Admin → বিলিং → "ফি ও প্ল্যান", `feeRule`):
  1. Launch offer active (`launch.on` and today ≤ `launch.until`) → nobody pays (reason `launch`).
  2. Listed fee ৳0 (free follow-up / free consult) → nothing (reason `free`).
  3. Booked doctor on **Free** → only the doctor pays commission `commission_pct` (default 10%) **from the payout**; the booker pays exactly the listed fee (reason `doctor`).
  4. Booked doctor on a paid plan (ডাক্তার প্রো / প্রোভাইডার প্লাস) and booker subscribed → nobody pays (reason `plan`).
  5. Doctor paid, booker = Starter pharmacy with free bookings left this month (`pharmacy_free_quota`, default 5) → ৳0, quota −1 (reason `quota`).
  6. Otherwise the booker pays a small fee: patient "সুবিধা ফি" `fee.patient` (৳20), pharmacy "প্ল্যাটফর্ম বুকিং ফি" `fee.pharmacy` (৳20), referring doctor/provider `fee.referrer` (৳20) (reason `charged`).
  Gateway charges are absorbed by the platform.
- The fee decision is **snapshotted at booking** on `appointments` (amount, reason, payer, plan, commission_rate, commission) and on `consultations.platform_rate`; later plan or settings changes never rewrite history.
- Commission applies only to `channel='platform'` (online money); chamber cash has no platform fee.
- Net = fee − round(fee × rate). Available to withdraw = Σ net of `SETTLED` + patient-no-show net − Σ payouts (requested + paid).
- Payout amount ≤ available; account must be verified to the doctor (name match / OTP); method bKash, Nagad, Bank.
- Refund rules (Admin settings `refund`): credit validity `credit_months` (6), refund time `refund_days` ("৩–৭ কর্মদিবস"), auto-cancel minutes (15), no-show warning threshold (2 per 30 days).
- Doctor no-show → full refund incl. the booker's fee; a quota booking is returned to the pharmacy's monthly counter.
- Patient credit exists **only from refunds** — no wallet top-up (BD e-money licensing). Doctors/pharmacies never hold patient money.
- Plans (prices from settings): ডাক্তার প্রো ৳999 ("অনলাইন কনসাল্টে ০% · রেফার করা বুকিংয়ে ফি নেই"), প্রোভাইডার প্লাস ৳299 ("রেফার করা বুকিংয়ে কোনো ফি নেই"). Plan change applies to new bookings only.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `consultations` | `id`, `appointment_id unique null`, `doctor_id`, `patient_id`, `kind enum(chamber,video,audio,review,second_opinion,followup)`, `fee`, `channel enum(cash,platform)`, `paid_by enum(patient,pharmacy,provider,doctor)`, `method`, `state`, `platform_rate decimal(5,4)`, `platform_fee` (computed at completion), `net_amount`, `on_account bool`, `refund_state`, `refund_to enum(credit,source,booker)`, `care_case_id`, `note`, `settled_at` | index `(doctor_id, state)`; never hard delete |
| `appointments` (fee snapshot) | `booking_fee_amount`, `booking_fee_label`, `booking_fee_reason enum(launch,free,doctor,plan,quota,charged)`, `booking_fee_payer`, `booking_fee_plan`, `booking_fee_booker_id`, `commission_rate`, `commission_amount`, `booking_fee_refunded bool` | |
| `payouts` | `id`, `doctor_id`, `amount`, `method enum(bKash,Nagad,Bank)`, `account_masked`, `account_ref` (encrypted), `status enum(requested,processing,paid,failed)`, `requested_at`, `paid_at`, `txn_ref` | |
| `doctor_ledger_entries` | `doctor_id`, `type enum(consult_net,no_show_net,payout,adjustment)`, `amount (+/−)`, `ref_type/ref_id`, `at` | append-only balance source |
| `subscriptions` | `subscriber_type enum(doctor,patient,pharmacy)`, `subscriber_id`, `plan_key (free,pro,plus,care,starter…)`, `price`, `status`, `starts_at`, `ends_at`, `payment_id` | one active per subscriber |
| `platform_fee_settings` | single row json: `commission_pct`, `fee{patient,pharmacy,referrer}`, `pharmacy_free_quota`, `prices{}`, `refund{credit_months,refund_days,auto_cancel_min,no_show_warn}`, `launch{on,until}` | + `fee_setting_logs (actor, changes json, at)` |
| `booking_quota_usage` | `month char(7)`, `booker_type`, `booker_id`, `used` | unique `(month, booker_type, booker_id)` — resets by month key |
| `doctor_no_show_warnings` | `doctor_id`, `count_30d`, `warned_at` | admin report |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/doctor/earnings?tab=` | — | `EarningsResource { stats{gross,second,platform_fee,refunds,cash,available,pending}, plan, no_shows_30d, rows[] }` | doctor (self) |
| POST | `/api/v1/doctor/payouts` | `PayoutRequest { amount, method, account }` | `PayoutResource` | doctor; amount ≤ available (FormRequest rule) |
| GET | `/api/v1/doctor/payouts` | — | `PayoutResource[]` | doctor |
| POST | `/api/v1/doctor/appointments/{id}/no-show` | `{ who: patient\|doctor }` | `ConsultationResource` | doctor |
| POST | `/api/v1/doctor/consultations/{id}/refund` | `{ reason }` | `ConsultationResource (REFUND_PENDING)` | doctor |
| GET | `/api/v1/plans?audience=doctor\|provider` | — | `[{ key, name, price, line, paid }]` | doctor |
| POST | `/api/v1/doctor/subscription` | `{ plan_key, payment_method }` | `SubscriptionResource` + payment intent | doctor |
| GET | `/api/v1/fees/preview?doctor_id=&booker_type=&booker_id=&fee=` | — | booking fee snapshot (same shape as stored) | any booker |

## 7. Backend responsibilities (not visible on screen)
- `PlatformFeeService::forBooking(doctor, bookerType, bookerId, fee)` — the ONLY implementation of the rule (patient app, Care Desk, provider/doctor referral, admin "উদাহরণ" panel all call it). Unit-test every reason branch.
- `BookingQuotaService::consume/restore` with row lock on `booking_quota_usage` (restore on doctor no-show / auto-cancel).
- `SettlementJob` (scheduler `consultations:settle` hourly, queue `payments`): `COMPLETED` older than hold window (e.g. 24 h, no open dispute) → compute `platform_fee`, `net_amount` → ledger entry → `SETTLED`.
- `NoShowService::handle(appointment, who, refundTo)` — one transaction: appointment `cancelled` + reason; consultation state; booking fee `refunded`; quota restore; refund split (credit used → back to credit; rest → credit or source per patient choice); `patient_credits`/`patient_refunds` rows for in-app patient bookings; partner statement `refund` row for partner bookings; care case back to `ai`/`awaiting_doctor` with timeline row.
- Refund to source via gateway refund API job (queue `payments`) → `patient_refunds.processing → done`.
- Scheduler `doctors:no-show-warn` daily: count `DOCTOR_NO_SHOW` in 30 days ≥ threshold and not warned in 30 days → admin report row + doctor notice; mark warned.
- Payout job: create gateway disbursement / bank file; idempotency key per payout.
- Events: `ConsultationSettled`, `PayoutRequested`, `PayoutPaid` (SMS), `DoctorNoShowRecorded` (patient: refund options), `SubscriptionActivated`.
- Audit: every money state change (actor, from→to), payout requests, plan changes, fee setting changes (`fee_setting_logs` + system audit).
- Money in integer taka; rounding `round()` half-up, same as prototype.

## 8. Integrations with other modules
- Consultations (state), Patient app (refund/credit choice, payments history), Partners (on-account bookings & partner refunds), Admin fees & plans, Pharmacy Care Desk (booking fees, quota), Finance reports (platform revenue).

## 9. Edge cases
- Plan changed between booking and visit → snapshot rate wins.
- Launch offer ends mid-day → decided by booking time.
- Payout requested then a consult is refunded → negative balance → next settlements net it; block payouts while balance < 0.
- Partial refunds (technical issue) → `REFUND_PENDING` with amount; admin approval for > fee.
- Doctor marks "আমি যোগ দিতে পারিনি" after auto-cancel already refunded → idempotent (no double refund).

## 10. Open questions
- Platform fee is labelled "নমুনা — চূড়ান্ত নয়" in CARE_BRIEF_2: final commission %, booker fee amounts and Starter free quota.
- Settlement hold window and payout schedule (on request vs weekly).
- Patient no-show policy: per-doctor setting vs platform default (prototype hard-codes 50%).
- Prototype's doctor-side "আমি যোগ দিতে পারিনি" always refunds as **credit**; owner rule says the patient chooses credit or original method — confirm the doctor action should leave the choice to the patient.
- Patient-prepaid **chamber** bookings (patient app) create no consultation row and finish as `channel=cash` in the prototype — real build must create a `platform` consultation for them.

## 11. Prototype reference
`src/portals/doctor/Earnings.jsx` (`Earnings`, `DoctorPlanCard`), `src/ui/PlanCard.jsx`; `src/mock/slices/fees.js` (`feeRule`, `bookingFeeFor`, `platformRateOf`, `plansFor`, `quotaOf`, `chargeQuota`, `DEFAULT_FEES`, `FEE_FIELDS`), `src/mock/slices/doctor.js` (`feeSplit`, `doctorPlanOf`, `doctorNoShows`, `doc_noShow`, `doc_setPlan`, `doc_setConsultState`, `doc_requestPayout`); `src/ui/AutoRunner.jsx`; seeds `consultSeed` (CN-0961/CN-0952 Dr. Farhana no-shows, CN-0985 patient no-show), `doc_plans` (d1 = pro), `doc_payouts` PO-71; tour id `doc-plan`.
