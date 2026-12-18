# Consult room — video (third party) + messages & "তথ্য চাই" (ours)
**Portal:** cross (patient, doctor, rural provider, pharmacy) · **Routes:** `/room/:apptId?as=patient|provider|pharmacy`; doctor: `/doctor/consult/:apptId` (মেসেজ tab) · **Who:** everyone on an online booking · **MVP phase:** 2

## 1. What it does
Every online booking (video / audio / লিখিত) gets ONE message thread shared by the doctor and whoever is with the patient (the patient, a rural provider at the patient's home, or a pharmacy counter). Text, photos and reports go before, during and after the call. The doctor can tap **"তথ্য চাই"** (জ্বর · প্রেশার · সুগার · অক্সিজেন · নাড়ি · ওজন · ছবি) — the other side gets a card, measures, types numbers (coloured like স্বাস্থ্য মাপা) or takes a photo; the answer lands in the chat AND in the Care Case vitals/photos. Video is a third-party room embedded in our page (no app, no Google account); the messages never leave our system.

**Decision: why not Google Meet?** Needs Google accounts and links outside our control, no per-booking access, no audio-only fallback control, no record in the patient file, privacy of medical data. Embed an SDK instead (open-source Jitsi / LiveKit self-hosted, or Daily / 100ms / Agora pay-per-minute). Our server creates a room per booking and gives short-lived tokens only to the booked people.

## 2. Screens
| Screen | Purpose | Main action |
|---|---|---|
| Room page (phone: ভিডিও | মেসেজ switch with unread dot; desktop: side by side) | video + thread for patient / provider / pharmacy | join, শুধু অডিও, end |
| Doctor workspace → মেসেজ | same thread + "তথ্য চাই" chips (multi-select → "চাই (n)") | ask |
| Request card | fields to fill (BP two numbers, sugar + when, numbers with colour), photo | ডাক্তারকে পাঠান |
| Patient VideoRoom | thread under the call (refund/no-show demo kept) | message |
| Pharmacy Care Desk (waiting for doctor) | "কল ও মেসেজ" button | open room |
| Provider → বিশেষজ্ঞ → আমার অনুরোধ | "বুক হওয়া কল" list | কল ও মেসেজ |

## 3. User flows
1. Rural provider books Dr. X for a patient at home → both in the room → doctor taps জ্বর + ছবি → provider measures 102.5°F (amber "নজর রাখুন"), photographs the rash → doctor sees it in chat and in the case → issues Rx (assisted) or refers.
2. Patient booked alone, no thermometer → doctor asks → patient answers "মাপা হয়নি" by message, or goes to the nearest pharmacy (স্বাস্থ্য মাপা) and the reading joins the case.
3. After the call the patient sends a report photo within the free follow-up window; after the window the thread is read-only ("নতুন সিরিয়াল নিন").

## 4. Business rules
- Thread opens at booking, closes `freeWindowDays` after the visit (doctor's setting) or on cancel; history stays forever in the record.
- Who answers requests = who sits with the patient: provider (case opened by p…), pharmacy (booked at a counter, not "patient's own phone"), else the patient.
- Readings are rated with the same thresholds as স্বাস্থ্য মাপা; red values show a red chip to the doctor (no automatic action).
- No direct phone numbers shown (masked call via the platform when audio fails).
- Video recording: off by default; only with explicit consent from both.

## 5. Data
| Table | Key columns |
|---|---|
| `consult_threads` | `appointment_id` (unique), `opened_at`, `closes_at` |
| `consult_messages` | `id`, `thread_id`, `sender_type (doctor,patient,provider,pharmacy,system)`, `sender_id`, `kind (text,photo,file,info_request,info_reply,system)`, `body`, `fields json`, `values json`, `reply_to`, `media_id`, `created_at`, `read_at` |
| `consult_media` | private file storage (encrypted), linked to the Care Case |
| `video_rooms` | `appointment_id`, `provider`, `room_name`, `created_at`, `ended_at`, `duration_s` |

## 6. API
`GET /api/v1/consults/{appt}/messages` · `POST /api/v1/consults/{appt}/messages` `{ text | media }` · `POST /api/v1/consults/{appt}/info-requests` `{ fields[] }` (doctor) · `POST /api/v1/consults/{appt}/info-requests/{id}/answer` `{ values, media? }` · `POST /api/v1/consults/{appt}/video-token` → `{ provider, room, token, expires }`. Realtime: Laravel Reverb / Pusher channel `consult.{appt}` (private, booked members only).

## 7. Backend responsibilities
Room + token creation per booking; webhook for call start/end (no-show rules use it); push/SMS for new message and info request; merge answers into the Care Case; media virus scan + resize; closing job at window end; audit of who read what.

## 8. Integrations
Booking & payments (no-show), Care Case (vitals/photos), Rx (assisted), স্বাস্থ্য মাপা (thresholds), notifications/SMS, AI copilot (can summarise the thread for the doctor).

## 9. Edge cases
Weak network → audio-only → masked phone call; message sent while offline → queued; two requests open → each answered separately; patient alone without devices → "মাপা হয়নি" + nearest pharmacy link.

## 10. Open questions
Video vendor choice & cost per minute; recording policy; message window length per plan; voice notes.

## 11. Prototype reference
`src/mock/slices/consult.js` (`cs_threads`, `cs_send`, `cs_requestInfo`, `cs_answerInfo`, `sideOf`, `INFO_FIELDS`), `src/ui/ConsultChat.jsx`, `src/Room.jsx` (`VideoStage`), `src/lib/image.js`, `doctor/Consultations.jsx` (chat pane), `patient/Doctors.jsx` (VideoRoom), `pharmacy/CareDesk.jsx` (WaitingDoctorPanel), `doctor/Specialists.jsx` (MyRequests calls), route in `main.jsx`.

## আপডেট ২০২৬-১১-১৫: অনলাইন কল সহজ

**ডাক্তার (ফোনে):**
- **কলের নিচে "কথা চলতে চলতে Rx লিখুন":** এক চাপে প্রেসক্রিপশন লেখার জায়গায় যায়।
- **অন্য ট্যাবে থাকলে ওপরে সবুজ বার থাকে:** "কল চলছে · নাম · ভিডিও", সাথে "ফিরুন" আর লাল "কল শেষ"। ফলে কল কখনো চোখের আড়ালে যায় না।
- **Rx দেওয়ার পর** "দেখা শেষ — পরের কল: নাম · সময়" দেখায়, যদি আজ আরেকটা টাকা দেওয়া কল থাকে। এক চাপে এখনকার কল শেষ হয় আর পরের কলের ঘর খোলে।

**রোগী:**
- **হোমে কলের কার্ড:** অনলাইন কলের ১ ঘণ্টা আগে থেকে (রিমাইন্ডার SMS-এর সময় থেকে) শুরুর ৪০ মিনিট পর পর্যন্ত বেগুনি কার্ড দেখায় (`CallSoon`)।
  - সময় গুনে গুনে কমে: "৩৪ মিনিট পরে" থেকে "এখন — ডাক্তার অপেক্ষায়"।
  - দুটো ছোট পরামর্শ থাকে: শান্ত জায়গা আর চার্জ; নেট দুর্বল হলে "শুধু অডিও"।
  - এক চাপে "এখন যোগ দিন"।
- **সরাসরি লিংক:** `/patient/doctors?tab=appts&join=<apptId>` খুললে সোজা কলের ঘর খোলে। রিমাইন্ডার SMS-এর লিংকও এখানে আনা যায়।
