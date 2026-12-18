# পার্টনার ও বাকি — Booking accounts, credit limits, statements
**Portal:** Doctor (payer side also in Pharmacy "ডাক্তার হিসাব" and provider "ডাক্তার হিসাব / আমার দেনা") · **Menu:** পার্টনার ও বাকি (provider: ডাক্তার হিসাব); ওষুধ ও ফার্মেসি → ফার্মেসি ও বাকি · **Routes:** `/doctor/partners`, `/doctor/pharmacy` (network tab) · **Who:** physician, specialist (set terms, confirm payments); provider/pharmacy/referring doctor (payer: view statement, pay) · **Plan/add-on:** Free · **MVP phase:** 3

## 1. What it does
Decides **who pays for a doctor booking and when** (CARE_BRIEF_2 §A). Patients always pay at booking. A pharmacy, rural provider or another doctor normally pays at booking too ("আগে টাকা দিন"), but a doctor can let a **verified, connected** partner book "বাকিতে (হিসাবে)" — postpaid within a credit limit (সীমা ৳) settled weekly or monthly (শোধের সময়). Both sides see **one running statement** per doctor ↔ partner (date, patient, consult, fee, paid/due). The payer taps "শোধ করুন" (bKash/bank); the doctor confirms "পেয়েছি". Overdue or over-limit partners automatically fall back to prepay. Separately, the doctor can hold a **medicine-order credit** with pharmacies (orders placed for patients, "আমার বাকিতে") — a different ledger, never mixed with consult fees or medicine sales.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Tabs | আমার পার্টনার (পাবো) (n) · আমি যাদের দেব | switch |
| Partner row | name, type (ফার্মেসি / পল্লী চিকিৎসক / ডাক্তার), `AccountBadges` (বাকি চালু / আগে টাকা / overdue → blocked), `LimitBar` (due vs limit), pending confirm | settings / statement |
| Partner settings (FormPopover) | বাকিতে বুকিং চালু/বন্ধ, সীমা (৳), শোধের সময় (সাপ্তাহিক/মাসিক) — disabled with reason if not verified/connected | save |
| StatementDrawer (DetailDrawer) | running rows with balance; doctor side: "পেয়েছি" on sent payments + "নগদ/bKash পেয়েছি" record; payer side: "শোধ করুন"; "স্টেটমেন্ট ডাউনলোড" | confirm / pay |
| PayDueModal (Modal) | payer: amount (default due), method bKash/Bank | pay |
| PayerAccounts | payer's list of doctor accounts (pharmacy "ডাক্তার হিসাব", provider "আমার দেনা") | open statement |
| Booking terms (inside booking UIs) | "আগে টাকা দিন" vs "বাকিতে (হিসাবে) — সীমা ৳… · এখন বাকি ৳… · বুকিংয়ের পর ৳…" or the fallback reason | choose settle |
| Pharmacy credit (doctor `/doctor/pharmacy` network tab) | connected pharmacies, medicine-order credit due, "বাকি শোধ" FormPopover, "Connect" request | settle / connect |

## 3. User flows
**Set terms**
1. Partner relation exists (pharmacy booked before / provider connected) → doctor opens settings → turns on বাকি, limit ৳5,000, weekly.
2. If partner not verified (e.g. Lakeside Pharma "ড্রাগ লাইসেন্স যাচাই বাকি") → switch disabled: "ভেরিফায়েড ও কানেক্টেড না হলে বাকি চালু করা যায় না".
**Book on account (pharmacy Care Desk / provider / doctor referral)**
3. Booking UI calls `booking-terms` → mode `account` (within limit, nothing overdue) → booking confirmed immediately, consultation `PAID` with `on_account`, statement row `consult +fee` ("বাকিতে বুকিং").
4. If prepaid instead → two rows: `consult +fee` and `payment −fee` ("বুকিংয়ের সময় টাকা দেওয়া").
5. The partner collects from the patient themselves (pharmacy: POS service line "ডাক্তার ভিজিট ফি — Dr X"; provider: own chamber cash).
**Pay & confirm**
6. Payer "শোধ করুন" ৳1,600 bKash → row `payment −1600 status=sent` (counts at once as pending) → doctor "পেয়েছি" → `received`.
7. Doctor can also record cash received directly ("নগদ পেয়েছি") → `received` row.
**Overdue**
8. A consult unpaid after its cycle (7/30 days) → overdue → new bookings forced to prepay with message "পুরনো বাকি ৳… সময়মতো শোধ হয়নি (N দিন দেরি) — শোধ না করা পর্যন্ত এই বুকিং আগে টাকা দিয়ে।"; weekly SMS reminder to the partner.
**Refund**
9. Doctor no-show on a partner booking → `refund −fee` row on **that partner's** statement (never the patient's credit).

## 4. Business rules
- Booking rule (`bookingTerms`): patient → always prepay ("রোগীর বাকি নেই"). Partner → `account` only if relation exists, `connected`, `verified`, `credit` on, **no overdue**, and `due + fee ≤ limit`; otherwise `prepay` with the exact reason (`blocked: overdue|limit`).
- Statement balance = Σ amounts (consult +, payment/refund −). Payments linked to an appointment settle that consult first; general payments settle the **oldest** consults (FIFO). A consult is overdue when still unpaid after `created_at + cycle days`.
- `available = max(0, limit − due)`; `pending_confirm` = payments with status `sent`.
- New/unverified partners can never be put on credit; turning credit off makes all new bookings prepay immediately (existing due stays).
- Ledgers are **separate per relation**: Pharmacy↔Doctor, Doctor↔Doctor, Provider↔Doctor, Patient→Doctor (via platform), Platform fee. Never mixed with medicine sales or the pharmacy's own customer dues.
- The platform does not hold on-account money; it only records. Prepaid partner bookings are platform-collected like patient payments.
- Medicine-order credit (doctor ↔ pharmacy): only with a **connected** pharmacy that set a limit; the doctor's order with responsibility `doctor_credit` writes a `doctor_credit_entries +total`; settlements `−amount`. This is the doctor's debt to the pharmacy for medicines given to patients — doctors still never earn on medicines.
- Limits must be enforced on the server (prototype shows the doctor credit limit but does not block over-limit orders).

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `doctor_partners` | `id`, `doctor_id`, `partner_type enum(pharmacy,provider,doctor)`, `partner_id`, `verified bool` (derived from partner KYC, cached), `connected bool`, `credit_enabled bool`, `credit_limit`, `cycle enum(weekly,monthly)`, `since`, `note`, `prepay_notice_at` | unique `(doctor_id, partner_type, partner_id)` |
| `partner_account_entries` | `id`, `doctor_id`, `partner_type`, `partner_id`, `at`, `kind enum(consult,payment,refund)`, `appointment_id null`, `patient_id null`, `mode`, `amount (+owed/−paid)`, `method`, `status enum(sent,received)`, `received_at`, `note`, `created_by` | append-only; index `(doctor_id, partner_id, at)` |
| `doctor_pharmacy_connections` | `doctor_id`, `pharmacy_id`, `preferred bool`, `credit_limit`, `status enum(pending,active,rejected)` | pharmacy sets limit |
| `doctor_credit_entries` | `id`, `doctor_id`, `pharmacy_id`, `amount`, `type enum(order,settlement)`, `ref (order id / method)`, `at`, `note` | medicine-order credit |
| `appointments` | `booker_type`, `booker_id`, `settle enum(prepay,account)`, `paid_by` | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/doctor/partners?tab=receivable\|payable` | — | `PartnerAccountResource[] { partner, due, limit, available, overdue{amount,days}, pending_confirm, credit_on, cycle }` | doctor/provider |
| PUT | `/api/v1/doctor/partners/{partnerType}/{partnerId}` | `PartnerTermsRequest { credit_enabled, credit_limit, cycle }` | `PartnerAccountResource` | doctor; 422 if not verified+connected |
| GET | `/api/v1/accounts/{doctorId}/{partnerType}/{partnerId}/statement` | `?from&to&format=json\|pdf\|csv` | rows with running balance | doctor or that partner |
| POST | `/api/v1/accounts/{doctorId}/{partnerType}/{partnerId}/payments` | `{ amount, method }` | entry (`sent`) + payment intent | partner (payer) |
| POST | `/api/v1/accounts/entries/{entryId}/confirm` | — | entry (`received`) | doctor |
| POST | `/api/v1/accounts/{doctorId}/{partnerType}/{partnerId}/received` | `{ amount, method }` | entry (`received`) | doctor |
| GET | `/api/v1/booking-terms?doctor_id=&booker_type=&booker_id=&fee=` | — | `{ mode, reason, blocked?, account }` | booker |
| GET | `/api/v1/doctor/pharmacy-credit` | — | connections + balances | doctor |
| POST | `/api/v1/doctor/pharmacy-credit/{pharmacyId}/settle` | `{ amount, method }` | entry | doctor |
| POST | `/api/v1/doctor/pharmacy-connections` | `{ pharmacy_id }` | connection (`pending`) | doctor |

## 7. Backend responsibilities (not visible on screen)
- `BookingTermsService` (pure rule) + `PartnerAccountService` (balance, FIFO matching, overdue) — used by every booking endpoint; booking re-checks terms **inside the booking transaction** with a lock on the partner relation (two counter bookings at once cannot exceed the limit).
- Writes statement rows in the same transaction as the appointment/consultation (`consultRows`).
- Scheduler `partners:overdue-notice` daily (queue `notifications`): overdue > 0 and not noticed in 7 days → SMS "আসসালামু আলাইকুম, <doctor>-এর ৳… বাকি N দিন দেরি। শোধ না হওয়া পর্যন্ত নতুন বুকিং আগে টাকায় হবে।" → set `prepay_notice_at`; automation log.
- Payer payment via gateway → webhook marks payment confirmed for the payer; doctor confirmation still required for bank/cash.
- Statement PDF/CSV export job.
- Events: `PartnerTermsChanged`, `PartnerPaymentSent` (doctor push "৳… পাঠিয়েছে — পেয়েছি দিন"), `PartnerPaymentConfirmed`, `PartnerOverdue`.
- Audit: terms changes (limit, cycle, on/off), payment confirmations, manual received entries.

## 8. Integrations with other modules
- Pharmacy Care Desk & POS (counter-collected fee line, "ডাক্তার হিসাব" payer view, Finance income separation), provider booking (specialists-referral.md), Earnings (on-account consults settle when the partner pays?), Admin verification (partner `verified`).

## 9. Edge cases
- Partner pays more than due → negative balance = advance; applied to next consults.
- Payment `sent` but never confirmed → stays pending; admin dispute after N days.
- Doctor turns credit off while bookings in progress → existing on-account bookings unaffected.
- Partner verification revoked → credit auto-off, notice to both.
- Refund on a prepaid partner booking → refund row; money back to partner's method.

## 10. Open questions
- When does the doctor's earnings recognise an on-account consult: at completion (receivable) or when the partner pays?
- Should the platform charge its booking fee/commission on on-account bookings at booking time or at settlement?
- Dispute process when "পেয়েছি" is never pressed.
- Two credit ledgers (consult `doctor_partners` vs medicine `doctor_pharmacy_connections`) — merge UI for pharmacies that are both?

## 11. Prototype reference
`src/portals/doctor/Partners.jsx`, `src/ui/BookingAccount.jsx` (`AccountBadges`, `LimitBar`, `StatementDrawer`, `PayDueModal`, `PayerAccounts`), `src/portals/doctor/Pharmacy.jsx` (network/credit tab); `src/mock/slices/doctor.js` (`CYCLE`, `partnerAccount`, `bookingTerms`, `consultRows`, `doc_setPartner`, `doc_partnerPay`, `doc_partnerReceived`, `doc_orderForPatient`, `doc_settleCredit`, `doc_connectPharmacy`); seeds `doc_partners` PR-1…PR-6, `accountSeed` AR-101…AR-133 (Shifa ↔ Dr. Mahmudul ৳1,600 due, now monthly / সীমা ছাড়া via agreement; Lakeside prepaid/not verified; provider p1 overdue → blocked; Shifa ↔ Dr. Nusrat ৳800 unpaid > 30 days), `doc_connections`, `doc_credit`.

**Agreements (growth-marketplace §1) — on top of this module:** every partner card (doctor side) and doctor card (payer side "ডাক্তার হিসাব") has an agreement block (`src/ui/PartnerAgreement.jsx`): status, terms, partner rates, pending proposal with one-tap "গ্রহণ করুন", "চুক্তি দেখুন" (DetailDrawer with version history), "বদলের প্রস্তাব দিন" (FormDrawer), "কথা বলুন" (partner chat Drawer). An accepted agreement writes its terms into `doc_partners` (`credit`, `unlimited`, `limit`, `cycle`, `paused`); when one is in force, the "বাকি সেটিং" popover is hidden for that partner. New rules in `partnerAccount` / `bookingTerms`: `unlimited` ("সীমা ছাড়া") → on account without a limit check or overdue auto-block; `old30` = consults unpaid > 30 days → red alert on both sides + doctor "বাকি থামান" (sets `paused` → next booking prepay, reason "বাকি থামিয়ে রেখেছেন"). Partner rate: `partnerFee()` gives the doctor fee a partner's patients see (Care Desk booking, doctor → doctor booking, statement "পরের বুকিং"). Data: `gr_agreements`, `gr_chats` in `src/mock/slices/growth.js`; seeds AG-1…AG-4.
