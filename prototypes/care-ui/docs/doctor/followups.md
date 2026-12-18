# ফলো-আপ — Follow-ups (doctor side)
**Portal:** Doctor · **Menu:** ফলো-আপ (Follow-ups) · **Routes:** `/doctor/followups` · **Who:** physician, specialist, provider (receives follow-ups of assisted consults) · **Plan/add-on:** Free; "AI খোঁজ" method uses `ai_clinical` add-on · **MVP phase:** 2

## 1. What it does
After an Rx is issued, a check-in is scheduled with the Rx's follow-up protocol (when, how, what to ask, when to escalate). Patients answer ভালো / একই / খারাপ (app, SMS link, or AI chat). Answers land here sorted by **priority colour — which patient to look at first, not a diagnosis**: 🔴 জরুরি, 🟡 দেখুন, 🟢 ভালো আছেন. The doctor calls, books a follow-up consult (fee rule applied: free window / follow-up fee), edits the protocol, or marks "দেখা হলো".

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Tabs | রোগীর উত্তর (n) · সামনে (n) · কী জিজ্ঞেস করবে (n issued Rx) · দেখা হয়েছে (n) | switch |
| Answer card | patient, method (অ্যাপে/SMS/AI খোঁজ/নিজে), Rx id or "প্রেসক্রিপশন ছাড়া", answer, priority badge | রোগীকে কল (tel) · ফলো-আপ বুক (FormPopover: আজ/আগামীকাল/২ দিন পর, time, ভিডিও/চেম্বার) · রিপোর্ট (DetailDrawer) |
| Report DetailDrawer | AI/report text ("✓ Symptoms improved ⚠ …") | রোগীকে কল · দেখা হলো |
| Upcoming card | due date, ask list | ডেমো: রোগীর উত্তর (simulate) |
| Protocol FormDrawer | per issued Rx: days, method, ask (লক্ষণ কেমন, ওষুধ ঠিকমতো খাচ্ছেন কি, পার্শ্বপ্রতিক্রিয়া, তাপমাত্রা, BP, সুগার), escalate (লক্ষণ বাড়লে, নতুন বিপদচিহ্ন, ওষুধে সমস্যা, ২৪ ঘণ্টায় উত্তর না দিলে) | save |

## 3. User flows
1. Rx issued with `follow_up_days=5`, method `ai` → `followups` row `scheduled`, `due_date = issue date + 5`.
2. On due date the dispatcher sends the check-in on the chosen channel ("আপনি কেমন আছেন? ভালো / একই / খারাপ").
3. Patient answers in app (`pat_checkin`) or SMS reply → row `answered`, `priority` from answer (ভালো → green, একই → yellow, খারাপ → red) and escalation rules (new warning symptom → red).
4. Doctor sees red first → calls or books a follow-up consult → row `consult_booked`; the new appointment carries `followup_id` and fee rule.
5. Or "দেখা হলো" → `reviewed`. If the treatment really ended, one optional tap instead: "চিকিৎসা শেষ? সেরে গেছেন / রেফার করেছি" → `reviewed` + `outcome` (`cured` | `referred`), copied to the Rx; shown in "দেখা হয়েছে", the doctor's patient file and the patient's history ("শেষ"). A chronic patient just gets "দেখা হলো" (2026-11-23).
5a. A scheduled follow-up past its date with no answer shows "উত্তর আসেনি — খোঁজ নেওয়া বাকি" + কল in "সামনে" — a task, never a "failed treatment" label.
6. Assisted consult (provider sat with patient): the follow-up's owner is the **provider** (`doctor_id = provider`, `prescribed_by_id = specialist`); the provider escalates to the prescriber if needed. Case timeline: "ফলো-আপ N দিন পর — ফিরে যাবে <provider>-এর কাছে".

## 4. Business rules
- Priority is a **triage colour for ordering work**, never shown as a diagnosis. AI follow-up text must say "AI did not suggest medicine — escalated" on red; AI never changes doses or suggests medicines in follow-ups.
- Red answers (খারাপ / new warning symptom / possible adverse reaction) trigger an immediate push + SMS to the doctor (or provider) and show the patient the danger signs + "জরুরি হলে 999 / 16263".
- "No response in 24h" escalation: if selected and no answer 24 h after dispatch → priority yellow, status `answered` with `answer=null`, report "উত্তর আসেনি".
- Booking from a follow-up uses `FeeRuleService` (free inside `free_window_days`, else follow-up fee within 30 days); payment rules as normal booking (online prepay).
- Only the follow-up owner (doctor or provider) can review/book; prescriber can view if different.
- One follow-up row per Rx protocol; patient app "Patient app check-in" answers attach to the matching scheduled row instead of creating duplicates (prototype creates a new row — see Open questions).

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `followups` | `id`, `prescription_id null`, `care_case_id null`, `patient_id`, `doctor_id` (owner), `prescribed_by_id null`, `due_date`, `method enum(notification,message,ai,doctor,app)`, `status enum(scheduled,sent,answered,reviewed,consult_booked,cancelled)`, `ask json`, `escalate json`, `answer enum(ভালো,একই,খারাপ) null` (store code `good,same,worse`), `priority enum(green,yellow,red) null`, `report text`, `sent_at`, `answered_at`, `reviewed_at`, `reviewed_by` | index `(doctor_id, status, priority)`, `(due_date, status)` |
| `followup_messages` | `followup_id`, `direction in/out`, `channel`, `body`, `at` | SMS/AI transcript |
| `appointments.followup_id` | link to booked consult | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/doctor/followups?tab=queue\|due\|done` | — | `FollowupResource[]` (grouped by priority) | owner |
| PATCH | `/api/v1/doctor/followups/{id}` | `UpdateFollowupRequest { due_date?, method?, ask?, escalate? }` | `FollowupResource` | owner |
| POST | `/api/v1/doctor/followups/{id}/review` | — | `FollowupResource` | owner |
| POST | `/api/v1/doctor/followups/{id}/book` | `{ when, mode: video\|chamber }` | `AppointmentResource` (fee rule applied) | owner |
| PATCH | `/api/v1/doctor/prescriptions/{id}/followup-protocol` | `{ days, method, ask[], escalate[] }` | `PrescriptionResource` | prescriber |
| POST | `/api/v1/followups/inbound-sms` | gateway webhook `{ from, body }` | 204 | signed webhook |

## 7. Backend responsibilities (not visible on screen)
- Scheduler `followups:dispatch` hourly (queue `notifications`): rows `scheduled` with `due_date <= today` and local time ≥ 09:00 → send per method (push / SMS with short link / AI chat session) → `sent`.
- Scheduler `followups:no-response` hourly: `sent` and `sent_at + 24h` passed with escalate "No response in 24h" → yellow.
- `FollowupAnswerService` maps answer + escalate rules → priority; red → event `FollowupRedFlag` → push/SMS to owner + patient danger-sign message.
- AI follow-up (add-on) runs the shared care engine questions + red flags first; AI only summarises; never recommends medicine.
- Audit: protocol changes, review, booking from follow-up.
- Same mechanism serves pharmacy OTC case follow-ups (24h/48h/3d in Care Desk) — keep one `followups` table with `owner_type` if pharmacy cases are added.

## 8. Integrations with other modules
- Rx builder (creates rows), Patient app home check-in card (answers), Care Case (timeline, provider return), Queue/booking (follow-up consult), Notifications/SMS.

## 9. Edge cases
- Patient answers twice → last answer wins, history kept in `followup_messages`.
- Rx superseded → old follow-up cancelled, new one scheduled.
- Patient has no smartphone → SMS reply digits "১ / ২ / ৩" accepted.
- Provider account inactive → follow-up falls back to prescriber.

## 10. Open questions
- SMS reply format and cost (who pays SMS for follow-ups — platform or doctor plan?).
- Should pharmacy OTC follow-ups share this table (owner_type pharmacy) or stay in Care Desk?
- Prototype `pat_checkin` always inserts a new followups row (id from the same `FU` counter) instead of answering the scheduled one — confirm intended behaviour.

## 11. Prototype reference
`src/portals/doctor/Followups.jsx`; `lib.js` (`PRIORITY`, `FU_METHODS`, `ASK_OPTIONS`, `ESCALATE_OPTIONS`, `OPTION_BN`); actions `doc_afterIssue` (creates row, provider return), `doc_setFollowup`, `doc_simulateAnswer`, `bookAppointment`; patient `pat_checkin`; seeds `followups` FU-25…FU-31 in `src/mock/care.js`.
