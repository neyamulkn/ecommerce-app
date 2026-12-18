# পরিবার — Family members & guardian access
**Portal:** Patient · **Menu:** পরিবার (Family) + member switcher on every page · **Routes:** `/patient/family`, `/patient/family?add=1` · **Who:** account owner (guardian); adult members via their own consent · **Plan/add-on:** Free (Care plan advertises "পরিবারের ৫ জন" + caregiver alerts) · **MVP phase:** 2

## 1. What it does
"এক অ্যাকাউন্টে পরিবারের সবার প্রেসক্রিপশন, রিমাইন্ডার, টিকা ও রিপোর্ট।" The account owner adds members (name, relation ছেলে/মেয়ে/বাবা/মা/স্বামী/স্ত্রী/ভাই/বোন/অন্যান্য, age, sex, allergies, long-term conditions). Each member is a real `patients` row linked to the guardian, so doctors, pharmacies and the AI engine see one patient record. The member switcher ("এঁর জন্য দেখুন") sets whose doses, Rx, appointments and records the app shows. Members over 18 must consent (OTP) before the guardian can see their records.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Member cards | avatar, relation · age · sex, chronic (amber) & allergy (red) badges, counts (Rx, serials, vaccines due), active ring | "এঁর জন্য দেখুন" / edit (not self) |
| Add/edit FormDrawer | নাম, সম্পর্ক, বয়স, লিঙ্গ, অ্যালার্জি (comma), দীর্ঘমেয়াদি রোগ (comma); note about 18+ consent; dirty check "বাদ দেবেন?" | সেভ করুন |
| MemberPicker (shared) | chips on Home, Reminders, Rx, Records, booking "কার জন্য?" | switch |

## 3. User flows
1. Nasrin adds "Raisa, মেয়ে, 4, F" → new patient with `guardian = Nasrin`, phone = guardian's phone → becomes active member.
2. Adds father (68) → because 18+, an OTP/consent request goes to the father's phone (or he consents in person via OTP on Nasrin's phone) → link `active` only after consent; until then only Nasrin-created bookings for him are visible.
3. Switch to Ayaan → Home shows Ayaan's doses; booking/AI default to Ayaan.
4. Edit allergy for Ayaan → shared patient record updated (doctor sees it).

## 4. Business rules
- Guardian link types: `minor` (< 18, guardian full access), `adult_consented` (OTP consent, revocable by the adult), `pending`.
- Every action records `actor_user_id` (guardian) and `patient_id` (member).
- A member can belong to more than one guardian account (e.g. both parents) — each link separate.
- Phone of a minor defaults to the guardian's phone; one phone may hold several patient records.
- When a minor turns 18 → link becomes `pending` until the adult consents (notify both).
- Member count limit by plan (Care: 5) — not enforced in the prototype (open question).
- Deleting a member = unlink only; the medical record stays (doctors' records are legal records).

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `patients` | `guardian_patient_id` (primary guardian, legacy), `relation`, `phone`, `age_years`/`dob`, `sex`, `user_id null` | |
| `patient_guardians` | `id`, `guardian_user_id`, `guardian_patient_id`, `member_patient_id`, `relation`, `link_type enum(minor,adult_consented,pending)`, `consent_otp_ref`, `consented_at`, `revoked_at` | unique `(guardian_user_id, member_patient_id)` |
| `patient_allergies`, `patient_conditions` | shared | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/patient/family` | — | `FamilyMemberResource[]` (counts) | self |
| POST | `/api/v1/patient/family` | `StoreFamilyMemberRequest { name, relation, age_years, sex, allergies[], conditions[], phone? }` | member (+ consent pending if 18+) | self |
| PUT | `/api/v1/patient/family/{patientId}` | same | member | guardian with active link |
| POST | `/api/v1/patient/family/{patientId}/consent/send` | — | `{ otp_sent_to }` | guardian |
| POST | `/api/v1/patient/family/{patientId}/consent/verify` | `{ otp }` | link `adult_consented` | guardian |
| DELETE | `/api/v1/patient/family/{patientId}` | — | 204 (unlink) | guardian / member |

## 7. Backend responsibilities (not visible on screen)
- `PatientSelfPolicy::actFor(user, patient)` used by every patient endpoint (self, minor link, consented adult link).
- OTP via cross/auth-otp (rate-limited); consent stored with timestamp and OTP reference.
- Scheduler `family:age-check` daily: minors turning 18 → link `pending` + SMS to both.
- Events: `FamilyMemberAdded`, `GuardianConsentGranted/Revoked`.
- Audit: link creation, consent, revocation, guardian edits to medical tags.

## 8. Integrations with other modules
- Every patient module (member switcher), doctor portal (patient record, phone lookup returns family), Care Circle (community) uses guardian link for consent changes, Community "verified visit" counts family visits.

## 9. Edge cases
- Two guardians edit the same allergy → last write + audit trail.
- Adult revokes consent → guardian loses read access immediately; future reminders for that member stop on the guardian device.
- Duplicate member (already exists from a pharmacy walk-in with same phone/name) → offer "এই রেকর্ডটি কি আপনার পরিবারের?" link instead of creating a new one (needs OTP of that phone).

## 10. Open questions
- 18+ consent is only a note in the prototype (`pat_saveMember` links without OTP; demo father pt5 is 68) — confirm the consent flow.
- Plan-based member limit (Care = 5?) and what Free allows.
- Can a guardian unlink a minor that another guardian also manages?
- UI label uses "এলার্জি" while GLOSSARY/other screens use "অ্যালার্জি" — align.

## 11. Prototype reference
`src/portals/patient/Family.jsx`, `common.jsx` (`usePatient`, `MemberPicker`, `relation`); actions `pat_saveMember`, `pat_setMember`, `pat_updateProfile`; seed `patients` pt3 (family [pt4, pt5]), pt4 Ayaan (guardian pt3, ছেলে), pt5 Abul Kashem (guardian pt3, বাবা); tour id `fam-add`.
