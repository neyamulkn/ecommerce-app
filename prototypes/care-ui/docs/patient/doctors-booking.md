# ডাক্তার দেখান — Doctor search, booking, payment, refund / credit choice, fee breakdown
**Portal:** Patient · **Menu:** ডাক্তার ও AI (tabs খুঁজুন · এখনই · AI · সিরিয়াল) · **Routes:** `/patient/doctors?tab=find|now|ai|appts` · **Who:** patient / guardian · **Plan/add-on:** Free (সুবিধা ফি on Pro doctors), Plus/Care (no সুবিধা ফি) · **MVP phase:** 2

## 1. What it does
Find a verified doctor (specialty, fee band, "● এখন অনলাইনে", language), see the profile (BMDC, experience, chambers & times, published fees), and book: who for → mode (চেম্বার / ভিডিও / শুধু অডিও / লিখিত (কেস রিভিউ)) → time (now ~10 min, first slot, or pick a day/slot) → **pay first** (bKash / Nagad / card; refund credit used first) → booked. The follow-up fee rule is applied automatically (free follow-up / follow-up fee). The **same `FeeBreakdown`** shows ডাক্তারের ফি + সুবিধা ফি = মোট, and any ৳0 explains why. If the doctor does not join, the patient chooses **"পরের বুকিংয়ে ব্যবহার করুন"** (instant credit, any doctor, 6 months) or **"টাকা ফেরত নিন"** (only to the original method, ৩–৭ কর্মদিবস). A recent AI case travels with the booking. Providers (পল্লী চিকিৎসক) are never listed.

### Same booking rules as the pharmacy and the doctor (2026-11-14)
One engine (`src/lib/booking.js` + `src/ui/WhenPicker.jsx`) for every booker, so a time taken anywhere is crossed out everywhere and serial numbers never repeat:
- **কবে, কখন:** only the days the doctor sits **in that place** (chamber vs Online), up to the doctor's "কত দিন আগে থেকে" limit; each day shows "৭ খালি" / "২০ সিরিয়াল" / ভর্তি / ছুটি; booked times crossed out; chamber = **সিরিয়াল number** (no fake clock time), online = exact time; ⚡ এখনই when the doctor is online now. If a doctor has 2+ chambers the patient picks the place first.
- **"আপনার সময়"** shown big at the top (e.g. "আজ বিকাল ৫:০০", "সন্ধ্যা ৬:০০ থেকে · আপনার সিরিয়াল ৫") — the first sensible time is already picked, so most patients just pay.
- **Automation for non-tech patients:** (1) doctor cards and the AI doctor list show the real next free time ("পরবর্তী খালি: কাল রাত ৮:০০"), sorted by it; (2) when the chosen doctor is not free today, up to 2 doctors of the same department who are free sooner are offered — one tap switches the doctor (`pt-book-sooner`); (3) on pay the time is re-checked — if someone just took it, the next free time is picked and the patient is told.
- **আমার সিরিয়াল → বদল / বাতিল** (`src/ui/ChangeBooking.jsx`, `by="patient"`): the doctor's rule in one line (free window / late cut %), সময় বদল with the same picker (free, up to Admin's max moves), বাতিল with one-tap reason and **where the money goes**: "bKash-এ টাকা ফেরত (৩–৭ কর্মদিবস)" or "পরের বুকিংয়ে ব্যবহার করব (সাথে সাথে)"; credit used on the booking always comes back as credit; the সুবিধা ফি is refunded inside the free window. `appt_cancel(..., { by: 'patient', refundTo })` writes `pat_refunds` / `pat_credits`.
- Bookings made at a pharmacy counter show "ফার্মেসি থেকে বুক করা — বদল/বাতিল ফার্মেসিতে বলুন" (the shop took the money; its ডাক্তার ফি খাতা must stay right).
- "আপনার আগে N জন" now counts the same chamber and same local day only.

### Doctors in many places, and doctors who don't see patients online (2026-11-14)
- One doctor can sit in **several places**: own chamber (no `pharmacyId` — the doctor or assistant runs the line from Doctor → সারি), one or more pharmacy chambers (the shop runs line + fees), and **Online**. Each place has its own days, সময় ধরে/সিরিয়াল and limit (Doctor → সময় ও ফি).
- **Online is optional.** Doctor → সময় ও ফি → “অনলাইনেও রোগী দেখি” (`doctor.onlineOff`; turning on the first time adds an Online place, evenings, to edit). `lib/booking.js onlineChamber()` returns null when off, `takesOnline(doc)`.
- Such a doctor is **never hidden**: cards show “চেম্বার ৳৬০০ · **শুধু চেম্বারে** · পরবর্তী খালি: কাল বিকাল ৫:০০ · Shifa Pharmacy Chamber” (`nextVisit`); filter “কোথায় দেখাবেন: অনলাইনে / চেম্বারে গিয়ে”; not in “এখনই ডাক্তার”.
- **AI doctor list:** all doctors of the department; online ones first by time, then chamber-only ones with “অনলাইনে দেখেন না — চেম্বারে গিয়ে দেখাতে হবে · পরের দিন … · place” and the chamber fee.
- **Booking sheet** for such a doctor (also when opened from the AI's online list): title “চেম্বারে সিরিয়াল নিন”, amber line “এই ডাক্তার অনলাইনে রোগী দেখেন না। চেম্বারে গিয়ে দেখাতে হবে — কোথায় যাবেন বাছুন”, mode buttons hidden, **কোন চেম্বারে?** with each place's days (the place with the soonest free day is pre-picked, `firstChamber`), and “চেম্বারে যেতে না পারলে — এই ডাক্তাররা অনলাইনে দেখেন” (same department, one tap).
- Demo doctor (নমুনা): **Dr. Shahidul Islam** (d5, Medicine) — Islam Clinic (own), Shifa (রবি/মঙ্গল/বৃহঃ), Care Point (শনি/সোম), no online.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| খুঁজুন | search, `FilterPopover` (specialty, ফি ≤৫০০ / ৫০১–৮০০ / ৮০০+, সময় "এখন অনলাইনে", ভাষা), count "N জন ডাক্তার", `DoctorCard` | open profile |
| এখনই | doctors with Available Now | "এখনই ডাক্তার দেখান" |
| Profile PtDetailDrawer | BMDC ✓, degrees, experience, chambers & time, fees table, recommendations (community stats) | "সিরিয়াল নিন" |
| BookSheet (PtModal) | কার জন্য (MemberPicker), AI case note ("আপনার AI চেকের উত্তর ও সারাংশ (CC-…) ডাক্তারের কাছে যাবে"), mode grid with fee per mode, chamber address, quick/pick time, 7-day strip + slot grid (booked struck-through), follow-up rule banner, `FeeBreakdown`, credit note, fixed-fee note | "টাকা দিতে যান · ৳N" or "ফ্রি ফলো-আপ বুক করুন · ৳০" |
| PaySheet (PtModal, replaces BookSheet — no stacking) | bKash number / Nagad / card; credit applied first; note line | pay |
| সিরিয়াল | upcoming (serials ahead "আপনার আগে N জন"), past, join room | join / cancel |
| Video room (demo) | waiting "ডাক্তার শীঘ্রই যুক্ত হবেন…" | end; demo: ডাক্তার যোগ দেননি / অটো-বাতিল |
| Refund choice Modal "ডাক্তার যোগ দেননি" | two big buttons credit vs refund-to-source with masked account | choose |
| Credits & refunds card | live credits (amount, expiry), "টাকা ফেরত নিন" on a credit (confirm), refunds in progress | withdraw |

## 3. User flows
1. Search "শিশু" → Dr. Nusrat (BMDC A-38817, video ৳800) → profile → "সিরিয়াল নিন".
2. BookSheet: for Ayaan, ভিডিও, "প্রথম স্লট · 8:00 PM"; fee rule `new` → ৳800; Dr. Nusrat is Free → সুবিধা ফি ৳0 note "আপনার কোনো ফি নেই" (doctor pays commission); total ৳800.
3. "টাকা দিতে যান" → PaySheet → bKash 01644… → gateway success → server books: appointment `confirmed`, consultation `PAID`, booking fee snapshot, payment row, case linked (status `doctor`, timeline "Dr. Nusrat Jahan বুক — ভিডিও … · AI সারাংশ ডাক্তারের কাছে").
4. Booking a Pro doctor (Dr. Mahmudul) as a Free patient → সুবিধা ফি ৳20 + upsell "Plus নিলে এই ফি লাগবে না" (link to Me).
5. Credit ৳500 available → PaySheet deducts ৳500 first; pays the rest by bKash; credit rows marked used (oldest first; partial split).
6. Doctor never joins → (a) auto-cancel after 15 min → full refund to source automatically; or (b) patient taps "ডাক্তার যোগ দেননি" → choice modal → credit (instant, `available`, expires in 6 months) or refund (`processing`, ৩–৭ কর্মদিবস, only to the same bKash/Nagad number or card).
7. Later "টাকা ফেরত নিন" on a credit → whole credit goes to its original method (`withdrawn` + refund `processing`).
8. Free follow-up within window → total ৳0 → "ফ্রি ফলো-আপ বুক করুন" (no payment step).

## 4. Business rules
- Marketplace = `type in (physician, specialist)` **and verified** and listed; providers never shown (prototype filters only by type).
- **Patients always pay at booking**; money is held by the platform until the visit is completed; patients are never on credit ("রোগীর বাকি নেই"). **No wallet top-up**; credit only from refunds.
- Fees are fixed/published — "ফি নির্দিষ্ট — দরকষাকষি নেই".
- Fee rule (`FeeRuleService`): free follow-up window → ৳0; ≤30 days → follow-up fee; else regular fee for the mode (audio uses video fee).
- Booking fee = the ONE platform fee rule (`PlatformFeeService`, see doctor/earnings-plans.md): Free doctor → patient pays only the listed fee; Pro doctor → Free patient pays সুবিধা ফি (৳20), Plus/Care ৳0 (`plan`), launch offer ৳0 (`launch`). Breakdown always explains ৳0 lines.
- Refund (doctor no-show / nobody joined in 15 min): **full** = visit fee + সুবিধা ফি. Credit used on the booking always returns as credit. Patient chooses credit vs source for the rest; source refund only to the original method/account ("অন্য নম্বরে ফেরত দেওয়া যায় না").
- Patient no-show → the doctor's policy (prototype: 50% charged), no refund of the kept part.
- Credit: usable with any doctor, oldest first, expires after `credit_months` (6); reminder 7 days before expiry; withdrawable to origin.
- Slot must still be free at payment time (server lock); "now" bookings require the doctor still `available_now`.
- Chamber booking from the app is also prepaid; it must create a `platform` consultation (not chamber cash) — see Open questions.
- Linking an AI case: explicit `care_case_id`, or the patient's open case from the last 24 h — subject to the `ai_summary` consent.
- Only the doctor (or the platform on timeout) can mark the consult done; the patient leaving the room is not "done".

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `appointments` | `booker_type='patient'`, `booker_id` (account owner patient), `patient_id` (member), `mode`, `scheduled_at`, `fee`, `fee_rule`, `paid`, `payment_method`, `pay_account_masked`, `credit_used`, `care_case_id`, `auto_cancel`, booking fee snapshot columns | see doctor docs |
| `consultations` | `paid_by='patient'`, `method`, `state`, `platform_rate` | |
| `payments` | `id`, `payer_user_id`, `patient_id`, `purpose enum(consult,lab,order,membership)`, `ref_type/ref_id`, `amount`, `method enum(bKash,Nagad,Card,COD,credit)`, `gateway_txn_id`, `status enum(pending,paid,failed,refunded)`, `description`, `at` | prototype `pat_payments` |
| `patient_credits` | `id`, `patient_id` (owner), `amount`, `source='refund'`, `ref_appointment_id`, `origin_method`, `origin_account_masked`, `expires_at`, `status enum(available,used,withdrawn,expired)`, `used_for_ref`, `used_at`, `reminded_at` | never created by top-up |
| `patient_refunds` | `id`, `patient_id`, `amount`, `method`, `account_masked`, `status enum(processing,done,failed)`, `ref`, `for_text`, `gateway_refund_id`, `at`, `done_at` | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/patient/doctors?specialty=&fee=&now=&lang=&q=` | — | `DoctorCardResource[]` | patient |
| GET | `/api/v1/patient/doctors/{id}` | — | `PublicDoctorResource` + rec stats | patient |
| GET | `/api/v1/doctors/{id}/slots?date=` | — | slots | patient |
| POST | `/api/v1/patient/bookings/quote` | `{ doctor_id, for, mode }` | `{ fee, rule, rule_label, booking_fee{amount,label,note,reason,upsell}, total, credit_available }` | `actFor` |
| POST | `/api/v1/patient/bookings` | `PatientBookingRequest { doctor_id, for, mode, slot\|now\|first, care_case_id?, use_credit: bool, payment: { method, account? } }` | `{ appointment, payment_intent? }` (pending until gateway callback) | `actFor` |
| POST | `/api/v1/payments/{gateway}/callback` | gateway payload | 204 | signed |
| GET | `/api/v1/patient/appointments?for=` | — | upcoming/past with `ahead_count` | `actFor` |
| POST | `/api/v1/patient/appointments/{id}/doctor-no-show` | `{ refund_to: credit\|source }` | `{ appointment, credit?, refund? }` | owner; only after slot + grace and no doctor join recorded |
| POST | `/api/v1/patient/appointments/{id}/cancel` | — | appointment (+ refund per cancellation policy) | owner |
| GET | `/api/v1/patient/credits` | — | credits + refunds | self |
| POST | `/api/v1/patient/credits/{id}/withdraw` | — | refund (`processing`) | self |

## 7. Backend responsibilities (not visible on screen)
- `PatientBookingService::book` — two-phase: create `pending` appointment + payment intent; on gateway success (callback, idempotent) in a **transaction**: lock slot, re-validate fee/booking fee, consume credit (oldest first, split rows), mark appointment `confirmed` + `paid`, create consultation `PAID`, link case (+ event row), write payment row. On failure/timeout (10 min) release the slot.
- Credit used is applied before the gateway amount; if the whole total is covered by credit, no gateway call (`method=credit`).
- `NoShowService` (shared) for refunds; `RefundJob` calls gateway refund API (queue `payments`), sets `patient_refunds.done` and a negative `payments` row ("টাকা ফেরত — …").
- Scheduler `appointments:auto-cancel` (every minute), `credits:remind-expiring` daily (7 days before expiry, once; SMS "আপনার ৳… ক্রেডিটের মেয়াদ শেষ হবে …"), `credits:expire` daily (status `expired`, no money moves — open question).
- Events: `AppointmentBooked` (doctor push; SMS confirmation to patient), `PaymentSucceeded`, `DoctorNoShowRecorded`, `CreditIssued`, `RefundProcessing`, `RefundCompleted` (SMS "ফেরত দেওয়া হয়েছে — ৳… bKash-এ").
- Audit: booking (actor, for), payment, credit use/withdraw, refund choice.
- Payment data: store only gateway refs + masked account; never card numbers.

## 8. Integrations with other modules
- AI care (case), Doctor portal (queue, consult, earnings), Fees & plans, Community (recommendation stats on profile), Me (payments history, plan upsell), Notifications.

## 9. Edge cases
- Gateway paid but callback lost → reconciliation job queries pending intents.
- Two family members booked into the same slot by the guardian → second blocked.
- Doctor switches off Available Now after "এখনই" payment → doctor must still join or auto-cancel refunds.
- Credit expires during checkout → re-quote.
- Refund to a closed bKash account → refund `failed` → support converts to credit with patient consent.

## 10. Open questions
- What happens to unused credit on expiry (forfeit vs auto-refund to origin)?
- Patient cancellation policy before the slot (full refund until X hours?).
- Patient-app chamber bookings: prototype uses `bookAppointment` (no consultation row, later finished as chamber cash, no auto-cancel) — must be platform-paid consult.
- Prototype lets the patient's "কল শেষ" set the appointment `done` (`setAppointmentStatus`) — should be removed; only the doctor/platform completes.
- Care plan perk "মাসে ১টি ফ্রি GP ভিডিও কনসাল্ট" is not implemented in booking.

## 11. Prototype reference
`src/portals/patient/Doctors.jsx` (`DoctorCard`, profile drawer, `Room` with refund choice, `Appointments`, credits card), `ConsultBook.jsx` (`BookSheet`, `MODE_BN`), `common.jsx` (`PaySheet`, `creditAvailable`, `doctorSlots`), `src/ui/FeeBreakdown.jsx` (`bookingFeeLine`); actions `bookAppointment`, `doc_bookSpecialist`, `doc_noShow`, `pat_useCredit`, `pat_withdrawCredit`, `pat_completeRefund`, `pat_addPayment`; `src/mock/slices/fees.js` (`bookingFeeFor`), `doctor.js` (`feeFor`); seeds AP-899 (Dr. Farhana no-show → CRD-1 ৳500 credit), AP-910 (Nasrin → Dr. Nusrat, CC-10321), `pat_payments` PAY-38…46; tours `pt-book-mode`, `pt-book-pay`, `pt-fee-breakdown`, `pt-refund-credit`, `pt-refund-source`.

- **২০২৬-১১-১৫:** হোমে "ডাক্তারের কল X মিনিট পরে" কার্ড আর "এখন যোগ দিন" বোতাম। `?join=` দিয়ে সরাসরি কলের ঘর খোলে। বিস্তারিত: [../cross/consult-room.md](../cross/consult-room.md)।
