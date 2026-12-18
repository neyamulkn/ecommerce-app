# হোম — Doctor Dashboard
**Portal:** Doctor · **Menu:** হোম (Dashboard) · **Routes:** `/doctor` · **Who:** physician, specialist, provider (পল্লী চিকিৎসক); assistant read-only · **Plan/add-on:** Free (plan card shown) · **MVP phase:** 2

## 1. What it does
The doctor's "what is happening today" page: today's serials, incoming/sent specialist cases, follow-up answers that need attention (red first), today's income, drafts left, and the "এখন রোগী দেখছি" (Available Now) switch. Providers see a warning that they write পরামর্শপত্র (not Rx) and a big "নতুন রোগী — AI সহায়তায় দেখুন" entry. It only shows numbers; every action opens the owning module.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Greeting + badges | name, type badge (রেজিস্টার্ড ডাক্তার / বিশেষজ্ঞ / পল্লী চিকিৎসক), `BMDC A-45210 ✓`, provider: "ডাক্তার তালিকায় দেখায় না" | — |
| Available Now card (inline toggle) | "এখন রোগী দেখছি" — patients/pharmacies can request an instant consult | toggle |
| Quick tiles | আজকের সিরিয়াল · নতুন প্রেসক্রিপশন/পরামর্শপত্র · বিশেষজ্ঞকে জিজ্ঞেস করুন / আসা কেস · রোগীর তালিকা | navigate |
| Stats row | আজকের সিরিয়াল (waiting/done), আসা কেস / পাঠানো, ফলো-আপ উত্তর (জরুরি count), আজকের আয় (+ খসড়া বাকি) | navigate |
| Today list | chamber serial number or video icon, time, mode, "কেস" tag, status badge (অপেক্ষায় / বুক করা / দেখছেন / শেষ) | open queue or workspace |
| Incoming / sent cases | specialist: open requests not yet answered; others: requests they sent | open specialists |
| Plan card (provider) | প্রোভাইডার প্লাস upsell with "গত ৩০ দিনে ফি দিয়েছেন ৳…" | upgrade (see earnings-plans.md) |

## 3. User flows
1. Doctor logs in → dashboard loads one aggregated payload (`GET /doctor/dashboard`).
2. Doctor turns on "এখন রোগী দেখছি" → `available_now = true` → doctor appears as "এখনই (~১০ মিনিট)" in patient/pharmacy booking lists and in specialist matching.
3. Taps a today row → chamber → Queue; online → consultation workspace `/doctor/consult/:apptId`.
4. Red follow-up count → Follow-ups tab "রোগীর উত্তর".

## 4. Business rules
- Today = appointments of this doctor with `scheduled_at` on the doctor's local day (Asia/Dhaka), not cancelled.
- "আজকের আয়" counts consultations today in states PAID, IN_PROGRESS, COMPLETED, SETTLEMENT_PENDING, SETTLED (gross fee, before platform fee). Label it gross; the net lives in Earnings.
- Specialist "আসা কেস" = requests with status open/responded where (direct `target_doctor_id = me`) or (broadcast and `me` is in `specialist_request_recipients`) and I have not responded yet.
- Provider: never shown "নতুন প্রেসক্রিপশন"; always "নতুন পরামর্শপত্র".
- `available_now` auto-expires (see §7) so a doctor who forgot the switch is not offered to paying patients.
- Available Now may only be turned on by a verified doctor (`verified_at not null`); providers can turn it on but it only signals "চেম্বারে আছি" to connected pharmacies, never the marketplace.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `doctors` | `available_now bool`, `available_now_until timestamp null`, `next_available_label` | index `(available_now, specialty)` for matching |
| `appointments` | `doctor_id`, `scheduled_at`, `status`, `mode`, `serial_no`, `care_case_id` | index `(doctor_id, scheduled_at)` |
| `followups` | `doctor_id`, `status`, `priority` | index `(doctor_id, status, priority)` |
| `specialist_requests` / `specialist_request_recipients` | `status`, `target_doctor_id` | |
| `consultations` | `doctor_id`, `state`, `fee`, `created_at` | |
| `prescriptions` | `doctor_id`, `status='draft'` | drafts count |
Read-only page; no own tables.

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/doctor/dashboard` | — | `DoctorDashboardResource { today[], counts{waiting,done,incoming,followupRed,followupAll,drafts}, earnedTodayGross, plan }` | `doctor` (self) / assistant (no money fields) |
| PATCH | `/api/v1/doctor/availability` | `{ available_now: bool }` | `DoctorResource` | `DoctorPolicy@update` (self) |

## 7. Backend responsibilities (not visible on screen)
- Single aggregate query service `DoctorDashboardService` (counts with indexed queries; cache 30 s per doctor, bust on appointment/followup events).
- Assistant role must not receive `earnedTodayGross` (hide money in the Resource by policy).
- Scheduler `doctors:expire-available-now` every 5 min: set `available_now=false` when `available_now_until` passed (default 3 h after switch-on) or the doctor has no active session — avoids paid "এখনই" bookings that nobody joins.
- Event `DoctorAvailabilityChanged` → refresh patient/pharmacy doctor lists cache.
- Audit: availability toggles (actor, at, value) — needed when a no-show dispute happens.

## 8. Integrations with other modules
- Reads appointments (queue-serial), consultations (earnings-plans), followups, specialist requests, prescriptions (drafts).
- `available_now` is read by patient booking (`docs/patient/doctors-booking.md`), pharmacy Care Desk booking and specialist matching.

## 9. Edge cases
- Doctor works across midnight (online 9:30–11:30 PM): "today" uses Dhaka timezone; late slots after 00:00 belong to the next day.
- Switching demo accounts in the prototype remounts pages; in the real app each login is one doctor.
- Provider with no chamber today → empty state "আজ কোনো সিরিয়াল নেই".

## 10. Open questions
- Auto-expiry time for Available Now (3 h default?) and whether a doctor can be "available" with no online chamber.
- Should "আজকের আয়" show gross or net of platform fee?

## 11. Prototype reference
`src/portals/doctor/Dashboard.jsx`, `routes.jsx` (`menuFor`, account switcher), `lib.js` (`TYPE_LABEL`, `APPT_MAP`); actions `doc_setAvailableNow`, `doc_switch`, `doc_ensureDemo`; demo accounts d1 / d2 / p1; tour id `doc-plan`.
