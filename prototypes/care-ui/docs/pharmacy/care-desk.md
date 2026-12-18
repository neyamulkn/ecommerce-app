# কেয়ার ডেস্ক / Care Desk (counter AI care → online doctor → Rx back to POS)
**Portal:** Pharmacy · **Menu:** রোগী সেবা → নতুন রোগী দেখুন (AI) `?new=1` · সব কেস · ফলো-আপ `?tab=fu` · রেফারেল `?tab=ref` (POS entry "রোগীর সমস্যা? (AI)") · **Routes:** `/pharmacy/care-desk` (`?new=1`, `?case=CC-…`, `?tab=open|rx|fu|ref|closed`)

> **নতুন রোগী — one entry, two roads (2026-11-14, GPT "New Patient Assessment" answer, adapted):** menu রোগী সেবা → **নতুন রোগী** (`/care-desk?new=1`, NOT add-on gated) opens `NewCase` inside `CareFlow` (the one flow used by Care Desk, POS and ডাক্তার বুকিং):
> 1. **কে** — `PatientStep`. If the patient has an unfinished (draft) or today's open case → amber banner "চালিয়ে যান" (no duplicate case).
> 2. **Two big cards on the same screen** (`care-path`): **সমস্যা দেখি · AI প্রশ্ন করবে** (default; locked card when `ai_care` is off) | **সরাসরি ডাক্তার · AI ছাড়া বুকিং** (`care-direct`: one-tap reason → department, optional note, 4 danger chips → 999/16263 and booking blocked). GPT's separate chooser screen before the patient was dropped (one tap less for 8 of 10 patients); its separate medical-history form was dropped (history is pre-filled for known patients and asked only when relevant inside the adaptive questions).
> 3. AI road: one question at a time + **"পরে শেষ করব — উত্তরগুলো সেভ থাকবে"** (`care-draft`) → case `status: 'draft'` (badge ⏸ অসমাপ্ত in চলমান; tap = the same screen with its answers; counted in dashboard "কাজ বাকি"). Then ফলাফল → OTC / ডাক্তার দেখান / জরুরি.
> 4. **Booking (same `BookingModal` for both roads)**: ১ ডাক্তার (department pre-picked) → ২ **কখন ও কীভাবে** — time chips from the doctor's availability (`care-book-when`: এখনই (১০ মিনিটে) · later today · সন্ধ্যা ৭টা · কাল সকাল ১০টা; chamber = today/tomorrow 6 pm; written review = no time) + mode + join + Rx consent → ৩ টাকা (one tap) → **বুক হয়েছে** screen (`care-book-done`): big ✓, doctor/mode/time/serial, **"রোগীকে বলুন: …"** sentence by mode, ticks (money taken → ডাক্তার ফি খাতা · SMS sent · doctor got the summary · Rx will come back) → ঠিক আছে.
> Without `ai_care`: Care Desk page stays locked, but `?new=1` still opens the flow on the direct road and ends on ডাক্তার বুকিং.

> **Repeated complaint + AI-change reason (2026-11-14, GPT §12 / §11 / §23):**
> - **একই সমস্যা আবার:** in নতুন রোগী step ২, earlier cases of the same patient in the last 30 days with an overlapping complaint (old rows with Bangla labels are normalised to keys) show an amber line "আগেও এই সমস্যায় এসেছেন: ১২/১১ — জ্বর…" (`care-repeat`). **3rd time in 30 days** → the result is stepped up from 🟢/🟡 to **🟠 ডাক্তার দেখান** with the reason "৩০ দিনে ৩ বার একই সমস্যা — বারবার শুধু ওষুধ নয়, ডাক্তার দেখানো দরকার" (saved in `reasons`). Demo: Sumon Mia (01913-447788) + জ্বর.
> - **AI-র প্রস্তাব বদলালে কারণ:** in the OTC panel, if the pharmacist changes what was pre-ticked (tick, quantity, unit), one-tap reasons appear (`care-otc-why`: রোগী আগেই খাচ্ছেন · রোগী অন্যটা চাইলেন · ডোজ/পরিমাণ বদলালাম · অন্য ব্র্যান্ড দিলাম · নিরাপত্তার জন্য বাদ · অন্য কারণ) and "POS-এ পাঠান" waits for one tap. Saved as `careCases[].aiCheck { accepted, reason, aiLines, by, at }` + timeline. **রোগী সেবা রিপোর্ট** shows "AI-র ওষুধ প্রস্তাব কতটা মেনে নেওয়া হলো" (kept vs changed, top reasons) and how many repeat patients were sent to a doctor. The AI never changes its own rules — the platform team reviews the reasons.

> **Menu layout (2026-11-14, from the GPT "Patient Care" plan, merged for busy counters):** GPT's 8 items map to fewer taps — New Assessment + AI Care Assistant = **নতুন রোগী দেখুন (AI)** (one screen); Doctor Consultation + Doctor Booking = **ডাক্তার বুকিং** (`doctor-booking.md`, works without AI); Assessment History / Follow-up / Referral = **সব কেস / ফলো-আপ / রেফারেল** (Care Desk tabs, one menu link each); Patient Care Reports = **রিপোর্ট ও বিশ্লেষণ → রোগী সেবা রিপোর্ট** (MGMT, `/pharmacy/care-report`). Prescriptions moved to their own menu **প্রেসক্রিপশন** (ইনবক্স · স্ক্যান). Dashboard card **আজ রোগী সেবা** (owner/manager + pharmacist): আজকের রোগী · ডাক্তার/হাসপাতালে পাঠানো · আজ ফলো-আপ · কাজ বাকি (+ Rx এসেছে); without `ai_care` it shows today's doctor bookings + Rx only. The "কে" step is one shared component `PatientStep` (Care Desk + ডাক্তার বুকিং). Tab **রেফারেল** = cases with a booked doctor or 🔴 (open or closed), so the counter can check the patient actually went. · **Who:** MGMT + pharmacist (`CLINICAL`); service-fee setting = MGMT · **Plan/add-on:** **Pro** + add-on **`ai_care`** (page and POS button locked with upgrade prompt otherwise) · **MVP phase:** 3

## 1. What it does
Decision support at the counter when a patient says "২–৩ দিন জ্বর, ওষুধ দিন". One screen, three steps (১ কে · ২ কী সমস্যা · ৩ ফলাফল): pick/add the patient, choose complaint chips (জ্বর, কাশি, পেট খারাপ, মাথাব্যথা, অ্যালার্জি, ব্যথা, অ্যাসিডিটি, বুক ব্যথা, র‍্যাশ) or free text/voice, answer adaptive questions one at a time. **Fixed red-flag rules run before any AI** and produce one of four levels: 🟢 নিজে যত্ন · 🟡 ফার্মাসিস্ট দেখবেন · 🟠 ডাক্তার দেখান · 🔴 জরুরি. Green/yellow → OTC options the **pharmacist** approves → POS (sale linked to the case) → printed advice slip → follow-up SMS (24 h / 48 h / 3 days). Orange → book an online doctor (specialty route; preferred → connected → others; published fee; payer রোগী / ফার্মেসি; video / audio / case review / assisted at the shop) → the doctor's Rx comes back to this counter ("Rx এসেছে") → one tap to POS. Red → no medicine, 999 / 16263, nearest hospitals, printable referral slip. One **Care Case** timeline follows the patient end to end; the AI only writes the plain summary ("AI সহায়তা — সিদ্ধান্ত আপনার"). It never diagnoses, prescribes or finishes a sale.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Page header + today stats per level | আজ 🟢/🟡/🟠/🔴 counts | নতুন কেস (`care-new`) · ⚙ সেবা ফি (FormPopover, MGMT) |
| ChipTabs চলমান / Rx এসেছে / ফলো-আপ / রেফারেল / বন্ধ | case list (`care-list`) sorted: Rx ready → follow-up due → urgency → newest | open case |
| Shared AI case finder (`care-shared`) | open a patient's own app AI case by share code (AYN482) or phone + OTP — answers come along, no re-asking | খুলুন |
| New case Modal (3-step progress) | ১ কে (`care-step1`): search patient by phone / walk-in quick add (`care-walkin`) · ২ কী সমস্যা: complaint chips (`care-complaints`), one question card at a time (`care-question`) with হ্যাঁ/না/জানি না, steppers, "মাপা হয়নি", completeness % + missing list · "AI ছাড়া চালান" toggle · ৩ ফলাফল (`care-to-result`) | পরের প্রশ্ন / ফলাফল দেখুন |
| Result card (`care-result`) | level colour card, plain-Bangla reason, what to do buttons, danger signs in red, AI summary note | next-best-action |
| Case DetailDrawer | badges, patient, answers, timeline, AI summary, danger list; panel by status | see below |
| OTC panel (`care-otc`) | options ordered need → generic → safety → stock, why line, stock + rack, qty/unit, counselling text; safety checks (allergy removed, child dose, OTC-only, pregnancy, duplicate ingredient); Antibiotic Guard; follow-up chips; advice slip preview; 🟡 needs "আমি যাচাই করেছি" | ঠিক আছে — POS-এ পাঠান (`care-otc-pos`) · পরামর্শপত্র প্রিন্ট · ডাক্তারে পাঠান |
| Booking Modal (3 steps) (`care-book`) | ১ specialty chips (AI route) + doctor list with tags পছন্দের/কানেক্টেড, available now / next slot, video fee · ২ mode (ভিডিও / শুধু অডিও / কেস রিভিউ (লিখিত) / আমাদের চেম্বারে), join (এই দোকানের ফোন/ট্যাবে · রোগীর ফোনে লিংক SMS), Rx consent (এই ফার্মেসিতে + রোগীর ফোনে / শুধু রোগীর ফোনে) · ৩ **রোগীর কাছ থেকে নিন** (ক্যাশ default / bKash-নগদ; links ফ্রি দিন · রোগী এখানে নেই) (`care-book-take`), **ডাক্তারকে** one auto line from the agreement (`care-book-terms`), সেবা ফি line (waive with reason), ফির বিস্তারিত (fee breakdown `care-fee-breakdown`, free-quota) — see `doctor-booking.md` "Money at the booking screen" | ৳X ক্যাশ নিলাম — বুক করুন (`care-book-confirm`) |
| Payment pending panel | visit fee not yet collected | POS-এ ফি নিন · bKash লিংক আবার |
| Rx ready panel (`care-rx-pos`) | doctor, Rx code, items with stock | Rx লোড করুন POS-এ |
| Follow-up panel (`care-fu`) | due time, SMS status, patient reply ভালো / একই / খারাপ / নতুন বিপদচিহ্ন | ডাক্তার দেখানোর পথে (`care-fu-doctor`) · বন্ধ |
| Red panel (`care-red`) | 999 / 16263, nearest hospitals (PlaceName BN/EN, km, ER), referral slip | রেফার করা হয়েছে |
| Advice slip / referral slip (print) | Bangla printable layouts (receipt print style) | প্রিন্ট |

## 3. User flows
1. **Adult fever 2 days, no flags** (pharmacist): POS "রোগীর সমস্যা? (AI)" → `/care-desk?new=1` → phone → Sumon Mia → জ্বর → কত দিন 2 · তাপমাত্রা 100.4 · শ্বাসকষ্ট না · র‍্যাশ না · রক্তপাত না · বমি না · খারাপ হচ্ছে না · অ্যালার্জি নেই · চলমান ওষুধ নেই → 🟢 → OTC: Napa 500 1 Strip + Orsaline-N 4 Sachet → follow-up 48 h → POS-এ পাঠান → POS cart with `care_case_id` (+ সেবা ফি line if "প্রতিটা কেয়ার কেসে") → sale → case `follow_up`, SMS queued → 48 h later SMS "আপনি কেমন আছেন? ভালো / একই / খারাপ" → reply "একই আছে" → ফলো-আপ tab → "ডাক্তার দেখানোর পথে" → booking.
2. **Child fever 3 days + rash** → 🟠 → booking: শিশু route → Dr. Nusrat (connected) video, join at shop, Rx to this pharmacy (consent) → payer রোগী at counter → POS service line "ডাক্তার ভিজিট ফি — Dr. Nusrat ৳800" (+ "পরামর্শ সেবা ফি ৳৩০" if on) → fee paid → consult PAID, starts → doctor issues Rx → case `rx_ready`, grant via case → bell "Rx এসেছে — Tasnim" → Rx লোড করুন POS-এ → sale → `dispensed` → closed (or follow-up).
3. **Pharmacy pays the doctor on account**: payer ফার্মেসি → terms account (limit ৳5,000) → statement row (doctor-network.md); pharmacy may charge the patient separately (its decision).
4. **Chest pain + sweating** → first red-flag answer stops questions → 🔴 → "ওষুধ বিক্রি বন্ধ" → call 999 → referral slip to Al-Helal Specialized Hospital → "রেফার করা হয়েছে" → case `referred`. No booking possible.
5. **Patient's own app case** (CC-10322, share code NSR7Q2): "রোগীর AI কেস খুলুন" → code / phone + OTP → case shared to this pharmacy with all answers → green → OTC path without re-asking.
6. **AI down** → "গাইডেড প্রশ্নে চালিয়ে যান" — rules-only, summary written from a template.

## 4. Business rules
- **Menu "রোগী সেবা" (Patient Care, 2026-11-14):** one main menu for everything clinical — নতুন সমস্যা (AI) (`/care-desk?new=1`, ai_care), কেস ও ফলো-আপ (`/care-desk`, ai_care), রোগীর ইতিহাস (`/patient-history`, all plans), প্রেসক্রিপশন ইনবক্স (Pro), প্রেসক্রিপশন স্ক্যান (AI) (ai_scan), স্বাস্থ্য মাপা, ল্যাব টেস্ট বুকিং. Customers (বাকি) stays its own menu — money, not care.
- **From the POS the flow opens on top of the sale** (`CareFlow` in CareDesk.jsx): "রোগীর সমস্যা? (AI)" no longer leaves the POS; new case → result → OTC to this cart / booking (visit fee as a cart service line) / referral, then back to the same sale.
- **Patient history card (`care/PatientHistory.jsx`)** shows right after the patient is picked (before any question): allergy (red), long-term conditions, medicines running now (open prescription courses), then a newest-first timeline of this pharmacy's care cases (problem → level → status → follow-up reply), shared prescriptions (with "কিছু বাকি"), BP/sugar readings and purchases. Same card, compact, in the POS "রোগী" popup and full on রোগী সেবা → রোগীর ইতিহাস (find by phone / QR / Rx code; recent patients one tap; "নতুন সমস্যা" and "মাপুন" from there). Only this pharmacy's records + prescriptions shared with it. Real build: `GET /api/v1/pharmacy/patients/{id}/history`, consent-checked, access logged.
- **Not an AI doctor**: never shows a diagnosis or an "AI confidence %"; shows "তথ্য কতটা পূর্ণ %" + missing items. Pharmacist actions: অনুমোদন / বদলান / ডাক্তারে পাঠান. AI never adds to cart or completes a sale.
- **Red flags first (deterministic, before AI)** — any of: chest pain/pressure (± sweating), breathlessness, face/lip/eye swelling, bleeding (nose/gum) or black stool, black stool/blood vomit (acidity), sudden severe headache/stiff neck/near-faint, cough with blood, temp ≥ 104°F (≥ 103°F under 5 y), not able to drink, repeated vomiting under 5 y → 🔴; questions stop at the first red "yes".
- **🟠 doctor** if: fever > 3 days; cough ≥ 14 days (TB test advice); other complaint > 7 days; acidity > 14 days; rash with fever; dehydration signs; blood/mucus in stool; ≥ 8 loose stools/day; weight loss/night sweats; getting worse; fever under 1 y; rash under 5 y; fever ≥ 101°F with chronic disease.
- **🟡 pharmacist review** if: pregnant or unsure; chronic disease; age ≥ 65; age < 2 (weight-based dose); current medicines (interaction check). Else 🟢.
- **OTC suggestions**: non-Rx only; allergy-matched generics removed; child (< 12 y) → syrup forms; recommendation order need → generic → safety → stock (never "because in stock"); antibiotics, steroids, Rx-only blocked without a clinician route (Antibiotic Guard → Rx Inbox or doctor). 🟡 needs the pharmacist's verification tick before POS. Mapping is by **generic + form rules**, configured per tenant catalog — not by medicine id.
- **Specialty route**: age < 12 → শিশু; pregnant → গাইনি; else মেডিসিন (General Physician included). AI picks a route, never "best doctor". Doctor order: preferred → connected → others; only verified non-provider doctors; fixed published fees, no bidding. **Emergency never goes to the online marketplace.**
- **Booking & payment**: payer chosen at request (রোগী / ফার্মেসি). No payment → no start (consult `AWAITING_PAYMENT`, case `payment_pending`). Patient pays at counter (POS service line, non-stock, no discount) or bKash link; no wallet. Pharmacy-paid → doctor terms (prepay or on account within limit, nothing overdue). Doctors never earn on medicine sales. ONE platform fee per booking (fees.js rule, snapshot on the appointment); Starter pharmacies get N free bookings/month.
- **Rx consent**: captured at booking (`consent.rx_share`, who/when, "কাউন্টারে মৌখিক সম্মতি, ফার্মাসিস্ট লিখেছেন") → on issue the booking pharmacy gets an access grant (`via=case`); "শুধু রোগীর ফোনে" → no grant.
- **Consult modes**: video · audio only · case review (written answer, async, no auto-cancel) · chamber (if the doctor has a chamber here) · assisted (join at shop). Join "রোগীর ফোনে লিংক SMS" sends the link.
- **Auto-cancel**: nobody joined within `autoCancelMin` (15) → cancelled + full refund (to booker statement or patient's method/credit) — case returns to `awaiting_doctor`.
- **Pharmacy service fee "পরামর্শ সেবা ফি"** (pc_careSettings): default **off**, amount ৳ (demo ৳৩০), when `doctor` (শুধু অনলাইন ডাক্তার বুক করলে) or `every` (প্রতিটা কেয়ার কেসে); shown before confirm; separate receipt line (`kind=care_fee`); waivable per case with a reason (logged on the case, counted as মওকুফ); it is the pharmacy's own income (Finance "সেবা ফি"), never a commission on medicine, never mixed with the doctor's fee; the platform takes nothing from it. Undecided business rule — see §10.
- **Follow-up**: planned at OTC hand-off (24/48/72 h or none) → scheduled at sale (`due = sale + hours`) → SMS → reply rules (fixed, no AI medicine): ভালো → close; একই / খারাপ → suggest doctor (pharmacist moves to doctor route); নতুন বিপদচিহ্ন → 🔴 referral, urgent SMS/call.
- **Privacy**: a pharmacy sees only cases it opened, booked, or that were explicitly shared to it (`opened_by`, `booked_by`, `shared_with`); provider cases stay in the doctor portal; patient-app cases stay with the patient unless shared by code/OTP.
- **Statuses**: ai → pharmacist → otc_pending → (closed | follow_up → closed); awaiting_doctor → payment_pending → doctor/specialist → rx_ready → (dispensed) closed | follow_up; referral → referred. `isOpen = not in {closed, referred}`.
- Labels everywhere: "AI সহায়তা — সিদ্ধান্ত আপনার" (pharmacy), Bangla first, voice input optional.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `care_cases` | `id` (CC-10294), `patient_id`, `opened_by_type` (pharmacy/provider/patient_ai/doctor), `opened_by_id`, `outlet_id`, `mode`, `share_code`, `status`, `urgency` (green/review/yellow/red), `complaint_text`, `complaints` json, `reasons` json, `completeness`, `missing` json, `specialty`, `vitals` json, `ai_summary`, `ai_off`, `doctor_id`, `assigned_to`, `booked_by_pharmacy_id`, `rx_id`, `sale_id`, `outcome` (otc/dispensed/referred), `referred_to`, `consent` json `{rx_share, at, by}`, `otc_lines` json, `opened_by_user_id`, `opened_at`, `closed_at` | shared cross-portal entity (cross/care-case.md); index `(booked_by_pharmacy_id, status)`, `(opened_by_type, opened_by_id, status)` |
| `care_case_answers` | `care_case_id`, `question_key`, `value`, `answered_at` | or json `answers` on the case |
| `care_case_shares` | `care_case_id`, `pharmacy_id`, `via` (code/otp/app), `at` | `shared_with` |
| `care_case_events` | `id`, `care_case_id`, `at`, `actor_type`, `actor_id`, `text`, `kind` (rule/ai/otc/booking/payment/rx/sale/followup/referral/fee) | timeline, append-only |
| `care_followups` | `care_case_id`, `hours`, `status` (planned/scheduled/answered/done), `due_at`, `sms_status` (queued/sent), `reply` (good/same/worse/danger), `reply_text`, `replied_at` | |
| `care_fee_waivers` | `care_case_id`, `amount`, `reason`, `by`, `at` | |
| `care_settings` | `pharmacy_id`, `service_fee_on` (false), `service_fee` (30), `service_fee_when` (doctor/every) | prototype `pc_careSettings` |
| `appointments` / `consultations` | booking + payment state (doctor-network.md) | `care_case_id` link |
| `sales.care_case_id`, `sale_service_lines` | `sale_id`, `kind` (visit_fee/care_fee), `label`, `amount`, `appointment_id` | non-stock lines |
| `hospitals` | `name_en`, `name_bn`, `area`, `area_bn`, `lat`, `lng`, `phone`, `er_text` | referral list |
| `care_rule_versions` | `version`, `rules` json, `published_at` | engine rules versioned; case stores `rule_version` |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/pharmacy/care-cases` | `tab` | cases visible to this pharmacy | `care.view` + add-on `ai_care` |
| POST | `/api/v1/pharmacy/care-cases` | `patient_id` or walk-in `{name, phone, age, sex, weight}`, `complaints[]`, `text` | case (status draft) | `care.create` — `pcAddPatient` + `upsertCase` |
| POST | `/api/v1/pharmacy/care-cases/{id}/next-question` | `answers{}` | `{ question | null, completeness, missing, red_hit }` | `care.create` |
| POST | `/api/v1/pharmacy/care-cases/{id}/assess` | `answers{}`, `ai_off` | `{ urgency, reasons, why, advice, danger_signs, specialty, otc_options[], completeness, ai_summary }` | `care.create` — `assess()` / `triage()` |
| POST | `/api/v1/pharmacy/care-cases/find-shared` | `code` or `phone` (+ OTP flow) | case summary | `care.view` — `findSharedCase` |
| POST | `/api/v1/pharmacy/care-cases/{id}/open-shared` | `via` | case | `care.view` — `pcOpenSharedCase` |
| POST | `/api/v1/pharmacy/care-cases/{id}/otc` | `lines[{medicine_id, unit_code, qty}]`, `verified`, `follow_up_hours` | `{ pos_draft }` | `care.decide` (pharmacist) — `upsertCase(status otc_pending)` + `sendToPos` |
| GET | `/api/v1/pharmacy/care-cases/{id}/doctors` | `specialty` | ranked doctors with fee, availability, tags | `care.book` |
| POST | `/api/v1/pharmacy/care-cases/{id}/booking-quote` | `doctor_id`, `mode`, `payer`, `pay_how`, `settle?` | `{ fee, booking_fee, care_fee, terms, patient_pays_at_counter, total }` | `care.book` — `bookingTerms` + `bookingFeeFor` + `careFeeFor` |
| POST | `/api/v1/pharmacy/care-cases/{id}/book` | `doctor_id`, `mode`, `join`, `rx_consent` (both/patient), `payer`, `pay_how`, `settle?`, `idempotency_key` | `{ appointment_id, consult_state, pos_draft? }` | `care.book` — `doc_bookSpecialist` / `bookAppointment` (+ `sales_sendSms`, `pcSimulateBkashPay`) |
| POST | `/api/v1/pharmacy/appointments/{id}/fee-collected` | `via` | appointment | `pos.sell` — `pcMarkApptPaid` (called by POS for `visit_fee` line) |
| POST | `/api/v1/pharmacy/care-cases/{id}/rx-to-pos` | — | `{ pos_draft }` | `pos.sell` — `rxToPos` |
| POST | `/api/v1/pharmacy/care-cases/{id}/waive-fee` | `reason` | case | `care.decide` — `pcWaiveCareFee` |
| POST | `/api/v1/pharmacy/care-cases/{id}/to-doctor` | `reason` | case | `care.decide` — `pcCaseToDoctor` |
| POST | `/api/v1/pharmacy/care-cases/{id}/refer` | `hospital_id`, `note` | case + slip PDF | `care.decide` — `upsertCase(status referred)` |
| GET | `/api/v1/pharmacy/care-cases/{id}/slip` | `type` (advice/referral) | PDF | `care.view` |
| (webhook) POST | `/api/v1/sms/inbound/care-followup` | patient reply | — | signed SMS gateway — `pcFollowupReply` |
| GET/PATCH | `/api/v1/pharmacy/care-settings` | `service_fee_on`, `service_fee`, `service_fee_when` | settings | MGMT — `pcSetCareSettings` |

## 7. Backend responsibilities (not visible on screen)
- **`CareEngine` (PHP port of `src/lib/careEngine.js`)** — pure, versioned, unit-tested: `questionsFor`, `completeness`, `triage` (red/yellow/review rules), `dangerSigns`, `adviceFor`, `suggestSpecialty`, `suggestOtc` (generic/form mapping table per tenant), `assess(mode)`. Same rules for patient / pharmacy / provider / doctor modes; `mode` only filters outputs (patient mode never gets medicine names). The server re-runs `triage` on submit — client results are previews only.
- **AI** (queue `ai`, timeout 8 s): receives only the structured answers + rule result and writes the plain-language summary; prompt forbids diagnosis, drug names in patient mode and confidence numbers; output filtered (blocklist for diagnosis phrasing) before saving; failure → template summary, `ai_off = true`. AI is never called when a red flag is hit before rules finish.
- **Guards**: POS refuses any stock line on a case with urgency `red` or status `referral/referred`; refuses Rx-only/antibiotic/steroid lines on a case unless they come from a linked issued Rx.
- **Booking transaction**: `CareBookingService::book()` — lock case; create appointment + consultation (`AWAITING_PAYMENT` unless prepaid by pharmacy or on account); booking-fee snapshot + quota usage; partner account rows; case status + one timeline event (no duplicates); consent stored; SMS link / pay link jobs.
- **Rx back**: listener on `PrescriptionIssued` → if case consent + booking pharmacy → access grant `via=case`, case `rx_ready`, notification "Rx এসেছে — <patient>" (bell + push + optional SMS to pharmacy).
- **Sale link**: listener on `SaleCompleted` with `care_case_id` (also for service-only sales) → case `saleId`, outcome (`dispensed` if Rx else `otc`), status `follow_up` (schedule) or `closed`; `visit_fee` lines → `pcMarkApptPaid` (consult PAID, case `doctor`).
- **Scheduler / jobs**: `care:followup-sms` every 5 min → due follow-ups → SMS (queue `sms`) "আপনি কেমন আছেন? ১ ভালো ২ একই ৩ খারাপ"; `care:followup-unanswered` → 24 h no reply → pharmacist reminder; `bookings:auto-cancel` every minute (15 min no-join → cancel + refund + case back to `awaiting_doctor`); `care:payment-pending-expire` → unpaid booking > 30 min → cancel slot; `care:stale-cases` daily → open > 3 days → close prompt.
- **Events → notifications**: `CareCaseRed` → none to marketplace, optional owner alert; `CareBooked` → doctor push; `ConsultPaid` → doctor "শুরু করতে পারবেন"; `RxReadyForPharmacy`; `FollowupReplied(worse|danger)` → pharmacist push (danger also SMS/call prompt).
- **Policies**: `CareCasePolicy@view` (`caseVisibleTo`: opened_by / booked_by / shared_with), `@decide` (pharmacist/MGMT), `@book`; add-on middleware `EnsureAddon:ai_care`; plan Pro.
- **Audit**: case created, red-flag result, OTC decision (who approved), booking (payer, fee lines), fee waiver (reason), referral, follow-up handling. Clinical data access logged like Rx access.
- **Retention/privacy**: case data is health data — encrypted columns for answers/notes; export only to the patient; analytics use de-identified aggregates.

## 8. Integrations with other modules
- POS (entry button, `posDraft` with `caseId`, service lines, `pcCaseSold`), Doctor portal (booking, consult workspace, Rx issue, copilot reads the same answers), Patient app (own AI cases, share code, Rx arrives, follow-up replies), Rx Inbox (grant via case), Doctor Network (accounts, terms, statements), Finance (সেবা ফি income, waived), Stock (OTC availability) & Stock Network (OOS "খুঁজুন"), Admin fees (platform fee, quota, auto-cancel), Learning (care tour, OTC/AMR courses), Notifications.

## 9. Edge cases
- Answers change after a red flag (pharmacist corrects a mis-tap) → re-assess; red → non-red transition logged with reason.
- Patient refuses referral → record "রোগী রাজি হননি" and still block medicine sale.
- Booking payer patient-at-counter but patient leaves without paying → consult stays AWAITING_PAYMENT → auto-expire, slot released.
- Doctor issues Rx with a medicine we don't stock → Rx ready panel shows missing → request / Stock Network.
- Follow-up SMS to a phone that replies with free text → stored as reply_text, status answered, pharmacist decides.
- Service-only POS sale (visit fee only) must still update the case (prototype only calls `pcCaseSold` when there are stock lines).
- Two pharmacists open the same case → optimistic version check on case updates.

## 10. Open questions
- **Pharmacy service fee** — business rule still undecided (CARE_BRIEF §4 / CARE_BRIEF_2 §B): allowed at all? cap? shown on the patient app?
- Final platform fee rule: CARE_BRIEF_2 shows "10% from the doctor — নমুনা, চূড়ান্ত নয়"; fees.js already implements "one fee per booking" with booker fee + free quota.
- Should the OTC fallback "Vitamin C — সাধারণ সহায়তা" (when no complaint matches) exist? It conflicts with "need first".
- Who may run Care Desk without a registered pharmacist on shift?
- Voice input (🎤) — on-device vs server STT, Bangla accuracy.
- Retention period for case data and AI summaries.

## 11. Prototype reference
- Screens: `src/portals/pharmacy/CareDesk.jsx` (page, `NewCase`, case drawer panels `OtcPanel`, `OtcPendingPanel`, payment pending, Rx ready, `FollowUpPanel`, `RedPanel`, `BookingModal`, `ServiceFeeSetting`, `Locked`), `care/Slips.jsx` (`AdviceSlip`, `ReferralSlip`), `care/ServiceFee.jsx` (`careFeeFor`, `careFeeService`, `CareFeeLine`, `WAIVE_REASONS`), `care/rules.js` → `src/lib/careEngine.js`; `src/ui/CareQuestion.jsx`, `src/ui/FeeBreakdown.jsx`, `src/ui/PlanCard.jsx` (`FreeQuotaLine`).
- Actions: `upsertCase`, `bookAppointment`, `rxToPos`, `issueRx` (shared); `doc_bookSpecialist`, `doc_noShow` (doctor); `pcAddPatient`, `pcOpenSharedCase`, `pcMarkApptPaid`, `pcSimulateBkashPay`, `pcCaseSold`, `pcFollowupDueNow`, `pcFollowupReply`, `pcCaseToDoctor`, `pcWaiveCareFee`, `pcSetCareSettings` (pharmacyCare); `sales_sendSms` (pharmacySales); helpers `caseVisibleTo`, `pharmacyCases`, `findSharedCase`, `followupDue`, `careFeeIncome`.
- State: `careCases` (care.js: CC-10305 child rash 🟠, CC-10307 diarrhoea 🟠, CC-10308 chest pain 🔴 referred, CC-10301 acidity 🟡 closed, CC-10303 cough 3 weeks 🟠, CC-10298 follow-up "একই আছে", CC-10294 rx_ready, CC-10321/10322 patient-ai), `appointments` (AP-907), `prescriptions` (RX-26-5TR4K9), `pc_careSettings` (`serviceFeeOn: false, serviceFee: 30, serviceFeeWhen: 'doctor'`), `pc_hospitals`, `adm_fees`, `fee_usage`.
- Tour ids: `care-new`, `care-list`, `care-shared`, `care-step1`, `care-walkin`, `care-complaints`, `care-question`, `care-next`, `care-to-result`, `care-result`, `care-otc`, `care-otc-pos`, `care-book-open`, `care-book`, `care-book-terms`, `care-fee-breakdown`, `care-book-confirm`, `care-rx-pos`, `care-fu`, `care-fu-doctor`, `care-red`.
- Prototype gaps: `suggestOtc` / `COUNSEL` are keyed by seed medicine ids (1, 2, 3, 4, 6, 11, 12, 13); booking confirm button total ("মোট ৳") adds the platform booking fee that the breakdown says is billed to the pharmacy, not the patient; `pcCaseSold` runs only when the sale has stock lines.

## আপডেট ২০২৬-১১-১৪ — শিশুর সিরাপ ওজন দিয়ে

- OTC প্যানেলে শিশু + সিরাপ হলে "শিশুর ওজন __ কেজি" ঘর (কেস/প্রোফাইলে থাকলে আগে থেকে ভরা)। `childSyrupDose` (careEngine.js) লেবেল অনুযায়ী mg/kg (Paracetamol ১৫, Ibuprofen ৭.৫) → প্রতিবার কত ml (০.৫ ml-এ নিচে রাউন্ড), দিনে কতবার। পরামর্শপত্রেও যায় (`counselFor`)। ডাক্তারের লেখা ডোজ থাকলে সেটাই।

- **২০২৬-১১-১৫:**
  - বুকিং মোডালের বিভাগ-চিপ এখন রোগীর অ্যাপের একই টেবিল (`SPECIALTY_ROUTES`) থেকে আসে; শুধু যেসব বিভাগের ডাক্তার অ্যাপে আছেন।
  - ডাক্তারের লাইনে বুকিং ইঞ্জিনের আসল খালি সময় দেখায়।
  - নিয়ম: [../cross/ai-care-booking-flow.md](../cross/ai-care-booking-flow.md)।

- **২০২৬-১১-১৫:** যে ডাক্তার অনলাইনে দেখেন না (`onlineOff` বা অনলাইন চেম্বার নেই), বুকিং বক্সে তাঁর পাশে এখন "চেম্বারের ফি · শুধু চেম্বারে" দেখায় (আগে "৳০ ভিডিও ফি" দেখাত)। তাঁর জন্য শুধু চেম্বার মোড আসে।

- **২০২৬-১১-১৫: এক চাপে বুক।**
  - বুকিং বক্সের প্রথম পাতাতেই সবুজ কার্ড: ক্রমে প্রথম ডাক্তার, সবচেয়ে আগের সময়, ভিডিও "এই দোকানের ফোনে", ক্যাশ। এক চাপে "৳… ক্যাশ নিলাম — বুক করুন", তারপর "বুক হয়েছে" পাতা।
  - অন্য ডাক্তার বাছলে কার্ডও সেই ডাক্তারের হিসাবে বদলে যায়।
  - সময়, দেখার ধরন বা টাকার ধরন বদলাতে আগের মতোই "পরের ধাপ"।
  - `data-tour="care-book-quick"`। কেয়ার ট্যুরের লেখাও সেই অনুযায়ী বদলানো হয়েছে।
