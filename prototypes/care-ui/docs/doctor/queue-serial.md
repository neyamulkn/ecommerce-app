# আজকের সিরিয়াল — Today's Queue & serial
**Portal:** Doctor · **Menu:** আজকের সিরিয়াল (Today's Queue) · **Routes:** `/doctor/queue` · **Who:** physician, specialist, provider; assistant/receptionist (add walk-in, mark fee, call next) · **Plan/add-on:** Free · **MVP phase:** 2

## 1. What it does
Runs the chamber serial (সিরিয়াল) and today's online calls. The receptionist or doctor adds walk-ins, takes the visit fee ("ফি নেওয়া হয়েছে"), calls the next patient ("পরের জনকে ডাকুন"), cancels a serial, and opens the consultation workspace. The visit fee is chosen automatically by the follow-up fee rule (free follow-up window / follow-up fee / regular fee).

### Several places (2026-11-14)
- Subtitle lists today's places; each row shows its place badge when more than one.
- **Own chamber:** unpaid rows show **“ফি নিলেন? ক্যাশ ৳৫০০ · bKash”** → `doc_markPaid(id, 'cash'|'bkash')` (`paidMethod`, `paidVia`, `paidAt`) → আয় → নিজের চেম্বার.
- **Pharmacy chamber:** no fee button for the doctor — the row says “Shifa Pharmacy-এ দেবেন”; the shop takes it on its desk and settles at day end.
- Demo (নমুনা): Dr. Mahmudul has Hasan Clinic (own, শনি/মঙ্গল/বৃহঃ সকাল) + Shifa + Online; AP-911 paid cash, AP-912 seen with fee due.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Header | chamber name + date, primary "পরের জনকে ডাকুন" | call next |
| Tabs (ChipTabs) | চেম্বার (n) · অনলাইন কল (n) | switch |
| Chamber row | serial no, patient, time, fee + rule note, paid badge, status | ⋯ ActionMenu: ফি নেওয়া হয়েছে · শেষ করুন · রোগীর ইতিহাস · সিরিয়াল বাতিল (confirm) |
| Online row | video/audio/review, time, paid state | "শুরু করুন" — disabled until paid ("টাকা না দিলে শুরু করা যাবে না") |
| PatientPicker (Drawer) | "রোগী যোগ — খুঁজুন" by phone/name or create | add walk-in |

## 3. User flows
**Walk-in serial**
1. Receptionist taps "রোগী যোগ" → finds patient by phone (or creates one, see patients-records.md).
2. Server computes the fee rule for (doctor, patient, mode=chamber) and the next serial number for that doctor + day + mode.
3. Row appears "অপেক্ষায়" with fee; if the rule gives ৳0 (free follow-up) it is auto-marked paid and the toast says "সিরিয়াল যোগ — ফ্রি ফলো-আপ — N দিন আগে দেখেছেন".
**Call next**
4. "পরের জনকে ডাকুন": the current `in` appointment is finished (`done`, consultation COMPLETED, channel cash) and the lowest waiting serial becomes `in`; assistant screen/SMS "সিরিয়াল N ডাকা হয়েছে".
**Fee**
5. "ফি নেওয়া হয়েছে" sets `paid=true` (cash at chamber). Finishing a chamber appointment also marks it paid.
**Online**
6. Online rows come from bookings (patient app, pharmacy Care Desk, provider/doctor referral). Start is allowed only when the consultation is PAID (or on account). Opens `/doctor/consult/:apptId`.

## 4. Business rules
- **Fee rule (`feeFor`)**, evaluated on the server at add/booking time and snapshotted on the appointment:
  - no previous `done` visit with this doctor → `new`, regular fee for the mode;
  - last done visit ≤ `free_window_days` → `free_followup`, ৳0;
  - ≤ 30 days and doctor has `fee_followup` → `followup`, `min(fee_followup, regular)`;
  - else `regular`. Fee per mode: chamber → `fee_chamber`, review → `fee_review`, video/audio → `fee_video`.
- Serial number = count of same-day, same-mode appointments for the doctor + 1, assigned under a lock (no duplicate serials when two receptionists add at once).
- `max_per_day` from schedule: adding beyond it needs an explicit override (receptionist sees warning).
- **No payment → no start** for online modes (CARE_BRIEF). Chamber cash may be collected after the visit.
- Cancelling a waiting serial is a confirm action; done/in rows cannot be cancelled.
- Provider chamber fees are cash only; no platform fee on chamber cash.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `appointments` | `id`, `doctor_id`, `patient_id`, `chamber_id`, `mode enum(chamber,video,audio,review)`, `scheduled_at`, `serial_no`, `status enum(waiting,confirmed,in,done,cancelled,skipped)`, `fee`, `fee_rule enum(new,free_followup,followup,regular)`, `fee_note`, `paid bool`, `walk_in bool`, `care_case_id null`, `cancel_reason`, `created_by_user_id` | unique `(doctor_id, date(scheduled_at), mode, serial_no)`; index `(doctor_id, scheduled_at, status)`; soft delete no (status only) |
| `consultations` | created on finish for walk-ins (`channel='cash'`, `state='COMPLETED'`) | see earnings-plans.md |
| `consultation_visits` | `appointment_id`, `status` | closed on finish |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/doctor/queue?date=&tab=chamber\|online` | — | `AppointmentResource[]` (patient brief, fee, rule note, paid, case flag) | doctor / assistant |
| POST | `/api/v1/doctor/queue/walk-ins` | `StoreWalkInRequest { patient_id, mode='chamber', chamber_id?, status='waiting'\|'in' }` | `AppointmentResource` | doctor / assistant |
| POST | `/api/v1/doctor/queue/call-next` | `{ chamber_id }` | `{ finished: AppointmentResource?, called: AppointmentResource }` | doctor / assistant |
| POST | `/api/v1/doctor/appointments/{id}/mark-paid` | `{ method='cash' }` | `AppointmentResource` | doctor / assistant |
| POST | `/api/v1/doctor/appointments/{id}/finish` | — | `AppointmentResource` | doctor |
| POST | `/api/v1/doctor/appointments/{id}/cancel` | `{ reason }` | `AppointmentResource` | doctor / assistant (`AppointmentPolicy@cancel`: waiting only) |
| GET | `/api/v1/doctor/fee-rule?patient_id=&mode=` | — | `{ fee, rule, days, label }` | doctor / assistant |

## 7. Backend responsibilities (not visible on screen)
- `FeeRuleService::for(doctor, patient, mode)` — single source of the follow-up fee rule (also used by patient booking, Care Desk, follow-up booking).
- `QueueService::addWalkIn` in a transaction with `SELECT … FOR UPDATE` on the doctor-day to assign the serial.
- `QueueService::callNext` transaction: finish current (`appointments.status=done`, `paid=true` for chamber, `consultation_visits.status=done`, create/advance `consultations` → COMPLETED with the appointment's fee snapshot) then set next to `in`.
- Events: `SerialCalled` → push to assistant device / optional SMS "আপনার সিরিয়াল এসেছে" to the next 2 patients; `AppointmentCancelled` → SMS to patient.
- Audit: mark-paid (who collected cash), cancel (reason), fee override.
- Cache: none (live list); use broadcasting (Reverb/Pusher) channel `doctor.{id}.queue` for receptionist + doctor screens.

## 8. Integrations with other modules
- Patients (picker/create), Consultations workspace (start), Earnings (consultation rows), Follow-ups (booking a follow-up creates an appointment with `feeRule followup`), Schedule (chambers, `max_per_day`, leaves).
- Pharmacy-hosted chamber (`doctor_chambers.pharmacy_id`) — pharmacy may run the receptionist role for that chamber (open question).

## 9. Edge cases
- Two "call next" taps quickly → idempotent: second call sees no `in` change within the lock.
- Patient left: use status `skipped` ("পরে ডাকবেন") rather than cancel; skipped rows return to the end of the queue.
- Leave day added after serials exist → affected patients get SMS (schedule-chambers.md).
- Free follow-up then the doctor wants to charge → fee override with reason (audited).

## 10. Open questions
- Can a pharmacy that hosts the chamber manage the serial (receptionist role) and collect the fee into the doctor's ledger?
- Overbooking above `max_per_day`: block or warn?
- Patient self check-in by QR at the chamber?

## 11. Prototype reference
`src/portals/doctor/Queue.jsx`; actions `doc_addWalkIn`, `doc_markPaid`, `doc_finishAppointment`, `setAppointmentStatus`; helper `feeFor` in `src/mock/slices/doctor.js`; demo AP-901…AP-903 (Dr. Mahmudul chamber), provider serials seeded lazily by `doc_ensureDemo('p1')`.

## আপডেট ২০২৬-১১-১৫: চেম্বারে এক টানা পথ

**আগে প্রতি রোগীতে ~৭ চাপ লাগত:**
1. ডাকুন
2. রোগী দেখুন
3. Rx ট্যাব
4. দিন
5. হ্যাঁ
6. আবার সিরিয়ালে ফেরা
7. ডাকুন

**এখন:**
- **সিরিয়ালের বোতাম "পরের জনকে ডাকুন ও দেখুন":** ডাক্তারের ক্ষেত্রে এক চাপে ডাকা হয় আর রোগীর পাতা খুলে যায়।
  - সহকারী (রিসেপশন) চাপলে শুধু ডাকা হয়, পাতা খোলে না (`orgAccess(...).can('rx')`)।
- **চেম্বারের রোগীর পাতা খোলে সরাসরি "Rx লিখুন"-এ।** মাপ (vitals) ওই পাতাতেই আছে।
- **প্রেসক্রিপশন দেওয়ার পর ওই জায়গাতেই "দেওয়া হয়েছে ✓" কার্ড আসে** (টিকের অ্যানিমেশন সহ)। কার্ডের বড় বোতাম "পরের রোগী ডাকুন — সিরিয়াল N · নাম"।
  - এক চাপে `ch_callNext` চলে: এখনকার রোগী দেখা শেষ হয়, পরের জন ভেতরে আসেন, যিনি ২ জন পরে আছেন তিনি "এখন রওনা দিন" SMS পান, দোকানের স্ক্রিনও বদলায়। তারপর পরের রোগীর পাতা খোলে।
  - কার্ডে আরও থাকে: "আরও N জন অপেক্ষায়", "Rx দেখুন / প্রিন্ট", "আরেকটা লিখুন"।
  - অপেক্ষায় কেউ না থাকলে বোতামে লেখা থাকে "আজকের সবাই দেখা শেষ"।
- **অনলাইন কলে** একই কার্ডের বোতাম হলো "দেখা শেষ করুন"।
- **প্রতিটা রোগীর পাতা নতুন করে তৈরি হয়** (`Workspace` → `WorkspaceFor key={apptId}`), তাই আগের রোগীর লেখা পরের রোগীর পাতায় আসে না।
- **প্রেসক্রিপশন দেওয়ার আগে "হ্যাঁ, দিন" নিশ্চিত করার ধাপ থাকছে**, কারণ Rx রোগীর ফোনে চলে যায়।
