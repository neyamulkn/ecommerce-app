# হোম ও রিমাইন্ডার — Home, dose reminders, adherence, check-ins, PRN
**Portal:** Patient · **Menu:** হোম · রিমাইন্ডার · **Routes:** `/patient`, `/patient/reminders?tab=today|week|mine|settings` · **Who:** patient (self + family members as guardian); caregiver (read reminders if consent `caregiver_family`) · **Plan/add-on:** Free (SMS/WhatsApp reminders = Plus perk) · **MVP phase:** 2

## 1. What it does
Home is the patient's day: quick actions (ওষুধ খুঁজুন · ডাক্তার দেখান · AI-কে জিজ্ঞেস), the AI entry card, today's doses per family member with one-tap "খেয়েছি", follow-up check-in (ভালো / একই / খারাপ), next appointment, Rx ending soon ("রিফিল"), alerts (pharmacy wants to see your Rx, waited medicine is back, order updates, lab report ready) and the community link. Reminders shows adherence (৭ দিনে কতটা নিয়মমতো খেয়েছেন), today's schedule by time-of-day, own reminder time per dose (clinical instruction unchanged), skip with reason, as-needed (SOS/PRN) medicines with max/day and min gap, medicines added by the patient, refill subscriptions and channel settings.

### Medicine journey (2026-11-14, from the "মেডিসিন অ্যালার্ট পরিকল্পনা" chat)
- **Paper Rx photo → reminders:** upload → "মিলিয়ে নিন" opens **প্রেসক্রিপশন থেকে যা পড়া গেছে** — each line with what was read, clear lines ticked ("পরিষ্কার পড়া গেছে"), an unclear one ("১+?+১") is **never guessed**: the patient taps what the paper says; the button stays "১টা লাইনে ডোজ বেছে দিন" until then. "রিমাইন্ডার চালু করুন" → `pat_reviewUpload(id, items)` stores the lines with times from the pattern; `usePatient` adds them as a paper Rx to `doseList` from that day ("কাগজের Rx" badge). Demo reader; real build: OCR → parser → master match, same confidence rule.
- **আমার দিনের রুটিন** (Reminders → সেটিং): breakfast / lunch / dinner / sleep once → every dose's reminder = meal − 30 min (খাবারের আগে), + 15 min (পরে), − 45 (খালি পেটে), sleep − 30 (শোয়ার আগে). Stored as `pat_timePrefs.__routine`; a time set by hand for one dose still wins; the doctor's slot is unchanged ("ডাক্তার: …" shown).
- **Home:** **পরের ওষুধ** card at the top (all medicines due at that time, one "সবগুলো খেয়েছি"); **পরিবারের ওষুধ বাকি** when a family member's dose is an hour late and unmarked (caregiver setting on) with ফোন করুন / ওঁর সময়সূচি; **কোর্স শেষ** for 2 days after a course ends (+ ডাক্তার দেখান); **আবার দেখানোর সময়** from 1 day before to 2 days after the Rx follow-up date (+ সিরিয়াল নিন); BP / diabetes medicines show "BP লিখুন / সুগার লিখুন" → Records → vitals.
- Reminders page today tab now has **৩০ মি. পরে** (snooze) next to খেয়েছি / বাদ দেব; the snooze message says ৩০ মিনিট everywhere.
- Not built: pharmacy-verified Rx pushed to the patient app (needs the POS sale ↔ patient link on the server); supply-based "৩ দিনে শেষ হবে" (needs quantity bought).

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Home quick tiles | ওষুধ খুঁজুন / ডাক্তার দেখান / AI-কে জিজ্ঞেস | navigate |
| Alerts strip | access requests, stock back, due doses, orders, quotes, lab ready | open |
| Today's doses card | per member chips; per dose: name (badge "নিজে যোগ"), time | "খেয়েছি" · ⋯ পরে মনে করান · খাইনি / ভুলে গেছি · Skip (SkipSheet with reason) · undo |
| Check-in card | "কেমন আছেন?" ভালো / একই / খারাপ (big buttons) → red: "এখনই ডাক্তার দেখান" | answer |
| Next appointment, Rx ending | summary cards | open |
| Reminders: adherence ring + 7-day bars | taken / missed / unsure | — |
| Reminders: today by slot (সকাল/দুপুর/সন্ধ্যা/রাত) | dose rows; time edit FormPopover "রিমাইন্ডারের সময় বদলান" | খেয়েছি / edit time |
| PRN section | SOS meds: "নেওয়া হলো" with gap/max check | log |
| My meds (AddMedSheet FormDrawer) | name (catalog or free text), dose, times, days or ongoing, PRN with max/day + min gap, note | add / stop |
| Settings | App / SMS / WhatsApp / Caregiver toggles; refill reminder ৩/৫/৭ দিন আগে | save |

## 3. User flows
1. Doctor issues Rx with schedule (08:00/14:00/22:00) → patient app shows doses from start date for `days`.
2. 08:00 push "Napa 500 — ১টা, খাবারের পরে"; patient taps "খেয়েছি" → dose log `taken` (double tap ignored).
3. "পরে মনে করান" → `snoozed` until +15 min → push again.
4. Skip with reason ("ডাক্তার বন্ধ করতে বলেছেন") → `skipped` — **not counted as missed** in adherence.
5. Patient changes 22:00 → 23:00 "রিমাইন্ডারের সময় বদলানো হয়েছে — ডাক্তারের নির্দেশনা একই থাকবে".
6. Follow-up due → check-in card → "খারাপ" → doctor's follow-up queue (red) + patient sees "এখনই ডাক্তার দেখান".
7. PRN Napa: max 4/day, gap 6 h → logging a 5th or within gap → warning "এখন নেওয়া ঠিক নয় — শেষবার … আগে নিয়েছেন".
8. Refill: Rx with `refill_allowed` ending in N days (setting) → reminder "ওষুধ শেষ হয়ে আসছে" → one-tap order or subscription.

## 4. Business rules
- Dose key = `(prescription_id|medication_id, item_index, scheduled_time, date)`; statuses `taken`, `missed`, `snoozed (until)`, `skipped (reason)`. Unanswered after a grace window (e.g. 2 h) becomes `missed` automatically on the server (for adherence) — UI shows "নিশ্চিত না" until then.
- Adherence % (7 days) = taken ÷ (taken + missed) × 100; skipped and unknown are excluded. < 80% → hint "রিমাইন্ডারের সময় বদলে দেখুন".
- Personal reminder time never edits the prescription; doses shift only for notifications.
- PRN: enforce `max_per_day` and `min_gap_hours`; warn, never block (patient safety info), and never suggest extra doses. Nitroglycerin-type notes ("৩ বারে না কমলে হাসপাতালে যান") are shown as written by the patient/doctor.
- Self-added medicines are labelled "নিজে যোগ" and never shown to pharmacies as an Rx.
- Caregiver alerts only when `caregiver_family` consent is on; SMS/WhatsApp channels require plan perk (Plus) — App push is free.
- Check-in answer priority: ভালো → green, একই → yellow, খারাপ → red; red always shows danger signs + 999/16263.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `dose_logs` | `id`, `patient_id`, `source_type enum(prescription,medication)`, `source_id`, `item_index`, `scheduled_time time`, `dose_date date`, `status enum(taken,missed,snoozed,skipped)`, `snooze_until`, `skip_reason`, `logged_by_user_id`, `at` | unique `(patient_id, source_type, source_id, item_index, scheduled_time, dose_date)` |
| `reminder_time_prefs` | `patient_id`, `source_type`, `source_id`, `item_index`, `clinical_time`, `my_time` | |
| `reminder_prefs` | `user_id`, `app bool`, `sms bool`, `whatsapp bool`, `caregiver bool`, `refill_days_before tinyint(3,5,7)` | |
| `patient_medications` | `id`, `patient_id`, `medicine_id null`, `name`, `dose_text`, `times json`, `days null`, `start_date`, `is_prn bool`, `max_per_day`, `min_gap_hours decimal`, `note`, `active` | soft "stop" = active false |
| `prn_logs` | `patient_id`, `source_ref`, `name`, `taken_at` | |
| `followups` | patient answers write here (see doctor/followups.md) | |
| `notifications` | in-app list (alerts strip) | cross/notifications-sms |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/patient/home?for=` | — | `PatientHomeResource { doses_today[], checkin?, next_appt?, rx_ending[], alerts[] }` | `actFor` |
| GET | `/api/v1/patient/doses?for=&date=` | — | `DoseResource[]` | `actFor` |
| PUT | `/api/v1/patient/doses` | `LogDoseRequest { key, status: taken\|missed\|snoozed\|skipped, reason? }` | `DoseResource` | `actFor` |
| DELETE | `/api/v1/patient/doses/{key}` | — (undo) | 204 | `actFor` |
| GET | `/api/v1/patient/adherence?for=&days=7` | — | `{ pct, taken, missed, days[] }` | `actFor` |
| PUT | `/api/v1/patient/reminder-times` | `{ slot_key, my_time }` | pref | `actFor` |
| GET/PUT | `/api/v1/patient/reminder-prefs` | prefs | prefs | self |
| GET/POST/PUT | `/api/v1/patient/medications[/{id}]` | `PatientMedicationRequest` | resource | `actFor` |
| POST | `/api/v1/patient/medications/{id}/stop` | — | resource | `actFor` |
| POST | `/api/v1/patient/prn-logs` | `{ for, source_ref, name }` | `{ log, warning? }` | `actFor` |
| POST | `/api/v1/patient/checkins` | `{ for, prescription_id, answer }` | `FollowupResource` | `actFor` |

## 7. Backend responsibilities (not visible on screen)
- `DoseScheduleService` builds doses from issued prescriptions (start = issue date, `days`, schedule, SOS excluded) + own medications + time prefs; same service for app and SMS jobs.
- Scheduler `reminders:dose` every minute (queue `notifications`): due doses not logged → push (and SMS/WhatsApp if plan + pref); snoozed doses re-sent at `snooze_until`; caregiver push if consent.
- Scheduler `doses:mark-missed` hourly: unlogged doses older than grace → `missed` (system actor).
- Scheduler `reminders:refill` daily 09:00: Rx with refill allowed ending within `refill_days_before` → push "ওষুধ শেষ হয়ে আসছে — অর্ডার দিন".
- Check-in answer → `FollowupAnswered` event (doctor queue; red → doctor push).
- Audit: guardian actions on a member's doses (who logged).
- Performance: home endpoint cached per user 30 s; doses computed for today only.

## 8. Integrations with other modules
- Prescriptions (schedule source), Follow-ups (check-ins), Medicines (refill/order), Waitlist (alerts), Lab (report ready), Notifications/SMS, Community link.

## 9. Edge cases
- Patient in a different timezone (abroad caregiver) → schedule stays Asia/Dhaka for the patient; caregiver sees patient time.
- Rx superseded → old doses stop from supersede date.
- Two caregivers mark the same dose → first wins; second sees "আগেই খেয়েছেন বলে রাখা".
- Offline phone → logs queued locally, synced with original timestamps.

## 10. Open questions
- Snooze length: slice uses 15 min, Home menu says "৩০ মিনিট পর" — pick one.
- Auto-missed grace window length.
- SMS reminders cost (Plus only? per-SMS charge?).

## 11. Prototype reference
`src/portals/patient/Home.jsx`, `Reminders.jsx`, `Care.jsx` (`PrnSection`, `SkipSheet`, `AddMedSheet`, `MyMedsList`, `SubsSection`), `common.jsx` (`dosesFor`, `adherence`, `slotOfTime`, `rxDaysLeft`, `rxEnd`); actions `pat_logDose`, `pat_skipDose`, `pat_undoDose`, `pat_setTimePref`, `pat_setPrefs`, `pat_saveMyMed`, `pat_removeMyMed`, `pat_takePrn`, `pat_checkin`; seeds `pat_doseLog` (seedDoseLog), `pat_myMeds` MM-1…3, `pat_prnLog`; tour id `pt-ai-entry`.

## আপডেট ২০২৬-১১-১৪ — মাসিক প্যাকেট কার্ড

- Home-এ `MyPackets`: নিজের বা পরিবারের সদস্যের ফার্মেসি-প্যাকেট দেখায় (কবে, কী কী ওষুধ, কত টাকা)। তারিখের ৫ দিন আগে থেকে "ঠিক আছে" / "এ মাসে লাগবে না" বাটন আসে (`pk_reply`)। রেডি হলে সবুজ লেখা দেখায়। ওষুধ বদলাতে হলে দোকানে ফোন করতে হয়।
