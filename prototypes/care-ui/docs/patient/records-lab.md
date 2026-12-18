# হেলথ রেকর্ড ও ল্যাব টেস্ট — Records (reports, BP/sugar, vaccines, documents) & lab booking
**Portal:** Patient · **Menu:** হেলথ রেকর্ড · ল্যাব টেস্ট · **Routes:** `/patient/records?tab=reports|vitals|vaccine|docs`, `/patient/lab?tab=book|mine` · **Who:** patient / guardian; doctors with consent read reports · **Plan/add-on:** Free; "রিপোর্টের AI ব্যাখ্যা" = Plus perk · **MVP phase:** 2 (records) · 3 (lab booking)

## 1. What it does
Records keeps each member's lab reports (values with কম / বেশি / স্বাভাবিক flags and a plain-Bangla explanation labelled "AI ব্যাখ্যা — রোগ নির্ণয় বা প্রেসক্রিপশন নয়"), home readings of blood pressure and sugar with trend charts, the child vaccine schedule (আসন্ন টিকা / দেওয়া হয়েছে) and documents (X-ray, discharge papers, birth registration/টিকা কার্ড). Lab lets the patient book tests from partner labs (home sample collection where possible, fasting note, turnaround), pay (bKash/Nagad/card or COD), track steps (বুক হয়েছে → টেকনোলজিস্ট নির্ধারিত → স্যাম্পল নেওয়া → ল্যাবে পরীক্ষা → রিপোর্ট রেডি) and the finished report lands in Records automatically. Tests suggested on an Rx can be booked in one tap.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Records tabs | রিপোর্ট (n) · প্রেশার ও সুগার · টিকা (due n) · ডকুমেন্ট | switch |
| Report card / detail | lab, date, values (value, unit, reference range, flag chip), abnormal count, explanation list | add report (FormDrawer) |
| Vitals | segmented ❤️ প্রেশার / 🩸 সুগার, add reading (sys/dia or value + fasting), chart | add reading |
| Vaccines | upcoming (due date, dose, place) | "দেওয়া হয়েছে" |
| Documents | list (name, kind PDF/Image, date) | upload |
| Lab "টেস্ট বুক করুন" | test catalogue (price, home ✓, fasting, TAT), Rx-suggested tests ("প্রেসক্রিপশন RX-…"), pick lab, home/lab, address, date, slot (FormDrawer "ল্যাব ও সময়"), total with home fee | pay (PaySheet) / COD |
| Lab "আমার বুকিং" | steps tracker, technician (masked phone), report link | cancel (confirm) |

## 3. User flows
1. Doctor Rx has tests CBC + Dengue NS1 → Lab shows them preselected → Popular Diagnostic, home collection (৳200), tomorrow 07:00–09:00 → total ৳400 + ৳500 + ৳200 → bKash → booking `booked` + payment row.
2. Lab partner assigns a technician (`assigned`, name + masked phone), collects (`collected`), processes, uploads result (`ready`) → report rows with values in Records + push "ল্যাব রিপোর্ট রেডি".
3. Patient opens the report → flags + explanation ("Hemoglobin কম — রক্তস্বল্পতার লক্ষণ হতে পারে, ডাক্তারকে দেখান") — never a diagnosis.
4. Patient adds home BP 128/82 → chart; abnormal very high reading (≥180/110) → red banner "এখনই ডাক্তার দেখান / জরুরি".
5. Vaccine due in 12 days → reminder; after the shot "দেওয়া হয়েছে".

## 4. Business rules
- Report flags come from the lab's reference range (`low|high|ok`); the app's explanation text is a fixed reviewed library keyed by test+flag, optionally AI-phrased — **AI never diagnoses or prescribes**, always ends with "ডাক্তারকে দেখান".
- Vital red thresholds reuse the care-engine/doctor thresholds (BP ≥180/110, glucose >16.7 or <3.9 mmol/L) → urgent message, no medicine advice.
- Doctor access to reports follows patient consent (`doctors_with_appointment`) and doctor-patient link.
- Lab booking: home collection only if every chosen test allows `home`; fasting tests → instruction "রাতে ৮–১০ ঘণ্টা খালি পেটে"; prices from the lab partner catalogue; COD allowed for lab (patient pays technician) — prepaid bookings refunded on cancel before collection.
- Cancel allowed until `collected`; after that no refund unless the lab fails.
- Lab partner (not the patient) moves statuses; the prototype "advance" button is demo only.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `patient_reports` | `id`, `patient_id`, `name`, `lab_name`, `report_date`, `values json [{k,v,unit,ref,flag}]`, `result_text`, `file_id`, `source enum(doctor_upload,patient_upload,lab_booking)`, `lab_booking_id` | shared with doctor timeline |
| `vital_readings` | `id`, `patient_id`, `type enum(bp,sugar,weight,temp,spo2)`, `sys`, `dia`, `value decimal`, `fasting bool`, `taken_at`, `entered_by_user_id` | index `(patient_id, type, taken_at)` |
| `vaccinations` | `id`, `patient_id`, `name`, `dose_label`, `due_date`, `status enum(due,given,skipped)`, `given_at`, `place` | seeded from EPI schedule by age |
| `patient_documents` | `id`, `patient_id`, `name`, `kind`, `file_id`, `doc_date` | |
| `lab_partners` | `id`, `name`, `name_bn`, `area`, `home_fee`, `rating`, `active` | admin-managed |
| `lab_tests` | `code`, `name`, `price` (per partner via `lab_partner_tests`), `home bool`, `fasting bool`, `tat_label` | |
| `lab_bookings` | `id`, `patient_id`, `booked_by_user_id`, `lab_partner_id`, `home bool`, `address`, `date`, `slot`, `total`, `payment_method`, `payment_id`, `status enum(booked,assigned,collected,processing,ready,cancelled)`, `technician_name`, `technician_phone_masked`, `report_id`, `prescription_id null`, `ready_at` | |
| `lab_booking_tests` | `lab_booking_id`, `test_code`, `price` | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/patient/records?for=&tab=` | — | reports / vitals / vaccines / documents | `actFor` |
| POST | `/api/v1/patient/reports` | multipart `{ for, name, lab, date, file? }` | report | `actFor` |
| GET | `/api/v1/patient/reports/{id}/explain` | — | `{ lines[] }` (plan-gated) | `actFor` |
| POST | `/api/v1/patient/vitals` | `{ for, type, sys?, dia?, value?, fasting? }` | reading + `{ alert? }` | `actFor` |
| PATCH | `/api/v1/patient/vaccinations/{id}` | `{ status, given_at, place? }` | vaccine | `actFor` |
| POST | `/api/v1/patient/documents` | multipart | document | `actFor` |
| GET | `/api/v1/patient/lab/catalogue?lab_id=` | — | labs + tests + prices | patient |
| POST | `/api/v1/patient/lab/bookings` | `LabBookingRequest { for, lab_id, tests[], home, address?, date, slot, payment{method,account?}, prescription_id? }` | booking (+ payment intent) | `actFor` |
| POST | `/api/v1/patient/lab/bookings/{id}/cancel` | — | booking (+ refund) | owner, before `collected` |
| POST | `/api/v1/lab-partner/bookings/{id}/status` | `{ status, technician?, report? }` | booking | lab partner API key |

## 7. Backend responsibilities (not visible on screen)
- Lab partner integration (webhook/API) moves statuses; `ready` creates `patient_reports` rows in a transaction and fires `LabReportReady` (push/SMS, doctor notification if the test came from that doctor's Rx).
- Refund job on cancel of prepaid bookings (queue `payments`) — prototype only shows "টাকা দেওয়া থাকলে ফেরত পাবেন" without a refund row.
- Scheduler `vaccines:remind` daily (7 days and 1 day before due); `lab:slot-reminder` (night before, fasting instruction).
- Vital alert check on insert (`VitalAlertService`).
- Files on private storage, signed URLs; doctors' access audited.
- Audit: report uploads, explanation views (plan), lab status changes.

## 8. Integrations with other modules
- Doctor Rx (tests), Doctor timeline (reports), AI care (profile facts), Reminders (vaccines), Payments, Family.

## 9. Edge cases
- Lab result uses a different unit (mg/dL vs mmol/L) → store unit as given; flags from lab range.
- Home collection address outside lab zone → only "ল্যাবে যাব".
- Duplicate test booked within 24 h → warn.

## 10. Open questions
- Lab partner contracts, commission on lab bookings, and who handles COD cash.
- AI report explanation: fixed library vs LLM; medical review process.
- Vaccine schedule source (EPI Bangladesh) and private vaccines.

## 11. Prototype reference
`src/portals/patient/Records.jsx` (flags, `EXPLAIN`, vitals, vaccines, documents), `Lab.jsx`; `src/mock/slices/patient.js` (`LABS`, `LAB_TESTS`, `LAB_STEPS`, `DEMO_VALUES`, actions `pat_bookLab`, `pat_cancelLab`, `pat_advanceLab`, `pat_addReport`, `pat_addVital`, `pat_setVaccine`, `pat_addDocument`, `pat_addPayment`); seeds `pat_reports` RP-5/6/8, `pat_vitals`, `pat_vaccines` VX-1…7, `pat_documents`, `pat_labBookings` LB-12.
