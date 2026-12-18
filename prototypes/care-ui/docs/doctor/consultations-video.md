# পরামর্শ (কল) — Consultations: video / audio / written, assisted video, workspace
**Portal:** Doctor · **Menu:** পরামর্শ (কল) (Consultations) · **Routes:** `/doctor/consult` (list), `/doctor/consult/:apptId` (workspace) · **Who:** physician, specialist (online + chamber); provider (chamber workspace; joins specialist calls as assistant) · **Plan/add-on:** Free; AI tab needs `ai_clinical` · **MVP phase:** 2

## 1. What it does
One workspace per appointment. It opens the Care Case that came with the booking (AI summary, answers, vitals, attachments) so the doctor does not ask everything again, runs the call (video → "শুধু অডিও" fallback on weak network → plain phone call with masked number), keeps a chat with the patient or the person sitting with them (pharmacist at the counter = assisted, or rural provider = assisted video), records vitals/notes, embeds the Rx builder and finishes the consultation. Modes: **ভিডিও**, **শুধু অডিও**, **কেস রিভিউ / লিখিত উত্তর** (async, no call) and **চেম্বার**.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| List | tabs চলছে (n) · আগের (n); "নতুন রোগী দেখা" → picker → in-room walk-in | open workspace |
| Video pane | patient (+ "পল্লী চিকিৎসক" / "ফার্মাসিস্ট (দোকান থেকে)" / "নিজের ফোনে"), mic, camera, ভিডিও ⇄ শুধু অডিও, ফোন কল (audio), কল শেষ | call controls |
| Unpaid banner | "ফি এখনো দেননি — টাকা দিলে কল শুরু হবে" | — (call blocked) |
| Weak network banner | "নেটওয়ার্ক দুর্বল হলে … শুধু কথায় চালিয়ে যান" | switch to audio |
| Tabs | রোগী (case summary, AI summary, past Rx, reports) · Vitals (BP, pulse, temp, SpO₂, weight, glucose, notes, attachments) · Rx (embedded builder) · মেসেজ (chat + quick asks "প্রেশার আবার মাপুন", "SpO₂ দেখান"…) · AI (copilot) | save |
| Footer | "দেখা শেষ করুন" | finish |
| Review mode | written answer field (no video) | send answer |

## 3. User flows
**A. Online video booked by a patient (prepaid)**
1. Patient paid at booking → consultation `PAID`; appointment `confirmed`.
2. Doctor opens workspace → server `startVisit`: creates the visit (copies case complaint, meds, notes, vitals numbers, attachments), appointment → `in`, consultation → `IN_PROGRESS`, video room token issued.
3. Network weak → doctor taps "শুধু অডিও" → `call_mode=audio`, system chat row "নেটওয়ার্ক দুর্বল — অডিও-অনলি কলে বদলানো হয়েছে".
4. Doctor writes Rx in the Rx tab → issue (rx-builder.md) → toast "প্রেসক্রিপশন দেওয়া হয়েছে — Rx কোড রোগীর কাছে গেছে".
5. "দেখা শেষ করুন" → appointment `done`, visit `done`, consultation `COMPLETED` → settlement pipeline (earnings-plans.md).
**B. Assisted video from a pharmacy counter (Care Desk)**
6. Pharmacy booked with `join=shop`; on start the chat opens with "আসসালামু আলাইকুম ডাক্তার, <pharmacy> থেকে বলছি — রোগী পাশে বসে আছেন। AI সারাংশ আর vitals কেসে আছে।" (only when the case was opened by that pharmacy; `join=sms` → patient joins on own phone, no assistant line).
7. Rx issued → "Rx এসেছে" at that pharmacy (with consent) → POS.
**C. Assisted video from a rural provider**
8. Case opened by provider (p1) → chat hello from provider with attachments list; video shows "+ পল্লী চিকিৎসক". Rx prints "Assisted by …"; follow-up returns to the provider.
**D. Written case review**
9. Mode `review` → no call/auto-cancel; doctor reads the case and writes the answer (`case_review_text`), optionally an Rx; patient/provider notified "Case review উত্তর এসেছে".
**E. Chamber**
10. Chamber appointment → workspace opens on Vitals tab; no video; finish marks cash paid.

## 4. Business rules
- **Payment before start:** online modes cannot start unless consultation `state in (PAID)` or appointment is `on account` within the doctor's credit limit. Server rejects `start` with 409 otherwise. Chamber is exempt (cash after visit).
- Consultation state machine: `AWAITING_PAYMENT → PAID → IN_PROGRESS → COMPLETED → SETTLEMENT_PENDING → SETTLED`; exceptions `PATIENT_NO_SHOW`, `DOCTOR_NO_SHOW`, `REFUND_PENDING → REFUNDED`, `CANCELLED`. Only the server moves states; the doctor's buttons call intents (start, finish, report no-show).
- Auto-cancel: video/audio bookings with `auto_cancel=true` where **nobody joined** within `refund.auto_cancel_min` (default 15) minutes of the slot → cancelled + full refund (see earnings-plans.md). Review mode never auto-cancels.
- Who is "with" the patient is derived on the server from `care_cases.opened_by` and `appointments.join_mode`; never from the client.
- The phone fallback dials through a masked/bridge number; the doctor never sees the patient's real number and vice versa.
- Chat/visit content is clinical data: visible to the doctor, the patient (and guardian), and the assisting pharmacy/provider only for that visit.
- Emergency during a call → doctor uses referral (emergency) — the platform never keeps an emergency on the online marketplace.
- One visit per appointment (idempotent start).

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `consultation_visits` | `id`, `appointment_id unique`, `doctor_id`, `patient_id`, `care_case_id`, `mode`, `call_mode enum(video,audio,phone) null`, `assist enum(provider,pharmacy) null`, `assist_party_id`, `status enum(active,done)`, `complaint`, `history`, `notes`, `vitals json {bp,pulse,temp,spo2,weight,glucose}`, `prescription_id`, `review_text`, `started_at`, `ended_at` | |
| `visit_messages` | `visit_id`, `sender_type enum(doctor,patient,pharmacy,provider,system)`, `sender_id`, `body`, `attachment_file_id`, `sent_at` | index `(visit_id, sent_at)` |
| `visit_attachments` | `visit_id`, `file_id`, `source enum(case,chat,doctor)` | |
| `call_sessions` | `visit_id`, `provider (agora/twilio/jitsi)`, `room_id`, `doctor_joined_at`, `patient_joined_at`, `assistant_joined_at`, `ended_at`, `fallback_count` | evidence for no-show/auto-cancel |
| `consultations` | `appointment_id unique`, `state`, … | earnings-plans.md |
| `appointments` | `join_mode enum(shop,sms) null`, `auto_cancel bool` | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/doctor/consultations?tab=active\|history` | — | `VisitListResource[]` | doctor |
| POST | `/api/v1/doctor/appointments/{id}/visit/start` | — | `VisitResource { visit, case, copilot, call: {token, room} }` | `ConsultationPolicy@start` (paid/on-account) |
| PATCH | `/api/v1/doctor/visits/{id}` | `UpdateVisitRequest { complaint, history, notes, vitals{} }` | `VisitResource` | doctor (owner) |
| POST | `/api/v1/doctor/visits/{id}/call-mode` | `{ call_mode: video\|audio }` | `VisitResource` | doctor |
| POST | `/api/v1/doctor/visits/{id}/phone-bridge` | — | `{ bridge_number }` | doctor |
| GET/POST | `/api/v1/doctor/visits/{id}/messages` | `{ body, file? }` | `MessageResource` | doctor; patient/assistant via their own portal endpoints |
| POST | `/api/v1/doctor/visits/{id}/review-answer` | `{ text }` | `VisitResource` | doctor (review mode) |
| POST | `/api/v1/doctor/appointments/{id}/finish` | — | `AppointmentResource` | doctor |
| POST | `/api/v1/calls/webhook` | provider callback (join/leave) | 204 | signed webhook |

## 7. Backend responsibilities (not visible on screen)
- `VisitService::start` transaction: lock appointment, check payment, create visit (copy case data, numeric vitals from text "101–102°F" → "101"), set appointment `in`, consultation `IN_PROGRESS`, create `call_sessions`, add assistant hello message.
- Video provider integration; join/leave webhooks write `call_sessions` — these are the **evidence** for `DOCTOR_NO_SHOW`, patient no-show and auto-cancel.
- Scheduler `appointments:auto-cancel` every minute (queue `payments`): online, paid, `auto_cancel`, status confirmed/waiting, slot + N min passed, no join recorded → `NoShowService::handle(appt, who='auto', refund_to='source')`. Logged to `automation_logs` ("AP-… — ১৫ মিনিটে কেউ যোগ দেননি → বাতিল, পুরো টাকা ফেরত").
- Broadcasting channel `visit.{id}` for chat and call state.
- Events: `ConsultationStarted` (patient push "ডাক্তার যুক্ত হয়েছেন"), `ConsultationCompleted` (→ settlement job, follow-up nudges), `CallModeChanged`.
- Audit: start/finish, call mode switches, phone-bridge use, review answers.
- Recording: none by default (privacy); if added later it needs explicit consent.

## 8. Integrations with other modules
- Care Case (input + timeline), Rx builder (embedded), Earnings (state machine), Pharmacy Care Desk (assisted, Rx back to POS), Patient app (join link, chat, Rx), Provider (assisted), AI assistant (copilot tab).

## 9. Edge cases
- Patient on 2G: audio fallback; if audio fails → phone bridge; still the same visit.
- Doctor finishes without Rx → allowed (advice only); visit summary still sent.
- Unpaid pharmacy booking (counter fee not yet collected) → `AWAITING_PAYMENT`; start blocked until POS line or bKash link is paid.
- Call drops and reconnects → same room; `fallback_count` increments.
- Doctor joins late but within 15 min → no auto-cancel; after → auto-cancel already refunded; a later join must be refused.

## 10. Open questions
- Video vendor (Agora / Twilio / Jitsi self-hosted) and data costs for rural users.
- Patient no-show policy (prototype hard-codes "50% charged") — per-doctor setting?
- Max wait for written review answers (SLA) and refund if the doctor never answers.

## 11. Prototype reference
`src/portals/doctor/Consultations.jsx` (`Consultations`, `Workspace`), `common.jsx`; actions `doc_startVisit`, `doc_saveVisit`, `doc_sendChat` (demo auto-reply), `doc_setCallMode`, `doc_finishAppointment`, `doc_reviewAnswer`; seeds `doc_visits` VS-301, VS-305 (provider case CC-10291), VS-310 (Shifa assisted, CC-10294); `src/ui/AutoRunner.jsx` (auto-cancel).
