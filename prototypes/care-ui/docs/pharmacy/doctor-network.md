# ডাক্তার নেটওয়ার্ক / Doctor Network (connected doctors, booking accounts, statements)
**Portal:** Pharmacy · **Menu:** নেটওয়ার্ক ও অর্ডার → ডাক্তার নেটওয়ার্ক · **Routes:** `/pharmacy/doctors` (`?tab=serial|doctors|requests|account|orders|billing`) · **Who:** MGMT only (menu `roles: MGMT`); chamber serial desk also usable by pharmacist/cashier (open question) · **Plan/add-on:** **Pro** · **MVP phase:** 3 (chamber serial = 2)

## 1. What it does
Manages the pharmacy's relationships with doctors: connection requests both ways and invites (name, mobile, BMDC); the **chamber serial** for doctors sitting at the shop's chamber (walk-in serials, "পরের জনকে ডাকুন", visit fee taken / later); **doctor booking accounts** — when the pharmacy books an online doctor for a counter patient it pays the doctor either at booking or **on account (বাকিতে)** within a credit limit the doctor sets, on a weekly/monthly cycle; a running **statement** both sides read the same way ("শোধ করুন" on our side, "পেয়েছি" on the doctor's); doctor medicine orders for the chamber supplied on credit with a doctor credit ledger; and old pharmacy-paid consult bills. Doctors never earn on medicine sales; the pharmacy's own "পরামর্শ সেবা ফি" income is shown separately.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Header stats | যুক্ত ডাক্তার · আজ সিরিয়াল · ডাক্তারকে দেবো (Σ account dues + old unpaid bills hint) | ডাক্তারকে আমন্ত্রণ (FormPopover) |
| চেম্বার সিরিয়াল | doctor, chamber days/time, fee; now / waiting / done tiles; serial list with time, phone, ফি দেওয়া / ফি বাকি | সরাসরি আসা রোগী (FormDrawer) · পরের জনকে ডাকুন · ডাকুন · শেষ · ফি নেওয়া হয়েছে |
| ডাক্তার | connected doctor cards: degrees, BMDC, verified, chambers (ours highlighted), available now / next slot, since | আজকের সিরিয়াল · কেয়ার ডেস্ক থেকে রেফার |
| অনুরোধ | pending incoming (doctor wants to connect) / outgoing | গ্রহণ · বাতিল |
| ডাক্তারের হিসাব (`PayerAccounts`) | one card per doctor account: AccountBadges (বাকি চালু / আগে টাকা / overdue blocked), LimitBar (due vs limit), cycle | স্টেটমেন্ট (DetailDrawer) · শোধ করুন (Modal) |
| `CareFeeIncomeCard` | pharmacy "সেবা ফি" income this period, waived count/amount | — |
| অর্ডার ও বাকি | doctor orders (pending/supplied) with lines; doctor credit balances | সাপ্লাই দিন · টাকা পেয়েছি |
| কনসাল্ট বিল | legacy pharmacy-paid consult bills (paid/unpaid) | ডাক্তারকে ফি দিন |

## 3. User flows
1. **Connect**: Dr. Shirin (ENT) sends a request → অনুরোধ → গ্রহণ → connected (appears first in Care Desk booking for her specialty after preferred doctors). Or owner invites by mobile + BMDC → SMS → doctor joins → connected.
2. **Chamber evening**: patient walks in → সরাসরি আসা রোগী → mobile finds registered patient (or name + age) → fee now/later → serial #4 → "পরের জনকে ডাকুন" marks current done and calls next ("সিরিয়াল ৪ — … ভেতরে যান").
3. **Booking on account**: Care Desk books Dr. Mahmudul video ৳700, pharmacy pays → `bookingTerms` says account allowed (limit ৳5,000, due ৳1,600, weekly) → statement row `consult +700` → week ends → owner opens ডাক্তারের হিসাব → স্টেটমেন্ট → শোধ করুন ৳2,300 bKash → row `payment −2,300 status sent` → doctor taps "পেয়েছি" → `received`.
4. **Fallback**: overdue unpaid consult older than the cycle or limit exceeded → booking shows "আগে টাকা দিন" with the reason; pay first.
5. **Doctor order**: doctor asks for chamber supplies (DO-21: 1 Box Napa, 1 Box Orsaline) → "সাপ্লাই দিন" (stock FEFO out, amount at MRP) → doctor credit +amount → doctor pays cash → "টাকা পেয়েছি".

## 4. Business rules
- Connection is mutual: `pending` (incoming/outgoing) → `connected` | `declined`. Only verified doctors (BMDC verified) can be connected for bookings; providers (পল্লী চিকিৎসক) can connect but never appear as prescribers.
- Doctor ranking in pharmacy booking: preferred → connected → others; fees are the doctor's published fees (no bidding).
- **Booking terms** (owner decision, CARE_BRIEF_2 §A): pharmacy → doctor default **pay at booking**; **on account** only if the doctor enabled credit for this partner AND partner is verified + connected AND `due + fee ≤ limit` AND nothing overdue (an unpaid consult older than cycle days: weekly 7 / monthly 30). Otherwise `prepay` with a clear reason. Patients are never on credit.
- Statement = one running ledger per (doctor, partner): `consult +fee`, `payment −amount` (`sent` by payer → `received` when doctor confirms), `refund −fee` (doctor no-show / auto-cancel). Payments for a booking settle that booking first; general payments settle the oldest consults (FIFO) — used for overdue calculation. Balance = Σ amounts; `available = limit − due`.
- Ledgers are kept separate per relation (Pharmacy↔Doctor, Doctor↔Doctor, Patient→Doctor via platform, Platform fee) and never mixed with medicine sales or the pharmacy's সেবা ফি.
- Platform fee: ONE per booking (fees.js): Free doctor → commission % from the doctor's payout; Pro doctor + Starter pharmacy → small pharmacy booking fee after the monthly free quota (default 5 free/month); Pro/Enterprise pharmacy → none; launch offer → ৳0. Snapshotted on the booking.
- Doctor no-show / nobody joined in `autoCancelMin` (15) → full refund to the booker's statement (pharmacy), free-quota booking returned.
- Chamber serial: serial = order of the day's appointments for that chamber; walk-in uses `bookAppointment(mode chamber, bookedBy pharmacy)`; visit fee collected at counter is the doctor's money (cash held for doctor) — record in the doctor credit ledger or POS service line, not sales.
- Doctor orders: supplied only from sellable stock (check under lock), priced at MRP (or doctor discount setting), FEFO out (`doctor_order` movement), amount to doctor credit ledger; Rx-only/controlled items need the doctor's BMDC as prescriber and a register row.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `doctor_pharmacy_links` | `id`, `pharmacy_id`, `doctor_id` null, `external_name`, `external_phone`, `external_bmdc`, `status` (pending/connected/declined), `direction` (incoming/outgoing), `is_preferred`, `chamber_id` null, `note`, `since`, `at` | one row per pair; merges prototype `pc_doctorLinks` + `doc_connections.preferred` |
| `booking_partners` | `id`, `doctor_id`, `partner_type` (pharmacy/provider/doctor), `partner_id`, `verified`, `connected`, `credit_enabled`, `credit_limit`, `cycle` (weekly/monthly), `since`, `note`, `prepay_notice_at` | doctor-owned settings (doctor portal "পার্টনার ও বাকি") |
| `partner_account_entries` | `id`, `doctor_id`, `partner_type`, `partner_id`, `at`, `kind` (consult/payment/refund/correction), `amount` signed, `appointment_id` null, `patient_id` null, `mode`, `method`, `status` (sent/received), `received_at`, `note` | both sides read; index `(doctor_id, partner_id, at)` |
| `appointments` | `id`, `doctor_id`, `patient_id`, `mode` (chamber/video/audio/review), `chamber_id`, `scheduled_at`, `serial_no`, `status`, `fee`, `paid`, `paid_by` (patient/pharmacy), `paid_via`, `booker_type`, `booker_id`, `settle` (prepay/account), `booked_by_pharmacy_id`, `join` (shop/sms), `care_case_id`, `booking_fee` json snapshot, `auto_cancel` | owned by doctor module |
| `consultations` | `id`, `appointment_id`, `state` (AWAITING_PAYMENT/PAID/IN_PROGRESS/COMPLETED/DOCTOR_NO_SHOW/PATIENT_NO_SHOW/CANCELLED/SETTLED), `platform_rate`, `on_account` | doctor module |
| `doctor_orders` | `id`, `pharmacy_id`, `doctor_id`, `number` (DO-21), `status` (pending/supplied/cancelled), `amount`, `note`, `at`, `supplied_at` | |
| `doctor_order_lines` | `doctor_order_id`, `pharmacy_medicine_id`, `unit_code`, `qty`, `base_qty`, `rate_per_base` | |
| `doctor_credit_entries` | `id`, `pharmacy_id`, `doctor_id`, `at`, `kind` (order/chamber_rent/payment/visit_fee_held/correction), `amount` signed, `ref`, `text` | pharmacy ↔ doctor goods/rent ledger (not consults) |
| `booking_fee_usage` | `booker_id`, `month`, `used` | free quota (prototype `fee_usage`) |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/pharmacy/doctor-links` | `status` | list with doctor card | `doctors.view` (MGMT) |
| POST | `/api/v1/pharmacy/doctor-links/invite` | `name`, `phone`, `bmdc` | link (pending outgoing) | `doctors.manage` — `pcInviteDoctor` |
| POST | `/api/v1/pharmacy/doctor-links/{id}/accept` · `/decline` | — | link | `doctors.manage` — `pcSetDoctorLink` |
| GET | `/api/v1/pharmacy/chamber/{chamberId}/serial` | `date` | appointments with serial | `chamber.desk` |
| POST | `/api/v1/pharmacy/chamber/{chamberId}/walk-in` | `phone`, `name?`, `age?`, `paid` | appointment | `chamber.desk` — `pcAddPatient` + `bookAppointment` |
| POST | `/api/v1/pharmacy/appointments/{id}/status` | `status` (in/done) | appointment | `chamber.desk` — `setAppointmentStatus` |
| POST | `/api/v1/pharmacy/appointments/{id}/fee-collected` | `via` (Cash/bKash/POS) | appointment | `chamber.desk` — `pcMarkApptPaid` |
| GET | `/api/v1/pharmacy/doctor-accounts` | — | `[{ doctor, due, limit, available, cycle, credit_on, overdue{amount, days}, pending_confirm }]` | `doctors.view` — `partnerAccount` |
| GET | `/api/v1/pharmacy/doctor-accounts/{doctorId}/statement` | `from`, `to` | rows with running balance; PDF via `?format=pdf` | `doctors.view` |
| POST | `/api/v1/pharmacy/doctor-accounts/{doctorId}/pay` | `amount`, `method` (bKash/bank) | entry (`sent`) | `doctors.pay` (owner/accountant) — `doc_partnerPay` |
| GET | `/api/v1/pharmacy/doctor-accounts/{doctorId}/booking-terms` | `fee` | `{ mode: account|prepay, reason, blocked }` | `care.book` — `bookingTerms` |
| GET | `/api/v1/pharmacy/doctor-orders` | `status` | list | `doctors.view` |
| POST | `/api/v1/pharmacy/doctor-orders/{id}/supply` | idempotency key | order + movements | `doctors.manage` — `pcSupplyDoctorOrder` |
| POST | `/api/v1/pharmacy/doctors/{doctorId}/credit-payments` | `amount`, `method` | entry | `doctors.manage` — `pcDoctorPayment` |
| GET | `/api/v1/pharmacy/consult-bills` · POST `/{id}/pay` | — | legacy bills | `doctors.pay` — `pcPayConsultBill` |
| (doctor portal) POST | `/api/v1/doctor/partners/{partnerId}` | `credit_enabled`, `limit`, `cycle` | partner | doctor — `doc_setPartner` |
| (doctor portal) POST | `/api/v1/doctor/partners/{partnerId}/received` | `entry_id` or `amount, method` | entry | doctor — `doc_partnerReceived` |

## 7. Backend responsibilities (not visible on screen)
- `BookingTermsService::for(doctor, bookerType, bookerId, fee)` — single implementation of the account/prepay rule (used by pharmacy Care Desk, provider and doctor referrals); `PartnerAccountService` computes balance, FIFO overdue, available credit (SQL window functions; cached per pair, busted on new entry).
- Writes to `partner_account_entries` happen only in: booking (consult row, + payment row when prepaid), counter-collected prepay fee (`pcMarkApptPaid` → payment row), payer pay (`sent`), doctor confirm (`received`), refunds (no-show/auto-cancel), corrections (admin). Each in a transaction with a lock on the pair's latest row to keep running balances consistent.
- `doc_setPartner` validation: credit cannot be enabled unless partner verified + connected; limit ≥ 0.
- Scheduler: `bookings:auto-cancel` every minute → online appointment with nobody joined `autoCancelMin` after start → cancel + full refund to booker statement (queue `default`); `partner-accounts:overdue-notice` weekly Sat 10:00 → polite SMS to partners with overdue balance (once a week, `prepay_notice_at`); `partner-accounts:cycle-statement` weekly/monthly → statement PDF to both sides; `doctors:no-show-warn` monthly → admin warning when no-shows ≥ threshold; `booking-fee-quota:reset` (implicit by month key).
- Events: `DoctorLinkRequested/Accepted`; `PartnerPaymentSent` → doctor push "শোধ এসেছে — নিশ্চিত করুন"; `PartnerPaymentReceived` → pharmacy; `BookingAutoCancelled` → pharmacy + patient SMS; `DoctorOrderSupplied` → doctor.
- Policies: `DoctorLinkPolicy`, `PartnerAccountPolicy` (pharmacy reads only accounts where it is the partner; doctor reads its own), `DoctorOrderPolicy`.
- Audit: link changes, payments sent/confirmed, credit settings (doctor side), order supply, fee collected.

## 8. Integrations with other modules
- Care Desk (booking, terms, fee breakdown, counter-collected visit fee → POS service line → `pcMarkApptPaid`), Doctor portal (partners & credit, statements, consult workspace, Rx issue → Rx Inbox/Care Desk), Finance (payments out to doctors, সেবা ফি income, held visit-fee cash), POS (service lines), Stock (doctor order out), Admin fees (platform fee rules, quota, auto-cancel minutes).

## 9. Edge cases
- Payment sent but doctor never confirms → shows "নিশ্চিত করা বাকি ৳…" (`pending_confirm`); counts toward due reduction for overdue? (MVP: counts only when received.)
- Doctor disables credit while a booking is on account → existing rows stay; new bookings prepay.
- Refund on a prepaid booking where the pharmacy collected from the patient at counter → pharmacy refunds the patient (POS return of the service line).
- Doctor leaves the platform → account frozen; balance settlement off-platform recorded as correction.
- Chamber walk-in without phone → patient created with name+age only.

## 10. Open questions
- Should payments marked `sent` count as paid for the limit before the doctor confirms?
- Chamber rent / doctor medicine credit — keep inside this module or move to Finance "পাওনা-দেনা"?
- Who may run the chamber serial desk (cashier/pharmacist) given the menu is MGMT-only?
- Platform fee numbers are labelled "নমুনা — চূড়ান্ত নয়" in CARE_BRIEF_2 but fees.js already implements a full rule — confirm final rule.

## 11. Prototype reference
- Screens: `src/portals/pharmacy/DoctorNetwork.jsx` (`ChamberSerial`, `WalkInSheet`, `Requests`, `OrdersCredit`, `Billing`, `InvitePopover`), `src/ui/BookingAccount.jsx` (`PayerAccounts`, `StatementDrawer`, `PayDueModal`, `AccountBadges`, `LimitBar`), `care/ServiceFee.jsx` (`CareFeeIncomeCard`).
- Logic: `src/mock/slices/doctor.js` (`partnerAccount`, `bookingTerms`, `consultRows`, `CYCLE`, `doc_setPartner`, `doc_partnerPay`, `doc_partnerReceived`, `doc_noShow`, `doc_bookSpecialist`), `src/mock/slices/fees.js` (`feeRule`, `bookingFeeFor`, `quotaOf`, `chargeQuota`), `src/ui/AutoRunner.jsx` (auto-cancel, overdue notices).
- Pharmacy actions: `pcSetDoctorLink`, `pcInviteDoctor`, `pcMarkApptPaid`, `pcSupplyDoctorOrder`, `pcDoctorPayment`, `pcAddConsultBill`, `pcPayConsultBill` (pharmacyCare); `bookAppointment`, `setAppointmentStatus` (shared).
- State: `pc_doctorLinks` (DL-1…5), `doc_connections`, `doc_partners` (PR-1 Shifa ↔ Dr. Mahmudul credit ৳5,000 weekly), `doc_accountRows`, `pc_doctorOrders` (DO-21, DO-18), `pc_doctorCredit`, `pc_consultBills`, `appointments` (AP-901…910), `fee_usage` (shifa 2/5).
- Prototype gaps: the same pharmacy↔doctor relation is stored in five places (`pc_doctorLinks`, `doc_connections` + `creditLimit`, `doc_partners`, `pc_doctorCredit`, `stk_doctorCredit`, plus `pc_consultBills`); chamber serial is hard-coded to doctor `d1` / chamber `c1`.
