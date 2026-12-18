# AI-কে জিজ্ঞেস — Patient AI care (patient-mode engine)
**Portal:** Patient · **Menu:** ডাক্তার ও AI → AI-কে জিজ্ঞেস (also Home card "সমস্যা বলুন — AI সাহায্য করবে") · **Routes:** `/patient/doctors?tab=ai` · **Who:** patient / guardian for a family member · **Plan/add-on:** Free = 3 AI checks per month; Plus/Care = unlimited (rules-only triage must stay free — see §4) · **MVP phase:** 2

## 1. What it does
The **most conservative mode** of the shared care engine. The patient picks who it is for, says the problem (complaint chips জ্বর / কাশি / পেট খারাপ / মাথাব্যথা / অ্যালার্জি / ব্যথা / অ্যাসিডিটি / বুক ব্যথা / র‍্যাশ, free text, or 🎤 voice), confirms profile facts prefilled from the record ("এই তথ্য ঠিক আছে?": age, sex, weight, allergies, long-term conditions, current medicines, pregnancy), answers one question at a time (big chips হ্যাঁ / না / জানি না, steppers), and gets one of three outcomes: 🟢 **ঘরে যত্ন** (advice + warning signs + "কাছের ফার্মেসিতে ফার্মাসিস্টের সাথে কথা বলুন" + optional check-in), 🟠 **ডাক্তার দেখান** (suggested specialty → doctor list → book & pay; AI summary goes with the booking), 🔴 **জরুরি** (999 / 16263, nearest hospitals, **no booking**). It never shows a diagnosis, medicine names or doses. The result is saved as a Care Case that stays with the patient unless shared.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Step কার জন্য | family member chips | pick |
| Step সমস্যা | complaint chips, text, mic (demo fills "দুই দিন ধরে জ্বর, গা ব্যথা") | next |
| Profile prefill card | "এই তথ্য ঠিক আছে?" rows; edit inline (age, weight, allergies, pregnancy) | ঠিক আছে |
| Question card (`QuestionCard`) | one question; progress; red answer stops immediately | answer |
| Result card | coloured header (🟢/🟠/🔴 + long label), why (plain Bangla), কারণ, যা করবেন (advice, not on red), danger signs ("এগুলো হলে সাথে সাথে হাসপাতালে যান"), disclaimer | per level actions |
| 🟢 actions | কাছের ফার্মেসি (PtDrawer list + map, "কেস শেয়ার করুন"), check-in দরকার নেই / ১২ / ২৪ ঘণ্টা পর, "তবুও ডাক্তার দেখাতে চাই" | share / check-in |
| 🟠 actions | doctor list filtered by specialty (online now / earliest slot, fee, rating, BMDC) → BookSheet | book |
| 🔴 actions | tel:999, tel:16263, nearest hospitals with distance + call | call |
| History | past AI checks with level + case link ("কেস দেখুন") | open |
| Free limit card | "এ মাসের ৩টি ফ্রি AI চেক শেষ" → plans | upgrade |

## 3. User flows
1. Nasrin → for Ayaan (7 y) → "পাতলা পায়খানা" → prefill (24 kg, no allergy, no meds) → questions: কত দিন (3), কতবার (9), রক্ত/আম (না), পানিশূন্যতা (না), বমি (না), পানি খেতে পারছে (হ্যাঁ), খারাপ হচ্ছে (না).
2. Engine → 🟠 "দিনে ৮ বারের বেশি পাতলা পায়খানা", specialty শিশু (age < 12).
3. Server saves Care Case (`opened_by=patient_ai`, status `ai`, share code `AYN482`) + timeline "AI চেক — রোগীর অ্যাপ … · প্রোফাইল থেকে আগের তথ্য নেওয়া" and "নিয়মে যাচাই — 🟠 ডাক্তার দেখান (…) · বিভাগ: শিশু".
4. "ডাক্তার দেখান" → Dr. Nusrat (শিশু) → video → pay bKash → appointment linked to the case → doctor sees the copilot without re-asking.
5. 🟢 headache case → check-in 12 h → push "কেমন আছেন?" → answer feeds the case.
6. 🟢 → "কাছের ফার্মেসি" → Shifa → "কেস শেয়ার করুন" → case appears in Shifa's Care Desk with all answers (`care_case_shares`); pharmacist decides OTC there.
7. Chest pain chip → `chestPain=yes` preset → red immediately → no questions, 999.

## 4. Business rules
- **Red-flag rules first, AI second.** Same fixed rules as every portal (see doctor/ai-assistant.md §4); any red → stop asking, no medicine, no booking, emergency card. Emergency never goes to the online marketplace.
- Patient sees 3 levels: engine `review` (ফার্মাসিস্ট দেখবেন) maps to 🟢 ঘরে যত্ন with "ask a pharmacist" wording.
- **No medicine names or doses** in patient mode: `suggestOtc` returns nothing; reasons mentioning current meds become "এখন অন্য ওষুধ চলছে — নতুন কোনো ওষুধের আগে ফার্মাসিস্টকে বলুন"; the LLM summary is filtered for drug names.
- Never show "AI confidence %"; completeness % + missing items only.
- Prefill: known facts (allergies, conditions, current meds from active Rx + own meds, pregnancy for F 15–49) are **not re-asked**; the patient can correct them, and corrections are offered to save to the profile.
- AI picks a specialty route (Pediatrics if < 12, Gynecology if pregnant, else Medicine) — never a "best doctor".
- Case privacy: `patient_ai` cases are visible only to the patient/guardian until (a) shared to a pharmacy, (b) attached to a booking (doctor), or (c) shown at a counter via share code / phone + OTP.
- Disclaimer on every screen: "AI সহায়তা — এটা চিকিৎসা বা রোগ নির্ণয় নয়". If AI is unavailable → rules-only ("গাইডেড প্রশ্নে চালিয়ে যান").
- Quota: Free = 3 checks per **calendar month** (count by year+month). **A safety requirement: the red-flag question flow must never be blocked by the quota** — when the limit is hit, run rules-only (no LLM summary) instead of blocking (prototype blocks the whole flow).

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `care_cases` | `opened_by_type='patient_ai'`, `opened_by_user_id`, `patient_id`, `mode='patient'`, `share_code char(6) unique`, `status`, `urgency enum(green,review,yellow,red)`, `complaint`, `complaints json`, `answers json`, `reasons json`, `completeness`, `missing json`, `specialty`, `vitals json`, `ai_summary`, `follow_up json {hours,due,status,sms}`, `rules_version` | cross/care-case |
| `care_case_events` | timeline rows | |
| `care_case_shares` | `care_case_id`, `pharmacy_id`, `shared_by_user_id`, `via enum(app_share,code,otp)`, `at`, `revoked_at` | |
| `ai_checks` (optional view) | `patient_id`, `care_case_id`, `level`, `at` | prototype `pat_aiChecks` is derivable from care_cases; keep a view for quota counting |
| `ai_runs` | see doctor/ai-assistant.md | |
| `hospitals` | emergency list (shared with community directory) | `lat/lng`, `phone`, `emergency bool` |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/patient/ai/prefill?for=` | — | `{ rows[], answers{}, skip[] }` | `actFor` |
| POST | `/api/v1/patient/ai/next-question` | `{ for, complaints[], text, answers{} }` | `{ question?, red_hit, completeness }` | `actFor` |
| POST | `/api/v1/patient/ai/checks` | `PatientAiCheckRequest { for, complaints[], text, answers{}, profile_edits? }` | `PatientCareResultResource { case_id, level, why, reasons, advice[], danger[], specialty, summary, share_code }` | `actFor`; quota → rules-only |
| GET | `/api/v1/patient/ai/checks?for=` | — | history | `actFor` |
| POST | `/api/v1/patient/care-cases/{id}/check-in` | `{ hours: 0\|12\|24 }` | case | owner |
| POST | `/api/v1/patient/care-cases/{id}/share` | `{ pharmacy_id }` | share | owner |
| GET | `/api/v1/patient/nearby-pharmacies?lat=&lng=` | — | pharmacies (open now, distance) | patient |
| GET | `/api/v1/patient/emergency-hospitals?lat=&lng=` | — | hospitals | public |

## 7. Backend responsibilities (not visible on screen)
- PHP `CareEngine` (identical rules to `src/lib/careEngine.js`, golden-tested) runs on the server for the final result; the client may run a copy for instant UI but the saved case is server-computed.
- `PatientAiCheckService::store` transaction: case + 2 timeline rows + quota count; then dispatch `GenerateAiSummary` (queue `ai`) unless red or quota exceeded (rules summary used).
- Check-in scheduler `care-cases:check-in` every 10 min: `follow_up.due` passed and status scheduled → push + SMS "কেমন আছেন? ভালো / একই / খারাপ"; answer খারাপ → suggest doctor; new danger sign → red/emergency.
- Share event `CareCaseShared` → pharmacy Care Desk notification "রোগী কেস শেয়ার করেছেন".
- Audit: case creation, shares, counter access by code/OTP (who opened).
- Never log raw free text to third-party analytics.

## 8. Integrations with other modules
- Doctors booking (case travels via `recentOpenCase` 24 h / explicit `caseId`), Pharmacy Care Desk (shared case, counter OTC), Doctor copilot, Follow-ups/check-ins, Me (plan quota, consent `ai_summary`), Community (none — no AI cases posted).

## 9. Edge cases
- Answers contradict profile (says no allergy but profile has Penicillin) → profile value kept and shown; patient edit requires confirm.
- Patient abandons mid-way → no case saved (or saved as draft `incomplete` — open question).
- Child under 5 + repeated vomiting → red even if everything else is fine.
- Guardian runs a check for a member they are no longer linked to → 403.

## 10. Open questions
- Free-plan quota must not block emergency triage — confirm "rules-only after limit" behaviour (prototype shows only the upgrade card).
- Should `pat_consent.aiSummary = off` stop the AI summary from travelling to the doctor? Prototype always attaches the open case created in the last 24 h.
- Store abandoned checks?
- Voice input vendor for Bangla.

## 10b. স্বাস্থ্য সহকারী চ্যাট (added 2026-11-13)
- The AI tab now opens as a **chat** (default) with a **ধাপে ধাপে** switch (old form; the guided tour uses `?tab=ai&mode=steps`). Same engine: red flags first, one question at a time, the SAME result card (home care / pharmacist / doctor booking / 999), same quota rule (emergency check never blocked).
- Input: text, 🎤 voice (demo fills a sentence; real app = Bangla speech-to-text), 📷 photo (`accept="image/*" capture`). After a photo the bot asks "ছবিতে কী দেখাচ্ছেন?" → ত্বক/র‍্যাশ · চোখ · কাটা/ক্ষত/পোড়া · রিপোর্ট/প্রেসক্রিপশন. It never names a disease from a photo; it asks the red-flag questions for that body part.
- New complaints in the engine: `eye` (red: vision loss / injury / chemical; yellow: severe pain, >3 days) and `wound` (red: bleeding not stopping / deep; yellow: animal bite → rabies vaccine today, infection signs); advice + danger signs added. Rash words widened (মুখে কিছু উঠেছে, ফুসকুড়ি).
- Photos are saved on the Care Case (`photos: [{ name, src, kind }]`, demo = small JPEG data URL; real = private upload) and shown as thumbnails in the doctor's case package (`doctor/common.jsx CasePackage`) before/at the call. Text typed during the questions is appended to the complaint for the doctor.
- Real build: vision model returns {body part, urgency hints} only; images encrypted, visible to the patient and doctors the patient books; consent line under the photo button.

## 11. Prototype reference
*(chat)* `src/portals/patient/HealthChat.jsx` (`HealthChat`, `AiHub`), `AiAssistant.jsx` (exported `Result`), `lib/careEngine.js` (eye / wound), `doctor/common.jsx` (photo thumbnails), `tour/scripts.js` (mode=steps).

`src/portals/patient/AiAssistant.jsx` (`AiAssistant`, result component, `History`, `AiLabel`), `src/ui/CareQuestion.jsx`, `src/lib/careEngine.js` (`assess`, `prefillFromProfile`, `questionsFor`, `PATIENT_LEVEL`, `levelFor`, `WHY_PATIENT`, `dangerSigns`, `adviceFor`, `suggestSpecialty`); actions `upsertCase`, `pat_saveAiCheck`, `pat_shareCase`; seeds CC-10321 (🟠 booked Dr. Nusrat), CC-10322 (🟢 + 12 h check-in), `pat_aiChecks` AI-20/21; tours `pt-ai-entry`, `pt-ai-result`, `pt-ai-pharmacist`.

## আপডেট ২০২৬-১১-১৫: চ্যাটে "বুক করে দাও"

- **ফলাফলের পরেও কথা চলে।** লেখার ঘর থাকে, আর চারটা চিপ দেখায়: বুক করে দাও, কেন এমন হচ্ছে, কোন ডাক্তার দেখাব, অনলাইনে চাই।
- **ডাক্তার প্রস্তাব:** AI বিভাগের একজন ডাক্তার প্রস্তাব করে (আগে খালি সময় অনুযায়ী)। "হ্যাঁ" চাপলে বুকিং শিট খোলে, কেস সাথে যায়।
- **বিভাগ এখন উপসর্গ দেখে ঠিক হয়:** চোখ, চর্মরোগ, হৃদরোগ, হাড়, সার্জারি। বিভাগের ডাক্তার না থাকলে স্পষ্ট লেখা দেখায়, আর "সব দেখুন" চাপলে ডাক্তার খোঁজার পাতা সেই বিভাগে ফিল্টার করা অবস্থায় খোলে।
- **পুরো নিয়ম:** [../cross/ai-care-booking-flow.md](../cross/ai-care-booking-flow.md)।

- **২০২৬-১১-১৫: আরও কম প্রশ্ন, পরের ধাপ স্পষ্ট।**
  - রোগী লেখায় যা বলে দেন, সেই প্রশ্ন আর জিজ্ঞেস করা হয় না (`answersFromText`, careEngine):
    - কত দিন, যেমন "২ দিন", "এক সপ্তাহ", "গতকাল থেকে"।
    - থার্মোমিটারের মাপ ৯৯–১০৭, তবে শুধু যখন বাক্যে জ্বরের কথা আছে। "১০০ টাকা", "500 mg", "৩৫ বছর" কখনো তাপমাত্রা হিসেবে ধরে না।
    - চ্যাটে দেখায় কী বোঝা গেছে: "বুঝেছি: জ্বর · ৫ দিন, ১০২°F"।
  - **বিপদচিহ্নের প্রশ্ন সবসময় জিজ্ঞেস করা হয়।** "বাকি সব না" এক চাপে দেওয়ার বোতাম ইচ্ছা করে রাখা হয়নি।
  - 🟠 ফলাফলের ওপরে **"পরের ধাপ"** কার্ড (`NextDoctor`, `data-tour="pt-ai-next"`):
    - বিভাগ আর সবচেয়ে আগে খালি ডাক্তার (`pickDoctorFor`, চ্যাটের "বুক করে দাও"-এর একই বাছাই)।
    - এক চাপে "এই ডাক্তার বুক করুন"।
    - নিচে আগের মতোই পুরো তালিকা।
