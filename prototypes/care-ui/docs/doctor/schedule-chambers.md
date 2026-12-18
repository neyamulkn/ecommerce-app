# সময় ও ফি — Schedule, chambers, fees, leave, assistants
**Portal:** Doctor · **Menu:** সময় ও ফি (Schedule & Fees) · **Routes:** `/doctor/schedule` · **Who:** physician, specialist, provider (chamber only); assistant read-only · **Plan/add-on:** Free · **MVP phase:** 2

## 1. What it does
The doctor says when and where they sit and what they charge. Weekly time ranges per day generate the bookable slots (১০/১৫/২০/৩০ minutes each, capped by "দিনে সর্বোচ্চ রোগী"). Chambers can be physical (optionally inside a network pharmacy) or "Online". Fees are **fixed and published — no bidding**: chamber, video (also used for audio-only), case review (লিখিত), follow-up fee and the free follow-up window ("কত দিনের মধ্যে ফলো-আপ ফ্রি"). Leave days close a date and notify already-booked patients. Assistants (রিসেপশন / সহকারী) are invited by phone.

**Per-chamber booking (2026-11-14)** — every chamber has its own week and its own **"বুকিং কীভাবে"**: **সময় ধরে** (exact times, 10/15/20/30 min, + দিনে সর্বোচ্চ — best online, the patient waits at the shop) or **সিরিয়াল** (দিনে কতজন — how BD chambers run; patients come from the start time and get a number). "Online" is a chamber too. Defaults: Online = সময় ধরে, any other chamber = সিরিয়াল. The chamber cards show "শনি, সোম, বুধ · সিরিয়াল, দিনে ২০ জন"; tap a card (or the chamber chips) to edit; the right-hand preview "রোগী/ফার্মেসি যা দেখবে" uses the same engine as the booking screen (crossed = booked; serial line "৫/২০ বুক · আর ১৫টা খালি"). Card **কবে থেকে বুক করা যাবে** (all chambers): কত দিন আগে থেকে (শুধু আজকের / ১ / ৩ / ৭ / ১৪ / ৩০ দিন) and শুরুর কত আগে পর্যন্ত (শেষ মুহূর্ত / ১৫ / ৩০ মিনিট / ১ / ২ ঘণ্টা). Data: `chambers[i] { weekly, mode: 'slot'|'serial', slotMin, maxPerDay }`, doctor `bookAheadDays`, `minLeadMin`; the Online chamber also mirrors to the old doctor-level `weekly/slotMin/maxPerDay`. Engine: `src/lib/booking.js` (`chamberPlan`, `dayPlan`, `bookingDays`, `serialFor`). Laravel: `chamber_schedules` (chamber_id, weekday, start, end), `chambers.booking_mode/slot_min/max_per_day`, `doctors.book_ahead_days/min_lead_min`; slot/serial uniqueness enforced in a transaction (row lock on chamber+day).

**ছুটি — এক চেম্বারে বা সব জায়গায় (2026-11-14)** — the leave form asks "কোথায়?" (সব জায়গায় / each chamber / অনলাইন) when the doctor has 2+ chambers; saved as `leaves[] { date, reason, chamberId? }`. Bookings already on that day in that place are handled at once (`appt_doctorLeave`): each patient gets one SMS ("দুঃখিত, … বসবেন না — এক চাপে নতুন সময় নিন, অথবা বাতিল করলে পুরো টাকা ফেরত"), the booking is marked `leaveHit`, and `changeRules` then makes moving or cancelling **free with a full refund** (the forced move does not count against max moves). Pharmacy booking cards and the patient's "আমার সিরিয়াল" show "ডাক্তার এই দিন ছুটিতে — নতুন সময় দিন বা বাতিল করুন (পুরো ফ্রি)". No reminder SMS is sent for such bookings.

**বাতিল ও সময় বদলের নিয়ম (2026-11-14)** — card `doc-change-policy`: the doctor picks, with chips, how many hours before the start a booking can be cancelled/moved for free (only options up to Admin's max), how much to keep on a later cancel (0% / 25% / 50% … up to Admin's max), and whether to accept time changes ("সময় বদল নেব"; max moves per booking is Admin's). A live preview shows the exact sentence patients and pharmacies read. Saved as `doctors[].changePolicy`; "সাধারণ নিয়মে ফিরুন" removes it (platform default applies). Doctor no-show / nobody-joined always = full refund — not changeable. Applied by `fees.js changeRules` for every booker (pharmacy screen `care/ChangeBooking.jsx`, see `docs/pharmacy/doctor-booking.md`).

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Available Now toggle | "এখন রোগী দেখছি" (same flag as Dashboard) | toggle |
| Chambers card | list (name, address, linked pharmacy, days, time) | add (FormDrawer: নাম, ঠিকানা, ফার্মেসি radio "কোনো ফার্মেসি নয়"/network list, দিন, সময়) · remove (confirm) |
| Weekly grid | শনি…শুক্র, each with time ranges (start/end `type=time`), +/− | "সপ্তাহের সময় সেভ" |
| Slot rules | একজন রোগীর সময় (মিনিট), দিনে সর্বোচ্চ রোগী | save with weekly |
| Leave (FormPopover) | তারিখ, কারণ; chips of upcoming leaves (tap = ছুটি বাতিল) | add leave |
| Fees card | চেম্বার ফি, ভিডিও, কেস রিভিউ, ফলো-আপ ফি, ফ্রি window days, "ফ্রি পরামর্শ" toggle | "ফি সেভ" |
| Assistants card | invite (নাম, ফোন, ভূমিকা) → SMS; list with remove | invite |

## 3. User flows
1. Doctor sets Sat/Mon/Wed 18:00–21:00 at "Shifa Pharmacy Chamber", slot 15 min, max 30 → saved → slots regenerate for future days (existing bookings are kept).
2. Fees saved → toast "ফি সেভ হয়েছে — প্রোফাইলে নতুন ফি দেখাবে"; new bookings use new fees; existing appointments keep their snapshot.
3. Add leave for a date with bookings → confirm "N জন বুক করা রোগীকে নতুন সময়ের SMS যাবে" → affected appointments get reschedule offers / refund (§4).
4. Invite assistant → SMS with join link → assistant logs in (OTP) with the `doctor_assistant` role for that doctor only.

## 4. Business rules
- Slots: for each weekly range `[start,end)`, every `slot_minutes` while `t + slot_minutes ≤ end`; slot index ≥ `max_per_day` → `over_max` (not bookable by patients); booked = an appointment at that exact minute not cancelled; leave date → no slots.
- Weekly ranges must not overlap within a day; end > start; chamber and online ranges may coexist on different days.
- Fees are integers ≥ 0. `fee_followup ≤` regular fee is applied by the fee rule (`min`). `free_window_days` 0 = no free follow-up.
- Fees are **published** to patients/pharmacies/providers; specialist requests must reply with the published fee (no bidding).
- A pharmacy-linked chamber (`pharmacy_id`) appears in that pharmacy's network as the doctor's chamber; the link needs the pharmacy's acceptance (open question).
- Leave with existing paid online bookings: patient chooses "অন্য সময়" (free reschedule) or full refund/credit (same refund rules as doctor no-show, but not counted as a no-show).
- Provider accounts have only a chamber fee and are never listed in the online marketplace.
- "ফ্রি পরামর্শ" (free consult toggle) makes the video fee ৳0 → no platform fee (`feeRule` reason `free`).

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `doctors` | `slot_minutes enum(10,15,20,30)`, `max_per_day`, `fee_chamber`, `fee_video`, `fee_review`, `fee_followup`, `free_window_days`, `free_consult bool`, `available_now` | fees history in `doctor_fee_history` |
| `doctor_fee_history` | `doctor_id`, `changes json {field:{from,to}}`, `changed_by`, `at` | audit + dispute evidence |
| `doctor_chambers` | `id`, `doctor_id`, `name`, `address`, `area`, `lat/lng null`, `pharmacy_id null`, `is_online bool`, `days_label`, `time_label`, `active` | soft delete |
| `doctor_weekly_slots` | `doctor_id`, `chamber_id`, `weekday tinyint(0–6, Sat-first in UI)`, `start_time`, `end_time` | unique `(doctor_id, weekday, start_time)` |
| `doctor_leaves` | `doctor_id`, `date`, `reason`, `affected_count`, `created_by` | unique `(doctor_id, date)` |
| `doctor_assistants` | `doctor_id`, `user_id null`, `name`, `phone`, `role enum(receptionist,assistant)`, `status enum(invited,active,removed)`, `invited_at` | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/doctor/schedule` | — | `ScheduleResource { weekly, slot_minutes, max_per_day, chambers, leaves, fees, assistants }` | doctor; assistant (no fees edit) |
| PUT | `/api/v1/doctor/schedule/weekly` | `UpdateWeeklyRequest { weekly{Sat:[["18:00","21:00"]]…}, slot_minutes, max_per_day }` | `ScheduleResource` | doctor |
| PUT | `/api/v1/doctor/fees` | `UpdateFeesRequest { fee_chamber, fee_video, fee_review, fee_followup, free_window_days, free_consult }` | `DoctorResource` | doctor |
| POST/DELETE | `/api/v1/doctor/chambers[/{id}]` | `ChamberRequest` | `ChamberResource` | doctor |
| POST | `/api/v1/doctor/leaves` | `{ date, reason }` | `{ leave, affected_appointments[] }` | doctor |
| DELETE | `/api/v1/doctor/leaves/{id}` | — | 204 | doctor |
| POST/DELETE | `/api/v1/doctor/assistants[/{id}]` | `{ name, phone, role }` | `AssistantResource` | doctor |
| GET | `/api/v1/doctors/{id}/slots?date=` | — | `[{ time, booked, over_max }]` | public/patient/pharmacy |

## 7. Backend responsibilities (not visible on screen)
- `SlotService` computes slots on read (cheap) — single implementation for patient app, Care Desk, follow-up booking; cache per `(doctor, date)` 60 s, bust on appointment change.
- Booking endpoints re-validate the slot under a lock (no double booking of the same minute).
- `LeaveService::add` transaction: create leave, find affected appointments, event `DoctorLeaveAdded` → job `NotifyAffectedPatients` (SMS "ডাক্তার ঐ দিন বসবেন না — নতুন সময় বাছুন বা টাকা ফেরত নিন", queue `notifications`).
- Fee change → `doctor_fee_history` row; event `DoctorFeesChanged` → bust doctor list caches.
- Assistant invite → SMS with OTP join link; role scoped by policy to that doctor.
- Audit: schedule, fees, leaves, assistants.

## 8. Integrations with other modules
- Queue (serial/max per day), patient booking (slots, fees), pharmacy Care Desk & provider booking (fees), Specialist network (published fee), Fee rule (follow-up), Profile (public chamber info).

## 9. Edge cases
- Changing slot length after bookings exist → existing times kept; new slots may overlap — skip slots that collide with a booking.
- DST is not used in Bangladesh; still store UTC and render Asia/Dhaka.
- Removing a chamber with future bookings → blocked until moved/cancelled.
- Weekly range ending after midnight → split into two ranges.

## 10. Open questions
- Separate audio-only fee (prototype uses the video fee for audio)?
- Does a pharmacy have to accept being a doctor's chamber, and can it manage that chamber's serial?
- Doctor-set patient no-show policy (prototype hard-codes 50%).

## 11. Prototype reference
`src/portals/doctor/Schedule.jsx`; `lib.js` (`slotsFor`, `dayKeys`, `dayBn`); action `doc_updateDoctor` (weekly, slotMin, maxPerDay, fees, chambers, leaves, assistants), `doc_setAvailableNow`; patient `doctorSlots` in `src/portals/patient/common.jsx`; seed `doctors[].weekly/fees/chambers` in `src/mock/care.js`.
