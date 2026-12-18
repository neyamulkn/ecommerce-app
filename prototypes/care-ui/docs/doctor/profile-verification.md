# প্রোফাইল ও যাচাই — Profile & BMDC verification
**Portal:** Doctor (+ Admin verification queue) · **Menu:** প্রোফাইল (Profile & Verification) · **Routes:** `/doctor/profile`; admin `/admin/verifications` (owned by admin docs) · **Who:** physician, specialist, provider (own profile); admin/verifier (approve) · **Plan/add-on:** Free · **MVP phase:** 2

## 1. What it does
The doctor's identity and public profile. Shows type, degrees, BMDC number, specialty, experience, languages and "যা করতে পারেন" (what this account may do), a verification checklist (ফোন ও NID → BMDC যাচাই / পল্লী চিকিৎসকের সনদ → ডিগ্রি / বিশেষজ্ঞতা → রোগীরা প্রোফাইল দেখতে পান), uploaded documents with status, and a live preview "রোগী আপনার প্রোফাইল যেমন দেখবেন". Changing degree or BMDC resets verification ("ডিগ্রি/BMDC বদলেছে — আবার যাচাই হবে"). Only BMDC-verified physicians/specialists appear in the patient marketplace and can issue prescriptions; providers are never listed publicly.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| আমার তথ্য card | type badge, degrees, BMDC ✓ (provider: "প্রযোজ্য নয় (নিবন্ধিত চিকিৎসক নন)"), specialty, experience, languages, capabilities line | — |
| যাচাই card | 4-step checklist + documents list (StatusBadge pending/verified/rejected) | "ডকুমেন্ট আপলোড" |
| Public preview | doctor card as patients see it (photo, BMDC, fees, chambers, rating) with sample "সিরিয়াল নিন"; provider: explanation that providers are not public | — |
| Edit FormDrawer | name, degrees, BMDC, specialty, experience, languages, bio | save (warn on credential change) |

## 3. User flows
1. Sign-up (OTP, cross/auth-otp) → choose type (MBBS doctor / specialist / পল্লী চিকিৎসক) → phone + NID.
2. Upload BMDC registration certificate (provider: LMAF/RMP certificate), NID, postgraduate degree (specialist).
3. Admin verifier checks BMDC number against the BMDC register (manual or API), name match with NID → approve each document → `verified_at` set → checklist done → profile visible to patients; Available Now and Rx issue unlocked.
4. Doctor edits BMDC or degrees later → `verified_at = null`, profile hidden from marketplace, Rx issue blocked until re-verified; existing issued Rx unaffected.
5. Rejected document → reason shown; re-upload.

## 4. Business rules
- `PrescriptionPolicy@issue` requires `type in (physician,specialist)` AND `verified_at not null` AND BMDC document verified.
- Marketplace listing requires verified + at least one active chamber or online schedule + published fees. Providers: never listed; visible only to connected pharmacies/doctors and in community as "Healthcare Provider".
- BMDC number format validated (`A-\d{4,6}` for MBBS/BDS register prefixes) and unique across doctors.
- Credential fields (`degrees`, `bmdc_no`, `type`) are change-controlled: editing creates a pending change request and resets verification; cosmetic fields (bio, languages, photo) save immediately.
- Specialist type requires a verified postgraduate degree document.
- Community "Verified Doctor" badge and doctor-only post types follow the same `verified_at` (community docs).
- Repeated doctor no-shows (≥ threshold) can put the profile under review ("আবার হলে প্রোফাইল যাচাই হবে").

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `doctors` | `id`, `user_id`, `type enum(physician,specialist,provider)`, `name`, `name_bn`, `degrees`, `bmdc_no unique null`, `specialty`, `languages json`, `experience_years`, `bio`, `photo_file_id`, `verified_at`, `verification_status enum(pending,verified,rejected,suspended)`, `rating_avg`, `reviews_count`, `listed bool (computed)` | soft delete |
| `doctor_documents` | `id`, `doctor_id`, `kind enum(bmdc_cert,nid,pg_degree,provider_cert,other)`, `file_id`, `status enum(pending,verified,rejected)`, `reject_reason`, `reviewed_by`, `reviewed_at` | private storage |
| `doctor_change_requests` | `doctor_id`, `changes json`, `status`, `reviewed_by` | credential edits |
| `verification_logs` | `subject_type doctor`, `subject_id`, `action`, `actor`, `note`, `at` | admin audit |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/doctor/profile` | — | `DoctorProfileResource { profile, checklist[], documents[], preview }` | self |
| PATCH | `/api/v1/doctor/profile` | `UpdateDoctorProfileRequest` (cosmetic fields) | profile | self |
| POST | `/api/v1/doctor/profile/credential-change` | `{ degrees?, bmdc_no?, type? }` | change request (+ verification reset) | self |
| POST | `/api/v1/doctor/documents` | multipart `{ kind, file }` | document (`pending`) | self |
| GET | `/api/v1/admin/verifications?type=doctor&status=pending` | — | queue | admin `verify_doctors` |
| POST | `/api/v1/admin/verifications/documents/{id}` | `{ decision: verify\|reject, reason? }` | document | admin |
| GET | `/api/v1/doctors/{id}` (public) | — | `PublicDoctorResource` (no phone, no private docs) | public; only listed doctors |

## 7. Backend responsibilities (not visible on screen)
- `DoctorVerificationService`: when all required documents are verified → set `verified_at`, `verification_status=verified`, event `DoctorVerified` (SMS "আপনার প্রোফাইল যাচাই হয়েছে — রোগীরা এখন দেখতে পাবেন"); on credential change → unset, event `DoctorVerificationReset` (unlist, cancel `available_now`).
- Optional BMDC register lookup job (queue `default`) storing the raw response for audit.
- Files: private disk, signed URLs for admin only; virus scan; images of NID never exposed in API resources.
- Public profile cache (5 min) busted on profile/fee/schedule change.
- Audit: every verification decision, credential change, document view by admin.

## 8. Integrations with other modules
- Auth/OTP, Admin verification, Rx issue policy, patient marketplace & community badges, Partners (`verified` flag of a doctor partner), Earnings (no-show review).

## 9. Edge cases
- BMDC expired/suspended → admin sets `suspended`; Rx issue blocked; patients with future bookings notified and refunded.
- Same person registers twice → BMDC uniqueness blocks the second.
- Provider tries to enter a BMDC number → allowed only if they switch type to physician (re-verification).

## 10. Open questions
- BMDC verification method (manual check vs. API access).
- Provider credential standard (LMAF/RMP certificate types accepted).
- Do ratings come from verified visits only (community "যাচাইকৃত ভিজিট") or any booking?

## 11. Prototype reference
`src/portals/doctor/Profile.jsx`; `lib.js` (`TYPE_LABEL`, `useDoc().canPrescribe`); action `doc_updateDoctor` (documents, credential change → `verified: false`); seed `doctors` in `src/mock/care.js` (d1 BMDC A-45210, d2 A-38817, p1 `bmdc: null`).


## Career timeline (2026-11-23)
- `careerTimeline(d)` (lib/doctorProfile.js) merges `education[]` + `jobs[]` sorted by start year; jobs may overlap; `jobs[].to` (optional year) for past jobs. Shown by `ui/CareerTimeline.jsx` on the doctor's profile ("কর্মজীবন") and the public page ("শিক্ষা ও কর্মজীবন").
- No separate "Professional Journey" menu: daily work lives in queue / patients / Rx / follow-ups; career is a profile section. All rows are self-reported; only BMDC is marked verified.
- Real build: `doctor_educations`, `doctor_employments (from_year, to_year, is_current)` — no HR verification workflow.
