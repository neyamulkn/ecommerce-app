# রোগী — Patients & patient timeline
**Portal:** Doctor · **Menu:** রোগী (Patients) · **Routes:** `/doctor/patients`, `/doctor/patients/:id` · **Who:** physician, specialist, provider; assistant (search/create only, no clinical history) · **Plan/add-on:** Free · **MVP phase:** 2

## 1. What it does
Find a patient by phone or name, register a new one, and open one timeline per patient: visits, prescriptions, reports, follow-ups and upcoming appointments. The doctor keeps allergy (অ্যালার্জি) and long-term condition (দীর্ঘমেয়াদি রোগ) tags here — these feed the Rx safety checks (allergy = hard stop). "রোগী দেখা শুরু" opens the consultation workspace (reuses an open appointment or creates an in-room walk-in).

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| List | search box (phone-first, `inputMode=tel`), tabs আমার রোগী (n) · সব রোগী, cards with chronic (amber) + allergy (red) badges | open timeline |
| PatientPicker (Drawer) | search or "নতুন রোগী" form (name, phone, age, sex, weight) | create |
| Timeline header | name, age/sex, phone, weight, member code (NK…) | "রোগী দেখা শুরু" |
| TagCard × 2 (FormPopover add) | অ্যালার্জি / দীর্ঘমেয়াদি রোগ add/remove with 5 s undo toast | add / remove |
| Reports card | list + "রিপোর্ট যোগ" (name, result, file) | add report |
| Event list | visit · Rx · report · follow-up · upcoming appointment, newest first | open item |

## 3. User flows
1. Search "01711…" → server returns matches limited by access scope (§4).
2. Not found → "নতুন রোগী" → duplicate check by phone (same phone may hold a family: guardian + children) → patient created with `member_code`.
3. Open timeline → add allergy "Penicillin" → toast "অ্যালার্জি যোগ — Rx safety check-এ ধরা পড়বে" → next Rx blocks Amoxicillin.
4. Add report (CBC result text + file) → appears in timeline and in the patient app records.
5. "রোগী দেখা শুরু" → workspace.

## 4. Business rules
- **Access scope (privacy):** "আমার রোগী" = patients with an appointment or Rx with this doctor (incl. family members booked by a guardian). "সব রোগী" in the prototype lists everyone — the real build must **not** expose the global patient list. A doctor may search by **exact phone** to find/register a walk-in; full history from other doctors is visible only if the patient's consent `doctors_with_appointment` is on AND the doctor has an active/recent appointment with that patient (patient app → Me → গোপনীয়তা).
- Other doctors' prescriptions/reports are read-only; a doctor edits only tags and reports they added.
- Allergy and condition tags are shared patient data (patient app shows them too); every change is audited with the author.
- Phone is not unique per patient (family share one phone — Nasrin's son and father); uniqueness = `(phone, name, dob/age)` soft check with "এই নম্বরে আগে থেকে আছে" prompt.
- Assistant may create a patient and add a walk-in but cannot open clinical timeline.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `patients` | `id`, `user_id null`, `guardian_patient_id null`, `relation`, `name`, `phone`, `dob null`, `age_years`, `sex enum(M,F,O)`, `weight_kg decimal(5,1)`, `is_pregnant null`, `member_code unique`, `walk_in bool`, `created_by_type/id` | index `phone`; soft delete |
| `patient_allergies` | `patient_id`, `name`, `kind enum(drug,class,food,other)`, `added_by_type/id` | unique `(patient_id, name)` |
| `patient_conditions` | `patient_id`, `name`, `added_by_type/id` | |
| `patient_reports` | `id`, `patient_id`, `name`, `result_text`, `values json null`, `report_date`, `file_id`, `source enum(doctor_upload,patient_upload,lab_booking)`, `uploaded_by_type/id` | shared with patient records-lab.md |
| `consultation_visits` | timeline "visit" rows | |
| `doctor_patient_links` (view or table) | `doctor_id`, `patient_id`, `first_seen_at`, `last_seen_at` | materialised from appointments/Rx for fast "আমার রোগী" |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/doctor/patients?scope=mine&q=` | — | `PatientBriefResource[]` (paginated) | doctor; assistant |
| GET | `/api/v1/doctor/patients/lookup?phone=` | exact phone | `PatientBriefResource[]` (name, age, sex only) | doctor; assistant |
| POST | `/api/v1/doctor/patients` | `StorePatientRequest { name, phone, age_years|dob, sex, weight_kg?, guardian_patient_id?, relation? }` | `PatientResource` | doctor; assistant |
| GET | `/api/v1/doctor/patients/{id}/timeline` | — | `PatientTimelineResource { patient, allergies, conditions, events[] }` | `PatientPolicy@viewClinical` (link + consent) |
| POST | `/api/v1/doctor/patients/{id}/allergies` | `{ name, kind }` | `PatientResource` | doctor |
| DELETE | `/api/v1/doctor/patients/{id}/allergies/{allergyId}` | — | 204 | doctor (soft; undo = re-add) |
| POST/DELETE | `/api/v1/doctor/patients/{id}/conditions[/{cid}]` | `{ name }` | | doctor |
| POST | `/api/v1/doctor/patients/{id}/reports` | multipart `{ name, result_text, file? }` | `PatientReportResource` | doctor |

## 7. Backend responsibilities (not visible on screen)
- `PatientAccessService::canViewClinical(doctor, patient)` — one place for the link + consent rule; used by timeline, Rx history, care case, AI copilot.
- File uploads via the shared uploads service (private disk, signed URLs, virus scan job).
- Event `PatientAllergyAdded` → invalidates cached safety checks of open Rx drafts for that patient; notifies patient app ("ডাক্তার আপনার প্রোফাইলে অ্যালার্জি যোগ করেছেন").
- Audit: every clinical-history view by a doctor (`patient.viewed`, doctor, patient, at) — required for patient privacy disputes; tag add/remove; report upload.
- Performance: timeline built by a union query with limits per type; index `(patient_id, created_at)` on each source.

## 8. Integrations with other modules
- Rx builder (safety checks read allergies/conditions), Consultations (start), patient app Records (same `patient_reports`), Family (guardian links), Care Case (case history).

## 9. Edge cases
- Same phone, several family members → lookup returns all; doctor picks.
- Walk-in with no phone (child) → guardian's phone + relation.
- Allergy text variants ("penicilin") → normalise to the medicine class list where possible; keep free text otherwise.
- Patient revoked consent → timeline shows only this doctor's own records.

## 10. Open questions
- Exact consent model for cross-doctor history: per-doctor grant vs. global toggle (prototype has one global `doctorsWithAppointment`).
- Should providers (পল্লী চিকিৎসক) see other doctors' prescriptions at all?
- Retention period for walk-in-only patients.

## 11. Prototype reference
`src/portals/doctor/Patients.jsx` (`Patients`, `PatientTimeline`, `TagCard`), `common.jsx` (`PatientPicker`); actions `doc_addPatient`, `doc_updatePatient`, `doc_addReport`, `doc_addWalkIn`; seed `patients` in `src/mock/care.js` (pt1 Abdul Karim — Penicillin allergy), `doc_reports`; tour id `doc-patient-list`.

## আপডেট ২০২৬-১১-১৪ — বাসায় কেমন চলছে

- রোগীর পাতায় `AdherenceCard`: শেষ ৭ দিনে রিমাইন্ডার অ্যাপের টিক থেকে কত ডোজ খেয়েছেন (%), কোন ওষুধের কোন বেলা বাদ যাচ্ছে; বাসায় লেখা BP/সুগারের শেষ মাপ ও ট্রেন্ড (`pat_vitals`)। শুধু দেখা।
- RxBuilder: শিশুর সিরাপে ওজন অনুযায়ী লেবেল-হিসাব (`childSyrupDose`) নিরাপত্তা কার্ডে দেখায়।

- **২০২৬-১১-১৫, ফলো-আপ:** প্রতিটা রোগীর উত্তরের কার্ডে অগ্রাধিকার অনুযায়ী একটা বড় "পরামর্শ" বোতাম:
  - 🔴 "এখনই কল করুন"
  - 🟡 "আবার দেখুন — {ডাক্তারের পরের খালি সময়} বুক করুন": এক চাপে বুক হয়। ফলো-আপের ফি নিয়ম নিজে বসে, রোগী SMS পান।
  - 🟢 "ভালো আছেন — দেখা হলো"

  আগের বোতামগুলো (রিপোর্ট, কল, সময় দিন, দেখা হলো) নিচে আগের মতোই আছে।
