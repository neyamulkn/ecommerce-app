# কেয়ার কেস / Care Case (one case across portals)
**Portal:** Pharmacy (Care Desk), Patient, Doctor, Provider, POS · **Menu:** Pharmacy → কেয়ার ডেস্ক (`/pharmacy/care-desk?case=…`); Doctor → queue / specialist requests; Patient → AI check / appointments · **Who:** pharmacist + MGMT, patient (+guardian), doctor, provider · **Plan/add-on:** pharmacy Pro + `ai_care` · **MVP phase:** 3

## 1. What it does
A Care Case is **one record that follows a patient's problem end to end**: opened by a pharmacy counter, a rural provider or the patient's own AI check → assessed by the care engine → OTC sale, or doctor booking (paid), → Rx issued and sent back to the booking pharmacy with consent → sold at the same POS → follow-up → closed. Every step appends a timeline row, so nobody asks the patient again.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Care Desk queue (tabs: আজ / ডাক্তার বাকি / Rx এসেছে / ফলো-আপ / বন্ধ) | this pharmacy's cases only (+ shared to it) | open case (DetailDrawer desktop, sheet on phone) |
| Case drawer | level card, answers, AI summary, timeline, attachments, actions | OTC → POS · ডাক্তারে পাঠান · Rx লোড করুন POS-এ · ফলো-আপ |
| Doctor booking (from case) | doctor list (preferred → connected → others), mode ভিডিও / শুধু অডিও / কেস রিভিউ / assisted, join: "এই দোকানের ফোন/ট্যাবে" or "রোগীর ফোনে লিংক SMS", payer রোগী / ফার্মেসি, consent "Rx ফার্মেসিতে পাঠাতে রাজি" | book & pay |
| Pay at counter | POS service line "ডাক্তার ভিজিট ফি — Dr X" (non-stock, no discount) or bKash pay link SMS | pay |
| Open shared case | patient shows Rx code / case / phone + OTP → pharmacy opens the patient's AI case with answers | `pcOpenSharedCase` |
| Follow-up | due-day replies ভালো / একই / খারাপ / নতুন বিপদ | reply |

## 3. User flows
1. **Counter → online doctor → Rx back (main loop):** pharmacist opens case (status `pharmacist`) → assess → 🟠 → status `awaiting_doctor` → books Dr. (connected) video, payer patient pays ৳700 at counter (POS service line) or link → consent captured at booking (`consent.rxShare`, by "রোগী (মৌখিক, ফার্মাসিস্ট লিখেছেন)") → appointment confirmed, case `doctor` → doctor issues Rx (`issueRx`) → case `rx_ready`, Rx access auto-granted to `bookedBy` pharmacy (`access.via = case`), notification "Rx এসেছে — <patient>" → "Rx লোড করুন POS-এ" (`rxToPos`, keeps `caseId`) → sale → `pcCaseSold`: `dispensed` → `closed` or `follow_up`.
2. **OTC:** assess 🟢/🟡 → pharmacist approves OTC → POS cart with `caseId` → sale → case closed (outcome `otc`) or follow-up planned (24 h / 48 h / 3 d) → SMS queued.
3. **Follow-up:** due → SMS "আপনি কেমন আছেন? ভালো / একই / খারাপ" → ভালো → `closed`; একই/খারাপ → pharmacist "ডাক্তার দেখান" (`pcCaseToDoctor` → `awaiting_doctor`); নতুন বিপদ → `referral` (🔴, call/SMS to go to hospital).
4. **Patient AI case:** patient app creates case `ai` (openedBy `patient-ai`) → booking within 24 h attaches it automatically (`recentOpenCase`) → doctor sees answers; or patient shares it with a pharmacy → `pcOpenSharedCase` → status from level (red → `referral`, yellow → `awaiting_doctor`, else `pharmacist`), `sharedWith += pharmacy`.
5. **Rural provider:** provider case → `specialist` request (Pediatrics, modes, within 2 h, budget) → specialist responds → assisted video → Rx "Prescribed by Dr X (BMDC) · Assisted by <provider>" → follow-up returns to the provider.
6. **Emergency:** red at any point → `referral` → referral slip, nearest hospitals → `referred` → closed. No marketplace booking.
7. **No-show / auto-cancel:** booking cancelled → case returns to `awaiting_doctor` (or `ai` for patient-app cases) with a timeline row and refund text.

## 4. Business rules
- **Statuses** (`STATUS`): `ai` রোগীর AI চেক · `pharmacist` ফার্মাসিস্ট দেখছেন · `otc_pending` POS-এ — বিক্রি বাকি · `awaiting_doctor` ডাক্তার বুক করা বাকি · `payment_pending` ভিজিট ফি বাকি · `doctor` ডাক্তারের কাছে · `specialist` Specialist · `rx_ready` Rx এসেছে · `follow_up` ফলো-আপ · `referral` জরুরি রেফার বাকি · `referred` রেফার করা হয়েছে · `closed` বন্ধ. Open = not closed / referred. Outcome field: `otc` | `dispensed` | `referred`.
- **Visibility:** a pharmacy sees cases with `openedBy = its id` or `sharedWith` containing it (fix from CARE_BRIEF gap 1). Provider cases stay in the doctor portal; patient-ai cases stay with the patient unless shared. Doctor sees cases linked to their appointments / specialist requests.
- **Consent:** Rx goes to the booking pharmacy only if `consent.rxShare` was captured at booking (who, when, how). Otherwise the patient gets the Rx code and chooses. Consent is revocable before the Rx is issued.
- **Payment before start:** no payment → no consult start (`payment_pending`). Payer chosen at request: রোগী / ফার্মেসি. Trusted partners may book on account (doctor's credit limit) — see `doctor/`.
- **Money separation:** doctor fee, platform fee, pharmacy "পরামর্শ সেবা ফি" (own income, waivable per case with a logged reason) and medicine sales are separate lines and ledgers. Doctors never earn on medicine; doctor referral never earns commission.
- POS keeps `caseId` (and `rxId`) on the sale; timeline "বিক্রি হয়েছে INV-…"; prescribed vs sold kept separate.
- One timeline row per event — no duplicates when booking from Care Desk (gap 7).
- Case attachments (photos, CBC.pdf) are health data: global, consent-gated.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `care_cases` | id (CC-…), patient_id, opened_by_type (pharmacy/provider/patient/doctor), opened_by_id, opened_at, status, urgency, complaint, complaints json, answers json, reasons json, completeness, specialty, vitals json, ai_summary, notes, doctor_id, booked_by (organization_id), rx_id, sale_id, outcome, dispensed_at, consent_rx_share, consent_at, consent_by, follow_up json (hours, status planned/scheduled/answered/done, due, sms, reply, replied_at), closed_at | **global**; index (opened_by_id, status), (patient_id); soft delete |
| `care_case_shares` | care_case_id, organization_id, via (rx_code/qr/otp/booking), at, by | visibility grant |
| `care_case_events` (timeline) | id, care_case_id, at, actor_type, actor_id, kind, text, ref_type, ref_id | append only |
| `care_case_attachments` | care_case_id, file_id, kind | see files-uploads |
| `care_assessments` | see ai-care-engine | |
| `specialist_requests` | id, care_case_id, from_doctor_id, specialty, modes json, within, budget_min/max, status (open/booked/cancelled), responses → `specialist_responses` (doctor_id, when, fee, mode, chosen) | |
| `appointments` | case_id, booked_by, booker_type, booker_id, join (shop/link), paid_by, fee, booking_fee snapshot … | see doctor docs |
| `care_settings` (= `pc_careSettings`) | organization_id, service_fee_on, service_fee, service_fee_when (doctor/every) | tenant |
| `care_fee_waivers` | care_case_id, organization_id, reason, by, at | audit |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/pharmacy/care-cases?tab=` | filters | this tenant's cases | CLINICAL + `ai_care` |
| POST | `/api/v1/care-cases` | patient, complaints, answers, opened_by | case | pharmacy/provider/patient (`upsertCase`) |
| PATCH | `/api/v1/care-cases/{id}` | status, notes, follow_up plan | case + timeline | owner of case |
| POST | `/api/v1/care-cases/{id}/share` | `{ via, code \| otp }` | case | pharmacy (`pcOpenSharedCase`) |
| POST | `/api/v1/care-cases/{id}/book` | doctor, mode, join, payer, consent, method | appointment + fee snapshot | pharmacy/patient/provider (`doc_bookSpecialist`) |
| POST | `/api/v1/appointments/{id}/pay-link` | — | bKash link sent by SMS | pharmacy (`pcSimulateBkashPay` demo) |
| POST | `/api/v1/care-cases/{id}/to-pos` | — | POS draft lines (Rx or OTC) | pharmacy (`rxToPos`) |
| POST | `/api/v1/care-cases/{id}/follow-up/send` | — | 204 | system/pharmacist (`pcFollowupDueNow`) |
| POST | `/api/v1/care-cases/{id}/follow-up/reply` | `{ reply: good/same/worse/danger }` | case | patient (SMS link) / pharmacist (`pcFollowupReply`) |
| POST | `/api/v1/care-cases/{id}/to-doctor` | `{ reason }` | case | pharmacist (`pcCaseToDoctor`) |
| POST | `/api/v1/care-cases/{id}/waive-fee` | `{ reason }` | waiver | MGMT/pharmacist (`pcWaiveCareFee`) |
| PUT | `/api/v1/pharmacy/care-settings` | fee on/amount/when | settings | owner (`pcSetCareSettings`) |
| POST | `/api/v1/specialist-requests` | case, specialty, modes, within, budget | request | provider/doctor (`doc_createSpecialistRequest`) |
| POST | `/api/v1/specialist-requests/{id}/respond` | when, fee, mode | response | doctor (`doc_respondRequest`) |

## 7. Backend responsibilities (not visible on screen)
- `CareCaseService` owns status transitions (state machine above); illegal jumps → 422.
- `issueRx` transaction: Rx issued + case `rx_ready` + Rx access grant (only with consent) + timeline + notify pharmacy — one DB transaction, notification after commit.
- `SaleCompleted` listener with `case_id` → `pcCaseSold` logic (dispensed/closed/follow-up schedule).
- Scheduler: `CareFollowUpDueJob` (every 15 min) sends follow-up SMS when due; replies via signed short link.
- Privacy: every read of a case by a pharmacy checks opener/share; audit "case opened by Shifa via Rx code".
- Events: `CareCaseOpened`, `CareCaseRouted`, `ConsultBooked`, `RxIssued`, `RxSharedWithPharmacy`, `CareCaseDispensed`, `CareFollowUpReplied`, `CareCaseClosed` (see `backend/events.md`).

## 8. Integrations with other modules
`cross/ai-care-engine.md`, POS (`caseId`, services lines), Rx Inbox, doctor queue / video workspace / Rx builder, patient app (AI check, appointments, Rx), fees (`bookingFeeFor`), doctor partners & বাকি statements, finance (income category "সেবা ফি"), notifications/SMS.

## 9. Edge cases
- Two pharmacies open the same patient AI case → both in `care_case_shares`; Rx goes to the booking pharmacy only.
- Rx issued without consent → case stays `doctor`; pharmacy gets nothing until patient grants access.
- Patient buys elsewhere → case stays `rx_ready`; auto-close after N days with outcome `unknown`.
- Status name mismatch in prototype (`referral` vs `referred`) must be normalised.
- Payment link never paid → `payment_pending` expires with the booking auto-cancel rule.

## 10. Open questions
- Pharmacy service fee: undecided business rule (default off ৳0/৳30).
- How long a pharmacy keeps access to a closed case (90 days?).
- Can a pharmacy close a `rx_ready` case without a sale (patient left)?

## 11. Prototype reference
`src/mock/care.js` (`careCases` CC-10291 provider, CC-10294 round-trip, CC-10302…10321), `src/mock/slices/shared.js` (`upsertCase`, `bookAppointment`, `issueRx`, `rxToPos`, `recentOpenCase`), `src/mock/slices/pharmacyCare.js` (`pharmacyCases`, `followupDue`, `pcOpenSharedCase`, `pcSimulateBkashPay`, `pcCaseSold`, `pcFollowupDueNow`, `pcFollowupReply`, `pcCaseToDoctor`, `pcSetCareSettings`, `pcWaiveCareFee`, `pc_careSettings`), `doctor.js` (`doc_bookSpecialist`, `doc_noShow`, `doc_createSpecialistRequest`), `src/lib/careEngine.js` (`STATUS`), CARE_BRIEF.md, CARE_BRIEF_2.md, tour `care`.
