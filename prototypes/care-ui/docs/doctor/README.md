# Doctor portal — ডাক্তার পোর্টাল (module index)

One portal for three account types. Permissions follow `doctors.type`:

| Type | Bangla | Can issue Rx | In marketplace | Notes |
|---|---|---|---|---|
| `physician` | রেজিস্টার্ড ডাক্তার (MBBS) | yes | yes (when BMDC verified) | e.g. Dr. Mahmudul (d1) |
| `specialist` | বিশেষজ্ঞ ডাক্তার | yes | yes | receives specialist requests ("আসা কেস") |
| `provider` | পল্লী চিকিৎসক (rural provider) | **never** — writes "পরামর্শপত্র" (recommendation) | **no** | escalates via assisted video; menu labels change |

Route root: `/doctor` (prototype `src/portals/doctor/routes.jsx`). API root: `/api/v1/doctor/*` (doctor-side) — patient-side booking lives in `/api/v1/patient/*`, pharmacy-side in `/api/v1/pharmacy/*`.

**MVP phase:** the pharmacy POS/stock MVP is phase 1. The doctor portal starts in **phase 2** (core: queue, patients, Rx, consult, earnings, schedule, profile) and **phase 3** (partners credit, specialist network, AI add-on, templates/favourites polish).

## Modules

| Doc | Menu (bn / en) | Route(s) | Phase |
|---|---|---|---|
| [dashboard.md](dashboard.md) | হোম / Dashboard | `/doctor` | 2 |
| [queue-serial.md](queue-serial.md) | আজকের সিরিয়াল / Today's Queue | `/doctor/queue` | 2 |
| [patients-records.md](patients-records.md) | রোগী / Patients | `/doctor/patients`, `/doctor/patients/:id` | 2 |
| [rx-builder.md](rx-builder.md) | প্রেসক্রিপশন (provider: পরামর্শপত্র) | `/doctor/rx`, `/doctor/rx/new`, `/doctor/rx/:id` | 2 |
| [consultations-video.md](consultations-video.md) | পরামর্শ (কল) / Consultations | `/doctor/consult`, `/doctor/consult/:apptId` | 2 |
| [followups.md](followups.md) | ফলো-আপ / Follow-ups | `/doctor/followups` | 2 |
| [schedule-chambers.md](schedule-chambers.md) | সময় ও ফি / Schedule & Fees | `/doctor/schedule` | 2 |
| [earnings-plans.md](earnings-plans.md) | আয় / Earnings | `/doctor/earnings` | 2 |
| [partners-credit.md](partners-credit.md) | পার্টনার ও বাকি (provider: ডাক্তার হিসাব) | `/doctor/partners`, `/doctor/pharmacy` (network tab) | 3 |
| [specialists-referral.md](specialists-referral.md) | বিশেষজ্ঞ / আসা রেফারেল | `/doctor/specialists` | 3 |
| [ai-assistant.md](ai-assistant.md) | AI সহায়তা / AI Clinical Assistant | `/doctor/ai` (+ panels inside Rx/consult) | 3 (add-on) |
| [profile-verification.md](profile-verification.md) | প্রোফাইল / Profile & Verification | `/doctor/profile` | 2 |

"ওষুধ ও ফার্মেসি" (`/doctor/pharmacy`: medicine search, "কোথায় সব ওষুধ আছে", order for patient, pharmacy credit) is covered inside [rx-builder.md](rx-builder.md) §8 and [partners-credit.md](partners-credit.md). "হেলথ কমিউনিটি" links to `/community?as=doc` (see `docs/community/`).

## Shared tables owned or heavily used by the doctor portal
Defined once here; module docs reference them.

| Table | Owner | Purpose |
|---|---|---|
| `doctors` | doctor | profile, type, BMDC, fees, slot rules, `available_now` |
| `doctor_chambers`, `doctor_weekly_slots`, `doctor_leaves`, `doctor_assistants`, `doctor_documents` | doctor | schedule & verification |
| `patients`, `patient_allergies`, `patient_conditions` | shared (patient module) | one patient record across portals |
| `appointments` | shared | every booking (chamber / video / audio / review) + fee snapshot |
| `consultations` | doctor | billing state machine per appointment |
| `consultation_visits`, `visit_messages` | doctor | the workspace record + chat |
| `care_cases`, `care_case_events`, `care_case_shares` | shared (cross/care-case) | one case across portals |
| `prescriptions`, `prescription_items`, `prescription_access_grants` | shared | Rx registry |
| `rx_templates`, `rx_template_items`, `rx_layouts`, `doctor_favourites` | doctor | builder helpers |
| `followups` | shared | Rx/case check-ins |
| `specialist_requests`, `specialist_request_recipients`, `specialist_responses`, `referrals` | doctor | network |
| `doctor_partners`, `partner_account_entries` | doctor | consult credit ("বাকি") |
| `doctor_pharmacy_connections`, `doctor_credit_entries` | doctor | medicine-order credit with pharmacies |
| `payouts`, `subscriptions`, `platform_fee_settings`, `booking_quota_usage` | billing (cross/plans-addons-fees) | money |

## Conventions for every doctor module
- Actor = authenticated user with a `doctors` row (or a `doctor_assistants` row acting for that doctor, limited by policy).
- Policies: `DoctorPolicy` (own profile), `AppointmentPolicy`, `ConsultationPolicy`, `PrescriptionPolicy` (`issue` denied for `provider`), `CareCasePolicy` (doctor sees cases assigned to them, opened by them, or sent to them via specialist request).
- Money is integer taka (`unsigned int`), never float. All fee numbers come from `platform_fee_settings` (Admin → "ফি ও প্ল্যান"); nothing is hard-coded in controllers.
- Every status change appends a `care_case_events` row when the record has a `care_case_id`.
- Bangla UI words follow `GLOSSARY.md` (টাকা ফেরত, বাকি, সিরিয়াল, প্রেসক্রিপশন/Rx, ফলো-আপ). The doctor's earnings word is "পাওনা" (allowed exception).
