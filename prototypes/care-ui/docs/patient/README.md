# Patient portal — রোগীর অ্যাপ (module index)

Mobile-first app (phone frame on desktop) at `/patient`. Demo user: Nasrin Akter (`pt3`), guardian of Ayaan (`pt4`, ছেলে) and Abul Kashem (`pt5`, বাবা). Every page works "for" the selected family member (`pat_member` → real build: `?for=<patient_id>` validated against the guardian link).

Bottom nav: হোম · প্রেসক্রিপশন · ওষুধ · রিমাইন্ডার · আমি. Side links: ডাক্তার ও AI · অর্ডার · স্টকের অপেক্ষায় · ল্যাব টেস্ট · হেলথ রেকর্ড · পরিবার · হেলথ কমিউনিটি.

API root: `/api/v1/patient/*` (authenticated patient user = account owner; acts for self or linked family members). Overlays stay inside the phone frame (`PtModal`, `PtDrawer`).

**MVP phase:** pharmacy MVP = phase 1. Patient app **phase 2** (Rx, reminders, medicine search/order, doctors booking, AI care, family, me/privacy) and **phase 3** (lab booking, refill subscriptions, photo-Rx orders, returns, plans).

## Modules

| Doc | Menu (bn / en) | Route(s) | Phase |
|---|---|---|---|
| [home-reminders.md](home-reminders.md) | হোম · রিমাইন্ডার / Home, Reminders | `/patient`, `/patient/reminders` | 2 |
| [ai-care.md](ai-care.md) | ডাক্তার ও AI → AI-কে জিজ্ঞেস | `/patient/doctors?tab=ai` | 2 |
| [doctors-booking.md](doctors-booking.md) | ডাক্তার ও AI (খুঁজুন · এখনই · সিরিয়াল) | `/patient/doctors?tab=find\|now\|appts` | 2 |
| [prescriptions.md](prescriptions.md) | প্রেসক্রিপশন / Prescriptions | `/patient/rx?tab=…` | 2 |
| [medicines-orders.md](medicines-orders.md) | ওষুধ · অর্ডার · স্টকের অপেক্ষায় | `/patient/medicines`, `/patient/orders`, `/patient/waiting` | 2 (subscriptions, photo order, returns: 3) |
| [family.md](family.md) | পরিবার / Family | `/patient/family` | 2 |
| [records-lab.md](records-lab.md) | হেলথ রেকর্ড · ল্যাব টেস্ট | `/patient/records`, `/patient/lab` | 2 (lab: 3) |
| [me-plans-privacy.md](me-plans-privacy.md) | আমি / Me (profile, plan, privacy, notifications, payments) | `/patient/me` | 2 (paid plans: 3) |

## Shared rules for every patient module
- **No wallet.** Patients pay per booking/order (bKash / Nagad / card / COD for medicine). Patient "credit" exists only from refunds (doctor no-show / auto-cancel), expires after `refund.credit_months` (6), usable with any doctor, withdrawable only to the original method.
- **AI never diagnoses or prescribes**; patient mode never shows medicine names or doses. Label everywhere: "AI সহায়তা — এটা চিকিৎসা বা রোগ নির্ণয় নয়".
- **Consent first:** a pharmacy sees a prescription only with an explicit grant (order, access request approved, Rx code consent, or booking consent). A doctor sees history per the patient's privacy toggles.
- Guardian acting for a family member is recorded as `actor_user_id` + `subject_patient_id` on every write.
- Policies: `PatientSelfPolicy` (`actFor(user, patient)` = self or guardian link), `PrescriptionPolicy@viewAsPatient`, `OrderPolicy`, `CareCasePolicy@viewAsPatient`.
- Money: integer taka; all fees from `platform_fee_settings`.

## Main tables used (owners)
| Table | Owner | Used for |
|---|---|---|
| `patients`, `patient_allergies`, `patient_conditions`, `patient_guardians` | patient | profile & family |
| `appointments`, `consultations` | shared/doctor | bookings |
| `care_cases`, `care_case_events`, `care_case_shares` | cross | AI checks |
| `prescriptions`, `prescription_items`, `prescription_access_grants`, `prescription_access_requests`, `rx_uploads` | shared | Rx |
| `dose_logs`, `reminder_time_prefs`, `reminder_prefs`, `patient_medications`, `prn_logs` | patient | reminders |
| `orders`, `order_lines`, `order_returns`, `waitlist_items`, `refill_subscriptions` | shared (pharmacy owns fulfilment) | medicines |
| `patient_reports`, `vital_readings`, `vaccinations`, `patient_documents`, `lab_partners`, `lab_tests`, `lab_bookings` | patient | records |
| `payments`, `patient_credits`, `patient_refunds`, `subscriptions`, `patient_consents`, `notification_prefs` | billing/patient | me |
