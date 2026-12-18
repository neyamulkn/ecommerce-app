# Counter Care → Online Doctor → Rx back — brief

Real-life story: a patient tells the pharmacist (or a পল্লী চিকিৎসক) "২–৩ দিন জ্বর, ওষুধ দিন". The app asks the right questions, checks danger signs, suggests safe OTC options (human decides), and when it's complex lets them book an online doctor right there; the doctor's Rx comes back to the same counter's POS. One Care Case follows the patient end to end.

## Rules from the product chats (must keep)
- Not an "AI doctor": decision support. Never diagnose, never prescribe, never finish a sale. Pharmacist: অনুমোদন / বদলান / ডাক্তারে পাঠান.
- Fixed red-flag rules run BEFORE AI; on hit → stop, no medicine, urgent path. 4 levels: 🟢 নিজে যত্ন · 🟡 ফার্মাসিস্ট দেখবেন · 🟠 ডাক্তার দেখান · 🔴 জরুরি (no sale, 999/16263, nearest hospital, referral slip).
- Show "তথ্য কতটা পূর্ণ %" + missing items. Never show diagnosis or "AI confidence %".
- Antibiotic/steroid/Rx-only blocked without a clinician route. Recommendation order: need → generic → safety → stock (never "because in stock").
- AI picks a specialty route, never "best doctor". Doctor order: preferred → connected → others. Fixed published fees, no bidding.
- Payer chosen at request: রোগী / ফার্মেসি. No payment → no start. bKash/Nagad/card; no wallet. Doctors never earn on medicine sales.
- Consult types: ভিডিও · শুধু অডিও · কেস রিভিউ (async) · Assisted video (patient sits with pharmacist/provider).
- Emergency never goes to the online marketplace.
- Rural provider: same engine; writes "পরামর্শ" (not Rx); "বড় ডাক্তার দেখান" → assisted video; Rx shows "Prescribed by Dr X (BMDC) · Assisted by <provider>"; follow-up returns to the provider.
- One Care Case timeline; pharmacies see only their own cases (+ cases explicitly shared to them).
- If AI unavailable → "গাইডেড প্রশ্নে চালিয়ে যান" (rules-only).
- Bangla first; voice input demo.

## Gaps to fix (from code review)
1. Care Desk lists ALL cases → filter to this pharmacy's cases (openedBy === pharmacy id, or shared to it). Provider cases stay in the doctor portal; patient-ai cases stay with the patient unless shared.
2. Doctor issues Rx for a case → case status `rx_ready`, Rx access auto-granted to the booking pharmacy (bookedBy) with the patient's consent captured at booking, pharmacy notification "Rx এসেছে — <patient>", and Care Desk shows "Rx লোড করুন POS-এ" (rxToPos) in one tap. After the sale → case `dispensed` → `closed` (or follow-up).
3. POS keeps `caseId` from Care Desk / Rx → sale.caseId, case timeline "বিক্রি হয়েছে INV-…".
4. Visit fee when patient pays at counter: add a POS service line "ডাক্তার ভিজিট ফি — Dr X" (non-stock, no discount) OR send a bKash pay link to the patient's phone (demo). Create the doctor's consult record as PAID (paidBy patient|pharmacy) like doc_bookSpecialist does. Pharmacy service fee: a shop setting "পরামর্শ সেবা ফি" (default off, ৳০) — clearly marked as an undecided business rule (open question), not a commission on medicine.
5. Follow-up: OTC case follow-up (24h/48h/3d) → shows in Care Desk "ফলো-আপ" tab on the due day with demo patient replies ভালো / একই / খারাপ (খারাপ → suggest doctor; নতুন বিপদ → জরুরি); queued SMS demo.
6. Remove the hard-coded provider chat line on pharmacy cases (doctor.js startVisit) — make it depend on openedBy.
7. Remove the duplicate timeline entry when booking from Care Desk.
8. Booking: add mode "শুধু অডিও" and "কেস রিভিউ (লিখিত উত্তর)"; patient join options: "এই দোকানের ফোন/ট্যাবে" (assisted) or "রোগীর ফোনে লিংক SMS".
9. POS: a "রোগীর সমস্যা? (AI)" entry button (gated by ai_care add-on; locked + upgrade prompt otherwise). Route /pharmacy/care-desk also gated.
10. Help entry for /pharmacy/care-desk; add to simple mode for pharmacist; new tour `care` (ফার্মাসিস্ট: জ্বরের রোগী → প্রশ্ন → OTC → POS; then a case → online doctor → Rx ফিরে আসে → POS).

## UX (non-tech friendly, mobile-first)
- One screen, 3 steps with a progress bar: ১ কে · ২ কী সমস্যা · ৩ ফলাফল.
- Step 2 questions one at a time as big tap chips (হ্যাঁ / না / জানি না, numbers with steppers), adaptive; complaint chips (জ্বর, কাশি, পেট খারাপ, মাথাব্যথা, অ্যালার্জি, ব্যথা…) + free text + 🎤 (demo).
- Step 3 = one colour card with the level, plain-Bangla reason, "যা করবেন" next-best-action buttons. Danger signs listed in red for the patient to know.
- Printable advice slip (Bangla) and referral slip — real printable layouts (reuse Receipt print style).
- Desktop: case detail opens in a DetailDrawer so the queue stays visible; mobile: full sheets (use the overlay kit — UI_PATTERNS.md / OVERLAYS_API.md).

## Demo data (realistic, BD)
- 4–6 cases across levels: 4-year-old with fever 3 days + rash (doctor), adult fever 2 days no flags (OTC paracetamol + ORS + advice), loose motion with dehydration signs (doctor/urgent), chest pain + sweating (red), acidity (OTC), cough 3 weeks (doctor — TB screen advice).
- One case already round-tripped: booked Dr. (connected) video → Rx issued → "Rx এসেছে" waiting at the pharmacy.
- One follow-up due today with reply "একই আছে".
- Rural provider (p1) case: provider → AI → assisted video with specialist → Rx with "Assisted by".
