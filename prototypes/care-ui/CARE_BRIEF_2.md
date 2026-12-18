# Care v2 — one AI care engine for all portals + who-pays booking accounts

Builds on CARE_BRIEF.md (already implemented: pharmacy Care Desk loop, rural provider flow).

## A. Booking & payment by booker type (owner decision)
| Booker | Default | Trusted (verified + connected + doctor allows) | Who collects from the patient |
|---|---|---|---|
| Patient (self) | Pay at booking (bKash/Nagad/card, demo) — held by platform until visit done | — (patients are never on credit) | — |
| Pharmacy → doctor | Pay at booking | Postpaid on account within a credit limit set by the doctor | Pharmacy (POS service line "ডাক্তার ভিজিট ফি") |
| Doctor / rural provider → doctor | Pay at booking | Postpaid on account within limit | Referring doctor/provider (their own chamber cash) |
- Doctor setting per partner (Doctor portal → Partners / "পার্টনার ও বাকি"): বাকিতে বুকিং চালু/বন্ধ, সীমা (৳), শোধের সময় (সাপ্তাহিক/মাসিক). New/unverified partners can't be enabled.
- Over limit or overdue → booking falls back to "আগে টাকা দিন" with a clear message.
- Ledgers kept separate per relation: Pharmacy↔Doctor, Doctor↔Doctor, Patient→Doctor (via platform), Platform fee. Never mixed with medicine sales.
- Statements: both sides see the same running statement (date, patient, consult, fee, paid/due), "স্টেটমেন্ট ডাউনলোড" (demo), "শোধ করুন" (bKash/bank demo) on the payer side, "পেয়েছি" on the doctor side.
- NO patient wallet top-up (Bangladesh e-money licensing risk; chats decided "no wallet now"). Patient pays per booking. Patient "credit" exists only from refunds (doctor no-show → refund or credit for next booking).
- Refund/no-show: doctor didn't join → full refund (or booker credit); patient no-show → doctor's policy; nobody joined in 15 min → auto-cancel (demo button).
- ~~Platform fee: keep the existing demo 10% from the doctor side, clearly labelled "নমুনা — চূড়ান্ত নয়" (open question).~~
  **বদলেছে → এখন:** প্রতি বুকিংয়ে একটাই প্ল্যাটফর্ম ফি, কখনো দুই দিক থেকে না। কে দেবেন তা প্ল্যান অনুযায়ী (যেমন ফ্রি ডাক্তার হলে ডাক্তারের পাওনা থেকে কমিশন; প্ল্যানওয়ালা বুকারের মাসিক ফ্রি বুকিং)। সব অঙ্ক Admin → "ফি ও প্ল্যান" (`adm_fees`) থেকে আসে, কোডে বসানো নয়। দেখুন `docs/cross/plans-addons-fees.md`।

## B. Pharmacy consult service fee (setting)
- Pharmacy Settings (and Care Desk ⚙): চালু/বন্ধ, amount ৳, when: শুধু অনলাইন ডাক্তার বুক করলে / প্রতিটা কেয়ার কেসে.
- Shown to the patient before confirm; separate receipt line "পরামর্শ সেবা ফি"; waivable per case with a reason (logged).
- It's the pharmacy's own income (Finance: income category "সেবা ফি"), separate from doctor fee and medicine sales.
- Reuse/extend the existing `pc_careSettings` from CARE_BRIEF v1.

## C. One AI care engine, portal-specific permissions
- Move the triage/question/red-flag/summary logic from `src/portals/pharmacy/care/rules.js` into a shared module `src/lib/careEngine.js` (pharmacy keeps importing it). Same questions + red flags; `mode` param: 'patient' | 'pharmacy' | 'provider' | 'doctor'.
  - patient: most conservative — self-care advice + next step only, NO medicine names/doses; prefills age/sex/weight/allergies/current meds/pregnancy from the patient profile and asks only what's missing.
  - pharmacy: OTC options (pharmacist decides) — as now.
  - provider: recommendation (not Rx) + specialist route.
  - doctor: copilot summary, interactions/dose checks (existing AiAssistant).
- One Care Case continues across portals: a patient's AI case (status `ai`) can be shown at the pharmacy (patient shares it / Rx code / phone+OTP) or travels with the booking to the doctor — no re-asking.

## D. Patient portal: AI → online doctor
- Patient home / Doctors: "সমস্যা বলুন — AI সাহায্য করবে" → complaint chips / text / 🎤 → profile prefill card ("এই তথ্য ঠিক আছে?") → one-question-at-a-time → result card:
  - 🟢 ঘরে যত্ন advice + warning signs + "কাছের ফার্মেসিতে ফার্মাসিস্টের সাথে কথা বলুন" (opens nearby pharmacies / map) + optional follow-up check-in.
  - 🟠 suggested specialty → doctor list filtered (online now / earliest slot, fee, rating, BMDC) → mode (ভিডিও / অডিও / লিখিত) → pay → booked; AI summary attached for the doctor.
  - 🔴 emergency (999/16263, nearest hospitals), no booking.
- Rx arrives in the patient app → send to a pharmacy of their choice / find nearby stock.
- Label everywhere: "AI সহায়তা — এটা চিকিৎসা বা রোগ নির্ণয় নয়".
- Reuse the existing patient AiAssistant.jsx / Doctors.jsx booking & payment, upgrade rather than duplicate.

## E. Demo data
- Doctor Dr. Mahmudul: partners — Shifa Pharmacy (বাকি চালু, সীমা ৳৫,০০০, ৳১,৬০০ due, weekly), Lakeside Pharma (আগে টাকা — not verified), provider Md. Abdur Rahim (বাকি চালু, সীমা ৳৩,০০০, one overdue → blocked example).
- Statement rows for each; one refund (doctor no-show) → patient credit ৳৫০০.
- Patient Nasrin: an AI case 🟠 → booked & paid video with Dr. Nusrat; another 🟢 self-care case with follow-up.
- Shifa service fee setting: চালু, ৳৩০, শুধু অনলাইন ডাক্তার বুক করলে.

## F. UX
- Overlay kit only (UI_PATTERNS.md / OVERLAYS_API.md). Payment confirm = Modal; partner credit settings = FormPopover/FormDrawer; statement = DetailDrawer.
- Mobile-first, Bangla-first, light + dark. Patient portal overlays stay inside the phone frame (use PtModal/PtDrawer wrappers in patient/common.jsx).
- Help entries for new pages; extend the `care` tour or add a `patient-care` step set to the patient tour.
