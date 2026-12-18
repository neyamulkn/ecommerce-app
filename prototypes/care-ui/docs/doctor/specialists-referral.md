# বিশেষজ্ঞ / আসা রেফারেল — Specialist network, referral, hospital & emergency
**Portal:** Doctor · **Menu:** বিশেষজ্ঞ (physician, provider) / আসা রেফারেল (specialist) · **Routes:** `/doctor/specialists?case=` · **Who:** provider & physician (ask/book), specialist (respond, case review), all (referrals) · **Plan/add-on:** Free; referring Free provider/doctor pays `fee.referrer` when booking a Pro doctor · **MVP phase:** 3

## 1. What it does
When a case is beyond the current clinician, they send it up: a **rural provider → specialist** (usually assisted video with the patient sitting beside the provider), or a physician → specialist / second opinion. Three ways: **সময় বুক** (pick a verified doctor of the suggested specialty and a slot), **অনুরোধ পাঠান** (Specialist Request broadcast to eligible verified doctors whose published fee is within the budget; they reply "Available to consult" with their published fee — no bidding), **খুঁজে দিন** (filtered search). Unavailable doctor → direct request. Specialists see "আসা কেস" and can respond or write a case review. A separate tab handles **রেফার ও দ্বিতীয় মতামত**: hospital referral, **emergency referral** (never routed to the online marketplace) and second-opinion letters with a printable summary.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Tabs | বিশেষজ্ঞকে জিজ্ঞেস করুন · আমার পাঠানো · রেফার ও দ্বিতীয় মতামত (specialist: আসা কেস · রেফার…) | switch |
| Case picker | pick existing Care Case or "নতুন কেস" (patient picker → case created by the clinician) | select |
| Way selector | সময় বুক · অনুরোধ পাঠান · খুঁজে দিন | — |
| Doctor list | specialty route (from engine: শিশু / গাইনি / মেডিসিন), online-now, fee, rating, BMDC ✓ | book / direct request ("সময় জানালে বুক করতে পারবেন") |
| Request form | specialty, modes (Video / Case review), within (e.g. "২ ঘণ্টা"), budget ৳lo–hi | send |
| Booking Modal "আগে টাকা — তারপর বুকিং" | who pays (রোগী দেবেন / আমি দেব), settle (আগে টাকা দিন / বাকিতে (হিসাবে) or "বাকি — বন্ধ" + reason), `FeeBreakdown` (ডাক্তারের ফি + প্ল্যাটফর্ম বুকিং ফি = মোট) | confirm |
| My requests | status open/responded/booked/cancelled, responses with when/fee/mode | choose response → book · cancel (confirm) |
| Specialist inbox | open requests for my specialty / directed to me | "আমি দেখতে পারব" FormPopover (when, mode ভিডিও/কেস দেখা, note) · "কেসের লিখিত উত্তর" FormDrawer |
| Referrals | list (hospital / emergency / second opinion, to, reason, summary, status sent/reached) | new referral form · print/PDF letter · "পৌঁছেছে" |

## 3. User flows
**A. Provider → specialist (assisted video)**
1. Provider (p1) sees a 7-year-old with fever 4 days + vomiting; AI (provider mode) → 🟠 "বড় ডাক্তার দেখানো দরকার — Assisted video / Case review বুক করুন".
2. "বড় ডাক্তার দেখান" → case `CC-…` (opened_by provider) → Specialists with `?case=`.
3. "অনুরোধ পাঠান": Pediatrics, Video + Review, within 2 h, budget ৳500–1000 → request to eligible verified doctors (`notified[]`); case `status=specialist`, timeline "Specialist Request পাঠানো — Pediatrics".
4. Dr. Nusrat replies "আজ ৮:২০ PM · ৳800 · video"; Dr. Tanvir "এখনই · ৳400".
5. Provider picks Dr. Nusrat → booking modal: patient pays (provider collects in chamber) or provider pays; settle prepay or on account (if Dr. Nusrat allowed credit for p1) → `PAID` → slot locked; case timeline "Dr. Nusrat Jahan বুক হয়েছে — Video · ৳800 (…)".
6. At 8:20 PM provider joins with the patient (assisted). Rx shows "Assisted by Md. Abdur Rahim"; follow-up returns to provider.
**B. Specialist inbox**
7. Specialist sees the request → "আমি দেখতে পারব" (published fee auto) → response stored.
8. Review mode → "কেসের লিখিত উত্তর" → case `review` saved, timeline "Case review — Dr X: …", provider notified.
**C. Referral**
9. Doctor opens referral form (or toggles referral inside Rx) → type hospital / emergency / second opinion, to (e.g. NIDCH Mohakhali), reason → summary auto-built (name, age, diagnosis, vitals) → `sent`; printable letter.
10. Emergency → toast "Emergency referral পাঠানো — রোগীকে এখনই হাসপাতালে যেতে বলুন"; no booking, no payment; patient sees 999 / 16263 + nearest hospitals.

## 4. Business rules
- Eligible responders: `type != provider`, `verified`, specialty match (Medicine also matches General Physician), not the requester; with budget → published fee (video or review) inside `[lo, hi]`.
- **Fixed published fees, no bidding**: the response fee is always the doctor's current published fee for that mode; doctors cannot type a price.
- AI picks a **specialty route, never a "best doctor"**. Doctor order shown: preferred → connected → others; ties by earliest availability, not rating.
- **No payment → no start** (prepay) or on-account per partner terms (partners-credit.md). Booking fee per the ONE fee rule with booker = referring provider/doctor (`fee.referrer` if the booked doctor is Pro and the referrer is on Free).
- Doctors **never earn commission on referrals** ("Doctor referral never earns commission").
- **Emergency never goes to the online marketplace**: a red case cannot create a specialist request or booking; only hospital/emergency referral.
- Specialist requests expire (`within` window) → status `expired`; booked request closes other responses.
- Case access: the specialist sees the case only after being notified (recipient) or booked; full detail after booking.
- Referral summary contains the minimum necessary data; sharing to a hospital outside the platform is printed/PDF given to the patient (no data sent externally without consent).

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `specialist_requests` | `id`, `type enum(broadcast,direct)`, `care_case_id`, `patient_id`, `from_doctor_id`, `target_doctor_id null`, `specialty`, `modes json`, `within_minutes`, `budget_min`, `budget_max`, `status enum(open,responded,booked,cancelled,expired)`, `note`, `expires_at` | index `(specialty, status)` |
| `specialist_request_recipients` | `request_id`, `doctor_id`, `notified_at`, `seen_at` | who was asked |
| `specialist_responses` | `request_id`, `doctor_id`, `when_at`/`when_label`, `fee` (snapshot of published), `mode`, `note`, `chosen bool`, `responded_at` | unique `(request_id, doctor_id)` |
| `referrals` | `id`, `doctor_id`, `patient_id`, `care_case_id`, `prescription_id`, `type enum(hospital,emergency,second_opinion)`, `to_name`, `to_facility_id null`, `reason`, `summary`, `status enum(sent,reached,closed)`, `letter_file_id` | |
| `care_cases` | `status` (specialist, doctor, referred…), `review_text`, `review_by`, `review_at` | cross/care-case |
| `appointments` | `referred_by`, `booker_type=provider|doctor`, `booker_id`, `paid_by`, `settle` | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/doctor/specialists?specialty=&case_id=` | — | `DoctorCardResource[]` (fee by mode, available_now, next slot, BMDC, preferred/connected flag) | doctor/provider |
| POST | `/api/v1/doctor/care-cases` | `{ patient_id, complaint, vitals?, notes? }` | `CareCaseResource` | doctor/provider |
| POST | `/api/v1/doctor/specialist-requests` | `SpecialistRequestRequest { care_case_id, specialty, modes[], within, budget[lo,hi] }` | `SpecialistRequestResource` | doctor/provider; 422 if case urgency red |
| POST | `/api/v1/doctor/specialist-requests/direct` | `{ doctor_id, care_case_id, mode, note }` | request | doctor/provider |
| POST | `/api/v1/doctor/specialist-requests/{id}/cancel` | — | request | requester |
| POST | `/api/v1/doctor/specialist-requests/{id}/responses` | `{ when, mode, note }` | response (fee from profile) | recipient specialist |
| POST | `/api/v1/doctor/specialist-bookings` | `SpecialistBookingRequest { doctor_id, care_case_id, patient_id, mode, when, paid_by, settle, method?, request_id?, response_doctor_id? }` | `AppointmentResource` + fee snapshot | requester; terms + payment checked |
| POST | `/api/v1/doctor/care-cases/{id}/review` | `{ text }` | case | booked/recipient specialist |
| GET/POST | `/api/v1/doctor/referrals` | `ReferralRequest { patient_id, care_case_id?, type, to, reason }` | `ReferralResource` | doctor |
| PATCH | `/api/v1/doctor/referrals/{id}` | `{ status }` | referral | owner |
| GET | `/api/v1/doctor/referrals/{id}/letter` | — | PDF | owner, patient |

## 7. Backend responsibilities (not visible on screen)
- `SpecialistMatchingService` selects recipients (eligibility + budget) and stores them; event `SpecialistRequestCreated` → push/SMS to recipients ("নতুন কেস — Pediatrics, ২ ঘণ্টার মধ্যে").
- `SpecialistBookingService::book` transaction: booking terms (prepay/account) under lock, platform fee snapshot (`PlatformFeeService`), quota consume, appointment (`confirmed`, `auto_cancel` for live modes), consultation `PAID`/`AWAITING_PAYMENT`, partner statement rows, request `booked` + chosen response, case status/assigned doctor + ONE timeline row.
- Scheduler `specialist-requests:expire` every 5 min → `expired`, notify requester "কেউ সাড়া দেননি — শর্ত ঢিলা করুন বা সরাসরি অনুরোধ করুন".
- Emergency referral event `EmergencyReferralCreated` → patient SMS with 999/16263 and hospital; admin metric; no marketplace action.
- Audit: request, responses, booking (payer, settle), referral creation, case review.

## 8. Integrations with other modules
- Care Case (cross), AI engine (provider mode route), Partners/booking accounts, Earnings/fees, Consultations (assisted), Rx builder (referral toggle, assisted-by), Follow-ups (return to provider), Pharmacy Care Desk (same booking service with `bookedBy` pharmacy).

## 9. Edge cases
- Specialist responds after the request is booked by someone else → 409, response ignored.
- Requester books a non-responder directly → allowed (direct booking).
- Budget excludes everyone → UI suggests widening or a GP alternative (prototype: Dr. Tanvir "Alternative: General physician").
- Case becomes red mid-flow (new answers) → requests auto-cancelled, emergency path shown.
- Patient pays the provider cash but provider chose "রোগী দেবেন" → the provider still prepaid the platform or is on account; record `paid_by` truthfully.

## 10. Open questions
- Should specialists be able to decline with a reason (helps provider)?
- Second-opinion pricing (prototype uses kind `second_opinion` with fee ৳400 and paidBy pharmacy credit).
- Hospital directory: community `hospitals` table vs a real facility master?
- Request expiry default if `within` is not set.

## 11. Prototype reference
`src/portals/doctor/Specialists.jsx`; `src/mock/slices/doctor.js` (`doc_createSpecialistRequest` with demo auto-responders, `doc_respondRequest`, `doc_bookSpecialist`, `doc_directRequest`, `doc_cancelRequest`, `doc_reviewAnswer`, `doc_addReferral`, `doc_setReferralStatus`, `bookingTerms`, `bookingFeeFor`); `src/lib/careEngine.js` (`suggestSpecialty`, `inSpecialty`, `providerAdvice`); seeds `specialistRequests` SR-77 (p1 → Pediatrics, booked Dr. Nusrat), `careCases` CC-10291, `doc_referrals` RF-09 (NIDCH).
