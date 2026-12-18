# ডাক্তার বুকিং / Doctor Booking (patient just wants a doctor — no AI questions)
**Portal:** Pharmacy · **Menu:** রোগী সেবা → ডাক্তার বুকিং · **Route:** `/pharmacy/doctor-booking` · **Who:** SELLERS (owner/manager/pharmacist/cashier/sales staff) · **Plan/add-on:** every plan — **no `ai_care` needed** (platform booking fee / free quota rules from Admin → ফি ও প্ল্যান apply) · **MVP phase:** 3

## 1. What it does
Real life: a patient walks in and says "ভাই একটা ডাক্তার দেখায় দেন" — or brings a report to show. The counter books an online doctor (video / audio / written case review) or our own chamber in about 2 minutes, without running the AI care questions. The same page is the pharmacy's **one booking list**: every booking made here or from a Care Desk case, with "Rx এসেছে → বিক্রির পাতায়" when the doctor's prescription comes back.

Emergency is never booked online: 3–4 danger questions are asked every time (বুকে ব্যথা/চাপ · শ্বাসকষ্ট · অজ্ঞান/খিঁচুনি · অনেক রক্তপাত); any "yes" blocks booking and shows 999 / 16263.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Header + tiles | আজ বুকিং · Rx এসেছে — বিক্রি বাকি · (with `ai_care`) shortcut "সমস্যা বুঝতে চান? AI…" → `/care-desk?new=1` | নতুন বুকিং |
| ChipTabs আজ ও সামনে / আগের | booking cards: patient, doctor, mode, time, serial, fee, status (কনফার্ম / ফি বাকি / Rx এসেছে), reason line | প্রেসক্রিপশন বিক্রির পাতায় নিন (Rx ready) |
| নতুন বুকিং = the shared নতুন রোগী flow (`CareFlow initial={{ direct: true }} noDrawer`) | ১ কে (`PatientStep`) · ২ "সরাসরি ডাক্তার" card pre-selected (can switch to AI): one-tap reason (জ্বর/সর্দি-কাশি · শিশুর সমস্যা · মহিলাদের/গর্ভকালীন · ডায়াবেটিস/প্রেশার · রিপোর্ট দেখানো · অন্য) → department; optional note; danger chips (red → 999/16263, booking disabled) | ডাক্তার বাছুন |
| BookingModal (same as Care Desk) | ১ ডাক্তার · ২ কখন (time chips) ও কীভাবে · Rx consent · ৩ টাকা (one tap) → বুক হয়েছে ("রোগীকে বলুন") | ৳X ক্যাশ নিলাম — বুক করুন → ঠিক আছে |

| Tab টাকার হিসাব (ডাক্তার ফি খাতা) | আজ ক্যাশে নিলাম (এর মধ্যে ডাক্তারের) · আজ bKash/নগদে · আপনার সেবা ফি · ফ্রি দিয়েছেন; **ডাক্তারকে দিতে হবে** (today's chamber cash to hand over + per-doctor agreement due, link to ডাক্তার নেটওয়ার্ক); last 30 rows | — |

### ধাপ ২ "কখন ও কীভাবে" — from the doctor's real schedule (2026-11-14)
- **কীভাবে:** one compact row — ভিডিও · অডিও · লিখিত · চেম্বারে (only if the doctor sits in our shop), each with its fee.
- **কবে, কখন** (`care/WhenPicker.jsx` + `lib/booking.js`): a day strip with only the days the doctor sits **in that place** (online → the Online chamber, চেম্বারে → our chamber), up to the doctor's "কত দিন আগে থেকে" limit; each day says "৭ খালি" / "২০ সিরিয়াল" / **ভর্তি** / **ছুটি**. Then:
  - সময় ধরে → time chips grouped সকাল / দুপুর / বিকাল / সন্ধ্যা / রাত; **booked times stay visible, crossed out** (like bus seats); times earlier than the doctor's lead time are not offered; ⚡ "এখনই — ডাক্তার এখন অনলাইনে" when the doctor is available now.
  - সিরিয়াল → one line: "সন্ধ্যা ৬:০০ থেকে · সিরিয়াল হবে ৫ নম্বর · আর ১৫টা খালি" — the number shown is the number given (`serialFor`, same count per chamber).
  - The first sensible time is pre-selected (এখনই → first free slot → serial), so most bookings need no tap; the header shows the pick ("কাল রাত ৮:০০").
- **Join + Rx consent** folded into one line ("এই দোকানের ফোনে · Rx এই ফার্মেসিতে + রোগীর ফোনে — বদলান").
- **Two counters, same time:** on confirm the time is re-checked; if just taken → "এই সময়টা এইমাত্র বুক হয়ে গেছে — পরের খালি সময় বাছা হলো" and back to step 2 with the next free time.
- সময় বদল uses the same picker (this booking's own place is left free).

### Reminder SMS + doctor leave (2026-11-14)
- **Reminder (automation, `ui/AutoRunner.jsx`):** every booking gets one SMS — online **1 hour** before ("সময় হলে এই লিংক চাপুন" or "ফার্মেসিতে ১০ মিনিট আগে চলে আসুন" when joining at the shop), chamber **2 hours** before ("আপনার সিরিয়াল ৫ · একটু আগে আসুন, আগের প্রেসক্রিপশন/রিপোর্ট সাথে আনুন"); written reviews and leave-hit bookings get none; `appointments.remindedAt` stops repeats; each SMS is logged in Admin → অটোমেশন. Laravel: `SendBookingReminderJob` every 5 minutes.
- **Doctor leave hits a booking** → card shows "ডাক্তার এই দিন ছুটিতে — রোগীকে নতুন সময় দিন বা বাতিল করুন (পুরো ফ্রি)"; সময় বদল / বাতিল work with no cut (see `docs/doctor/schedule-chambers.md`).

### সময় বদল / বাতিল (2026-11-14)
- **Where:** each upcoming booking card (ডাক্তার বুকিং) and the Care Desk drawer "ডাক্তারের কাছে" panel → **সময় বদল** · **বাতিল** → one small screen (`care/ChangeBooking.jsx`). Buttons appear only while the rule allows it (before the start time).
- **The counter never decides money.** One plain line shows the rule: "কাল সকাল ৮:০০ পর্যন্ত সময় বদল আর বাতিল ফ্রি — পুরো টাকা ফেরত" or "ফ্রি সময় পার — এখন বাতিল করলে ডাক্তারের নিয়মে ৫০% কাটা; সময় বদলালে কিছু কাটা যাবে না", plus whose rule it is.
- **সময় বদল:** time chips (same `bookingSlots` as booking, current time left out) → "৳০, রোগীকে SMS" · up to Admin's max moves · new serial · doctor's list updates (`appt_move`).
- **বাতিল:** one-tap reason (রোগী আসতে পারবেন না · রোগী ভালো আছেন · অন্য ডাক্তার দেখাবেন · ভুল বুকিং) → shows: refund to patient (same way it was taken), the doctor's part, SMS, case back to "ডাক্তার বুক করা বাকি" → `appt_cancel` (statement refund row for the booker / patient refund to source for link payments, quota back on a full refund) + ডাক্তার ফি খাতা minus row (`settle: 'refund'`). The shop's own সেবা ফি comes back only inside the free window.
- **Rule = Admin limits + doctor's choice** (`fees.js changePolicyOf / changeRules`): Admin → ফি ও প্ল্যান → "বুকিং বাতিল ও সময় বদল" (default free hours 2, max 6; default late cut 0%, max 50%; max moves 2). Doctor → সময় ও ফি → "বাতিল ও সময় বদলের নিয়ম" (chips limited to Admin's max, "সময় বদল নেব" toggle, live preview of the sentence patients/pharmacies read, "সাধারণ নিয়মে ফিরুন"). A doctor can be kinder, never stricter than the limit. After the start time: no change/cancel — doctor no-show / auto-cancel rules (full refund) apply.
- Laravel: `booking_change_policies` (platform row + per-doctor row), `appointments.moves`, `appointment_moves` log, `cancelled_by/at/refund/cut`; one `BookingChangeService` used by pharmacy, patient app and doctor assistant.

### Money at the booking screen (2026-11-14, owner: "user k base click ba decision nite na hoy")
Real life: the pharmacy books → **patient pays the pharmacy → pharmacy pays the doctor**. So BookingModal step 3 asks nothing about "who pays" or "how the doctor gets paid":
- **রোগীর কাছ থেকে নিন ৳X** with **ক্যাশ** pre-selected (or bKash/নগদ) → one green button "৳X ক্যাশ নিলাম — বুক করুন". X = doctor fee + the pharmacy's own সেবা ফি (if on, not waived).
- Two small links for the rare cases: **ফ্রি দিন (দোকান দেবে)** (doctor still gets paid; row marked ফ্রি = shop cost) · **রোগী এখানে নেই — ফোনে লিংক** (patient pays the platform by bKash link; not the shop's money; booking firm when paid).
- **ডাক্তারকে:** one auto line from the agreement made once in ডাক্তার নেটওয়ার্ক — চুক্তি আছে → বাকিতে, শোধ per cycle (due / limit shown) · no agreement / over limit / overdue → paid now from the shop's bKash/Nagad merchant (platform holds it until the consult; no-show = refund) + hint "নিয়মিত ডাক্তার? একবার চুক্তি করুন" · our chamber → doctor's cash, hand over at day end.
- No POS trip: the money never enters medicine sales or profit. It goes to `pc_doctorFees` (ডাক্তার ফি খাতা). Day close adds "+ ডাক্তার বুকিং (ক্যাশে)" to the expected drawer and the bKash row, and says how much of it is the doctor's. সেবা ফি from here counts in Finance/Dashboard income.
- One SMS to the patient = booking proof + money receipt (+ join link).
- **No wallet / stored balance** (product law: Bangladesh e-money licensing) — the shop pays per booking through its merchant account or on agreement.
- Care Desk "ভিজিট ফি বাকি" panel uses the same: ক্যাশ নিলাম / bKash/নগদ নিলাম / লিংক আবার পাঠান.

## 3. Data & backend
- Creates a small Care Case so the doctor gets a summary and the Rx returns like any case: `{ source: 'direct', status: 'awaiting_doctor', urgency: 'yellow', complaint: reason — note, specialty, aiOff: true, aiSummary: 'রোগী সরাসরি ডাক্তার দেখাতে চেয়েছেন…' }` → `BookingModal` → `doc_bookSpecialist` / `bookAppointment` (unchanged).
- Ledger `pc_doctorFees` (action `pcDoctorFee`): `{ id, at, apptId, caseId, doctorId, patientId, docFee, fee (doctor's part taken), careFee, method: cash|bkash|free, settle: account|prepay|chamber|patient, by }`; helper `doctorDesk(st, inRange)` in `money.js` (used by Day close, `drawerExpected`, টাকার হিসাব). Laravel: `doctor_fee_collections` table, own cash-drawer movement type `doctor_fee_in`; never a `sale`.
- List = `appointments` where `bookedBy = pharmacy` or `bookerId = pharmacy`; Rx ready = linked case `status = rx_ready`.
- Notification "Rx এসেছে" for `source = 'direct'` opens this page (Care Desk may be locked without the add-on).
- Laravel: `care_assessments.source enum('counter','patient_app','direct')`; booking stays its own entity (`doctor_appointments`), never mixed with POS sale lifecycle; danger answers stored on the assessment for audit.

## 4. Related
`care-desk.md` (AI path, same BookingModal), `doctor-network.md` (partner terms, statements), Report: রিপোর্ট ও বিশ্লেষণ → রোগী সেবা রিপোর্ট (`/pharmacy/care-report`: cases by level, bookings, follow-up results, top complaints, case medicine sales, সেবা ফি income — all derived, nothing stored).
