# প্রেসক্রিপশন — Patient prescriptions, access requests, send to pharmacy
**Portal:** Patient · **Menu:** প্রেসক্রিপশন (tabs আমার প্রেসক্রিপশন · দেখার অনুমতি) · **Routes:** `/patient/rx`, `/patient/rx?tab=access`, `/patient/rx?open=<rxId>`, `/patient/rx?upload=1` · **Who:** patient / guardian · **Plan/add-on:** Free; AI reading of paper Rx = AI add-on/plan perk · **MVP phase:** 2

## 1. What it does
All prescriptions of the family in one place: digital Rx from doctors (Rx code + QR, medicines explained in plain Bangla — "ওষুধ — সহজ বাংলায়", tests, advice, follow-up), paper Rx uploaded by photo (AI reads, patient reviews "মিলিয়ে নিন"), and **who has seen each Rx** ("কে দেখেছে"). Pharmacies that want to open an Rx (code typed at the counter, someone collecting for the father) appear under **দেখার অনুমতি** — the patient taps "হ্যাঁ, একবার দেখতে দিন" or "না, দেব না". From an Rx the patient can set reminders, share the code (SMS/WhatsApp text), or **send it to a pharmacy with an order** ("ওষুধ খুঁজুন / অর্ডার") — sending with an order is itself the consent.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Rx list | member filter (সবাই / each member), cards with code, doctor, date, days left, "ওষুধ কিনুন" | open detail |
| Code / QR entry | "QR স্ক্যান করুন" (camera) or "৬ অক্ষরের কোড" | open (family only) |
| Rx detail (PtDetailDrawer) | QR + big code, doctor + BMDC, "Assisted by …" if any, medicines in plain Bangla (dose, when, how long, qty), tests, advice, follow-up, "কে দেখেছে" (grants with time/via) | রিমাইন্ডার · ওষুধ কিনুন · শেয়ার |
| Upload paper Rx (PtFormDrawer) | photo, for whom, doctor name, date, note → AI-read fields to review | save → "মিলিয়ে নিন" |
| দেখার অনুমতি tab | pending requests (pharmacy, Rx code, member, reason, time) | না, দেব না · হ্যাঁ, একবার দেখতে দিন |
| আগের সিদ্ধান্ত | past allowed/rejected | — |

## 3. User flows
1. Doctor issues Rx → push + SMS "প্রেসক্রিপশন এসেছে — Rx 5TB3N7" → appears in list; dose reminders auto-created.
2. Patient at Lakeside Pharma counter gives code → pharmacy requests access → patient app: "Lakeside Pharma প্রেসক্রিপশন 3QW9D1 (বাবা) দেখতে চায় — বাবার ওষুধ নিতে আসা ব্যক্তি Rx দেখাতে চেয়েছেন" → "হ্যাঁ" → one-time grant → pharmacy opens it; "কে দেখেছে" shows the grant.
3. If the patient's consent `pharmacy_by_code` is ON, a pharmacy entering the correct code gets a one-time grant without asking (prototype toggle text: "কোড দেখালে ফার্মেসি শুধু সেই প্রেসক্রিপশন দেখবে").
4. "ওষুধ কিনুন" → Find medicines with the Rx lines → choose a pharmacy → order → grant `via=order`.
5. Paper Rx photo → AI extracts doctor/medicines → status `needs_review` → patient checks → `verified` → reminders can start (labelled "কাগজের প্রেসক্রিপশন").

## 4. Business rules
- **"দোকানে কতটা নেবেন?" (2026-11-14):** under each medicine of an open prescription: পুরো নেব · ৭ দিনের · ৩ দিনের (only when shorter than the course) · এবার নেব না. Saved on the Rx (`patientPick`, real build `prescription_patient_picks`), shown pre-selected at any pharmacy that opens the Rx. Items already fully taken show "✓ এই ওষুধ নেওয়া হয়ে গেছে"; a partly taken Rx shows what is left.
- A pharmacy **never** sees an Rx without a grant: `via` = `case` (booking consent `rx_share`), `order` (patient sent it with an order — no second OTP), `request` (patient approved), `code` (patient consent `pharmacy_by_code` on), `patient_share`.
- Grants are **one-time** ("Allow once") and time-limited (expires_at, e.g. 24 h, or after dispensing); revocable by the patient.
- Code lookup inside the patient app opens only Rx of the account's family; otherwise "এই কোড আপনার পরিবারের নয় — OTP দিয়ে অনুমতি লাগবে".
- Issued Rx is read-only for the patient; personal reminder times don't change it.
- Uploaded paper Rx are `source=scanned`, never treated as a doctor-issued digital Rx for Rx-only sales unless a pharmacist verifies the original (pharmacy rule).
- Patient may hide an Rx from caregivers? (open question) — family guardian sees all members' Rx.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `prescriptions`, `prescription_items` | see doctor/rx-builder.md | |
| `prescription_access_requests` | `id`, `prescription_id`, `pharmacy_id`, `requested_by_user_id`, `reason`, `status enum(pending,allowed,rejected,expired)`, `at`, `resolved_at`, `resolved_by_user_id` | expire after 30 min |
| `prescription_access_grants` | `via`, `once`, `expires_at`, `used_at`, `revoked_at`, `granted_by_type/id` | |
| `rx_uploads` | `id`, `patient_id`, `uploaded_by_user_id`, `file_id`, `doctor_name`, `rx_date`, `note`, `source='scanned_prescription'`, `review enum(needs_review,verified,rejected)`, `ai_extract json`, `at` | |
| `patient_consents` | `pharmacy_by_code bool` | me-plans-privacy.md |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/patient/prescriptions?for=` | — | `PatientRxListResource[]` | `actFor` |
| GET | `/api/v1/patient/prescriptions/{id}` | — | `PatientRxResource` (plain-Bangla lines, grants[]) | `actFor` |
| GET | `/api/v1/patient/prescriptions/by-code/{code}` | — | Rx or 404/403 | family only |
| GET | `/api/v1/patient/prescriptions/{id}/share-text` | — | `{ text }` | `actFor` |
| GET | `/api/v1/patient/access-requests?status=pending` | — | requests | self/guardian |
| POST | `/api/v1/patient/access-requests/{id}/allow` | — | grant | self/guardian |
| POST | `/api/v1/patient/access-requests/{id}/reject` | — | request | self/guardian |
| DELETE | `/api/v1/patient/prescriptions/{id}/grants/{grantId}` | — | 204 (revoke) | self/guardian |
| POST | `/api/v1/patient/rx-uploads` | multipart `{ for, file, doctor_name?, date?, note? }` | upload + AI extract job | `actFor` |
| POST | `/api/v1/patient/rx-uploads/{id}/verify` | `{ corrections? }` | upload (`verified`) | `actFor` |
| POST | `/api/v1/pharmacy/prescriptions/access-requests` (pharmacy side) | `{ code, reason }` | request or immediate grant (if consent) | pharmacy staff |

## 7. Backend responsibilities (not visible on screen)
- `RxAccessService` — the single gate for any non-owner read of an Rx: checks a live grant, marks `used_at`, writes an audit row (pharmacy, staff user, Rx, at). Pharmacy endpoints call it; nothing else returns Rx content to pharmacies.
- Access request → event `RxAccessRequested` → push + SMS to patient/guardian with approve link; scheduler `rx-access:expire` every 5 min.
- Paper Rx AI extraction job (queue `ai`): OCR + medicine matching using `lib/search` logic (Bangla/phonetic); stores suggestions only.
- Events: `RxAccessGranted` (pharmacy push "অনুমতি পেয়েছেন"), `RxAccessRejected`.
- Audit: every grant, revoke, view-by-pharmacy (shown to the patient in "কে দেখেছে").

## 8. Integrations with other modules
- Doctor Rx (source), Pharmacy Rx lookup & POS (`rxToPos`), Medicines orders (grant via order), Reminders (schedule), Me privacy (consents), Care Circle (read-only links with consent).

## 9. Edge cases
- Wrong code typed at a pharmacy 5× → rate-limit + alert patient.
- Guardian and member both approve/reject → first decision wins.
- Grant used, pharmacy asks again later → new request (once).
- Upload of an unreadable photo → AI returns nothing → manual fields only.

## 10. Open questions
- Grant expiry time and whether "Allow once" means one view or one dispensing.
- Can an adult family member hide their Rx from the guardian account?
- OTP-based access at the counter when the patient has no smartphone (SMS OTP to patient phone?).

## 11. Prototype reference
`src/portals/patient/Prescriptions.jsx` (code entry, `RxDetail`, upload `ScanRxSheet`, access tab), `common.jsx` (`itemPlain`, `shareText`, `FakeQR`); actions `grantRxAccess`, `pat_resolveAccess`, `pat_uploadRx`, `pat_reviewUpload`, `pat_ensureOwnRx` (PAT_OWN_RX RX-26-5TB3N7); seeds `pat_accessRequests` AR-70 (Popular), AR-71 (Lakeside), `pat_uploads` UP-11.
