# আজকের চেম্বার / Chamber today (doctor chamber pack)
**Portal:** Pharmacy (+ the same actions in Doctor → হোম “আজকের কাজ” and আজকের সিরিয়াল) · **Menu:** রোগী সেবা → আজকের চেম্বার; also ডাক্তার নেটওয়ার্ক → চেম্বার সিরিয়াল tab · **Routes:** `/pharmacy/chamber`, public `/q/:chamberId?s=N` · **Who:** counter staff (SELLERS) · **Plan:** every plan · **Built:** 2026-11-14

## 1. What it does (real-life problems → one tap each)
| Problem at a BD pharmacy chamber | What the desk does |
|---|---|
| Patients sit for hours not knowing when their turn comes | Live serial; the patient **2 places behind** the one called gets SMS “আর ২ জন পরে (~৩০ মিনিট) — এখন রওনা দিন” + public page **care.app/q/c1?s=7** (“এখন চলছে ৫ · আপনার আগে ২ জন · ~৩০ মিনিট”), no login, no other patients’ names |
| Doctor late | **দেরি হবে → ১৫/৩০/৬০ মিনিট** — every waiting patient gets one SMS with their new rough time |
| Doctor not coming | **আজ আসবেন না** (confirm) → today’s leave for this chamber; every booked patient gets SMS and may move/cancel **free with full refund** (same `leaveHit` rule as doctor leave) |
| Called but absent; shouting, fights over turns | **আসেননি** keeps the place moving; **এসেছেন — আবার লাইনে** puts them at the end (badge “আবার লাইনে”) |
| Phone bookings on paper | **ফোনে / সামনে আসা রোগী** → phone (known patient auto-found) or name+age → serial → SMS with serial + live link; fee now (cash/bKash) or at the chamber |
| Doctor’s fee mixed with shop cash | **ক্যাশ / bKash** per row → ডাক্তার ফি খাতা (`pc_doctorFees`, `settle: 'chamber'`) — never a sale |
| “How much do I give the doctor tonight?” | **আজকের চেম্বারের হিসাব**: seen, fees taken at the counter (cash/bKash split), paid in app (platform pays the doctor), shop’s share by the **চুক্তি** (কোনো ভাগ নেই / রোগী প্রতি ৳ / দিনের ভাড়া ৳ / ফি-র %) → “ডাক্তারকে দিন ৳৯০০” → **হিসাব মিটিয়েছি** → SMS summary to the doctor |
| Doctor not on the app | **অন্য ডাক্তার এই দোকানে বসেন (অ্যাপে নেই)? যোগ করুন** — name, phone, days, time, fee, per day → the shop runs serial + money; doctor gets SMS (invite + each day’s summary); `offApp`, unverified → not listed in the patient app / other shops / specialists until they join |

### Who can give a serial (added 2026-11-14)
- **Switch per shop:** not every pharmacy has a doctor. সেটিং → **ডাক্তারের চেম্বার** → “আমার দোকানে ডাক্তার বসেন” (`pc_careSettings.chamberOn`). Off → the “আজকের চেম্বার” menu is hidden (`accessOf().features.chamber`, AppShell `feature` gate) and the page shows one card “আপনার দোকানে কি ডাক্তার বসেন? → হ্যাঁ, চালু করুন”. Paid-plan or not: owner decides later (see known-issues).
- **This shop's counter / phone:** ফোনে / সামনে আসা রোগী (above).
- **Patient app:** ডাক্তার খুঁজুন → “ফার্মেসিতে ডাক্তার বসেন — সিরিয়াল নিন” (`patient/PharmacyChambers.jsx`) lists shops with the switch on; one button per shop.
- **Another pharmacy:** “অন্য দোকানে বসা ডাক্তারের সিরিয়াল দিন” (`OtherChamberSerial`) — the patient is at shop A, the doctor sits at shop B → pick shop → same sheet → serial joins shop B's line, SMS + live link to the patient, **fee paid at shop B** (no money at A; `bookedBy` = A as the referrer).
- **The doctor:** Queue → রোগী যোগ (`doc_addWalkIn` now uses the chamber the doctor sits in today + the same serial engine).
- All of them use one sheet, `ui/ChamberSerialSheet.jsx`: **১ কোন ডাক্তার** (only when 2+ sit there; Shifa demo has Dr. Mahmudul + Dr. Shahidul) → **২ কোন দিন** (only that doctor's days there; ভর্তি / ছুটি) → **৩ কার জন্য** → সিরিয়াল নিন → big serial number + live link. No payment in the sheet. `ch_addSerial({ …, date, bookedBy, bookerType })` returns `{ id, serial, at }`.

## 2. Screens (top → bottom)
1. Doctor chips (if more than one sits today) · 2. **Status card** (`chamber-status`): name, chamber, today’s time, mode (সিরিয়াল/সময় ধরে), fee, badge (এখনো আসেননি / এসেছেন HH:MM / ~N মিনিট দেরি / আজ বসবেন না) + এসেছেন · দেরি হবে · আজ আসবেন না · 3. **Now card** (`chamber-now`): এখন ভেতরে / অপেক্ষায় / দেখা শেষ, **পরের জনকে ডাকুন — ৪ · Sumon Mia**, ফোনে / সামনে আসা রোগী, “আসেননি?” link · 4. **Line** (`chamber-line`): tabs লাইনে / আসেননি / দেখা শেষ; row = serial, name, how booked (অ্যাপে/ফোনে/সামনে/কাউন্টারে বুক), phone, ~কখন (“পরের জন”), fee status, ক্যাশ / bKash / আসেননি / call · 5. **Money card** (`chamber-money`) with the চুক্তি popover · 6. live-link line · 7. add an off-app doctor.

## 3. Data & logic (`src/mock/slices/chamberDay.js`)
- `ch_days['chamberId:YYYY-MM-DD'] { status: expected|arrived|late|off, lateMin, arrivedAt, reason, etaSent }` · `ch_deals[chamberId] { kind, amount, pct }` · `ch_settlements[] { chamberId, doctorId, date, seen, collected, appPaid, keep, toDoctor, method, sms }`.
- Appointment fields: `status` waiting|confirmed|in|done|**missed**|cancelled, `requeueAt`, `via` app|phone|walkin|pharmacy.
- Helpers: `chambersToday`, `queueOf` (calling order: serial, re-queued last), `etaMin` (people ahead × minutes per patient + delay), `chamberMoney`. Actions: `ch_setStatus`, `ch_callNext`, `ch_missed`, `ch_requeue`, `ch_takeFee`, `ch_addSerial`, `ch_setDeal`, `ch_settle`, `ch_addLocalDoctor`. Doctor leave logic shared via `doctor.js applyDoctorLeave` (pure).
- Serial numbers: `lib/booking.js serialFor` (per chamber, same count everywhere). Slices see state only, so SMS rows are written straight to `sales_smsLog`.
- Money: Day close adds “+ ডাক্তার বুকিং/চেম্বার ফি (ক্যাশে)” and “− ডাক্তারকে চেম্বারের হিসাব দেওয়া”; after settlement the doctor’s part is no longer “doctor’s money in the drawer”; the shop’s share counts in **ওষুধের বাইরে আয় → ডাক্তারের চেম্বার ভাড়া** (`money.js extraIncome`).
- One side or both: the doctor’s app (হোম → আজকের কাজ, আজকের সিরিয়াল) uses the same actions — “পরের জনকে ডাকুন” there moves the shop’s screen and sends the same ETA SMS; the doctor can press “দেরি হবে / আজ বসব না” from home.
- Laravel: `chamber_days`, `chamber_deals`, `chamber_settlements`; `SendChamberEtaJob` on call-next; public `GET /q/{chamber}` (no auth, numbers only); settlement in a transaction (cash-drawer movement `doctor_payout`).

## 4. Demo
Shifa chamber today: Dr. Mahmudul in, serial ২ inside, ৩ waiting (phone/app mix), deal ৳৫০ per patient (নমুনা). Try: পরের জনকে ডাকুন → check SMS log; ফোনে সিরিয়াল; আসেননি → আবার লাইনে; হিসাব মিটিয়েছি → Doctor → হোম shows “আপনি পেয়েছেন ৳…”.
