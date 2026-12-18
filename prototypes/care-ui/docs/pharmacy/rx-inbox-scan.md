# Rx ইনবক্স ও প্রেসক্রিপশন স্ক্যান / Rx Inbox & Rx Scan (registry, access, AI scan)
**Portal:** Pharmacy · **Menu:** প্রেসক্রিপশন ও কেয়ার → Rx ইনবক্স · প্রেসক্রিপশন স্ক্যান (AI) (bottom nav "Rx" for CLINICAL) · **Routes:** `/pharmacy/prescriptions`, `/pharmacy/rx-scan` · **Who:** MGMT + pharmacist (`CLINICAL`); POS Rx-code sheet usable by sellers · **Plan/add-on:** **Pro**; Rx scan = add-on `ai_scan` (locked + upgrade prompt otherwise) · **MVP phase:** 2

## 1. What it does
**Rx Inbox** opens a doctor's digital prescription **only** by Rx Code (6 characters, e.g. 8K4P72), by scanning its QR, or by the patient's mobile + OTP — **never by patient name** — and only with the patient's consent ("Allow once" / OTP read out by the patient, or consent given when the patient sent it with an online order or a Care Case booking). An opened Rx shows doctor (BMDC, verified), patient (age, sex, weight, allergies), items with dose/frequency/timing/days, prescribed qty vs our stock and rack, tests and advice; then "সব বিক্রিতে দিন" → POS (only unfilled items), "যা নেই চাহিদায় লিখুন", or "কাছের ফার্মেসিতে খুঁজুন". Every access is logged. **Rx Scan** reads a paper prescription photo with AI: each line shows what was read, the matched catalog medicine, confidence colour, quantity from dose, stock and rack; the pharmacist confirms every line and only then a draft cart goes to POS. AI never sells.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Rx Inbox — finder card | Segmented কোড / QR / মোবাইল; input with validation messages ("নাম দিয়ে প্রেসক্রিপশন খোঁজা যায় না…", "কোড ৬ অক্ষরের হয়", "পুরো ১১ ডিজিটের মোবাইল নম্বর দিন") | খুঁজুন |
| QR Modal (camera, mobile sheet) | scan doctor's Rx QR | — |
| Result: Rx without access → consent panel | patient masked phone; "অ্যাপে অনুমতি চান" or "OTP পাঠান" → OTP input | Allow once / OTP confirm |
| Result: phone → patient's open prescriptions (after OTP) | list | open |
| ChipTabs দোকানে আসা / ওষুধ দেওয়া হয়েছে | Rx this pharmacy has access to (not fully dispensed) / dispensed | open |
| Rx DetailDrawer (`RxView`, wide) | code, status, access badge, doctor, patient, complaint, diagnosis, vitals, items table (phone: cards), tests/advice; draft warning; dispensed note | সব/যা আছে বিক্রিতে দিন · চাহিদায় লিখুন · কাছের ফার্মেসিতে খুঁজুন |
| Rx Scan page | camera / upload start; processing steps (ছবি নেওয়া → লেখা পড়া → তালিকায় মেলানো → স্টক ও তাক); review lines with raw text, match, confidence badge (নিশ্চিত / যাচাই করুন / নিজে দিন), qty/unit, stock; patient name; history list | ঠিক আছে / বদলান / বাদ · খসড়া কার্ট POS-এ · বাতিল |
| POS `RxCodeSheet` / `RxRefForm` / `RxScanReview` | same access rules inside POS; paper-Rx reference (prescriber + reg no) for Rx-only lines | load into cart |

## 3. User flows
1. **Patient shows Rx code**: pharmacist → Rx ইনবক্স → কোড "5TR4K9" → access exists (via Care Case consent) → RxView → all in stock → "সব বিক্রিতে দিন" → POS cart with `rx_id` (+ `care_case_id`) → sale → items dispensed.
2. **No access yet**: code 8K4P72 → consent panel → "OTP পাঠান" → patient reads 6-digit OTP → grant (time-limited, once) → RxView.
3. **By phone**: মোবাইল 01822556677 → OTP to that phone → patient's open prescriptions → open one.
4. **Partial stock**: 1 of 3 items missing → "যা আছে বিক্রিতে দিন" (available qty) + "যা নেই চাহিদায় লিখুন" (requests with `rx_id`) → later the remaining items appear as unfilled on the same Rx.
5. **Paper Rx scan** (add-on): প্রেসক্রিপশন স্ক্যান → photo → AI lines: Napa 97% green, Seclo 93% amber, "Mon?s" 78% amber (alternatives), "Az____" 61% red, illegible line → pharmacist confirms/edits/rejects each → "খসড়া কার্ট POS-এ" → POS (Rx-only lines still need the paper-Rx reference: prescriber + BMDC).

## 4. Business rules
- **Partial dispensing (2026-11-14, `src/lib/rxDispense.js`):** a sale with `rxId` records per item what was actually given (`rx.dispense[medicineId]` in base units; a substitute counts for the item it replaced; `rx.dispenseLog` keeps who/when/sale/substitute). Status stays `issued` (flag `partial`) until every item is fully given, then `dispensed`. `rxToPos`, the POS patient lookup and the patient app load only what is left, so the rest can be taken at any pharmacy. Real build: `prescription_items.dispensed_base_qty` + `prescription_dispenses` rows, computed server-side in the sale transaction.
- **Search keys**: Rx code `^[A-Z0-9]{6}$` (optional `RX-26-` prefix stripped), QR (encodes code + signature), or full 11-digit BD mobile. Name search is rejected server-side (privacy).
- **Consent / access grants**: a pharmacy can read an Rx only with an active grant:
  - `otp` — patient reads an OTP sent to the patient's phone (6 digits, 5 min, 3 tries); grant valid 24 h, `once` (one dispensing session) by default.
  - `app` — patient taps "Allow" in the app after the pharmacy's request.
  - `order` — patient attached the Rx to an online order to this pharmacy (no second OTP).
  - `case` — consent captured at Care Case booking ("Rx এই ফার্মেসিতে আসবে — রোগী রাজি") → auto-grant when the doctor issues the Rx.
  Grants are revocable by the patient; expired grants hide the Rx again.
- **Access log**: every lookup (found / not found / denied), OTP send/verify, view, POS load, print → `prescription_access_logs` (who, pharmacy, outlet, via, ip/device, at). Patients can see "কে কখন দেখেছে".
- Connected doctors do **not** give automatic access to their patients' prescriptions (inbox lists only granted Rx).
- Draft Rx cannot be sold ("ইস্যু না হলে বিক্রি করা যাবে না"); revoked/cancelled Rx cannot be sold.
- **Prescribed vs sold**: each item tracks `dispensed_qty_base` across sales (any pharmacy with access); POS loads only `remaining = prescribed − dispensed`; Rx status `issued → partially_dispensed → dispensed`; refill prescriptions (`refill = true`) allow repeat per doctor's rule.
- Substitution (same generic + strength) only with pharmacist confirmation, recorded on the sale line (`substituted_for`).
- Data minimisation: pharmacy view shows what dispensing needs (items, doctor, patient age/sex/weight/allergies); diagnosis shown only if the doctor marks it shareable (open question).
- **AI Rx scan**: AI never invents a medicine (only catalog/master matches), never states stock or price (DB does), never adds to cart by itself; confidence ≥95 green · 75–94 amber with ranked alternatives · <75 red manual; handwriting shows cropped snippet + candidates [ঠিক আছে] [নিজে খুঁজুন] [পড়া যাচ্ছে না]; qty from dose (1+1+1 × 5 দিন = 15 Tablet → 1 Strip + 5 Tablet); Rx-only/controlled lines need pharmacist confirmation + paper-Rx reference; the photo is stored with the scan for audit; patient name optional.
- `ai_scan` add-on required for scan; usage metered per scan.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `prescriptions` | `id` (RX-26-8K4P72), `code` (6), `patient_id`, `doctor_id`, `care_case_id`, `appointment_id`, `assisted_by_provider_id`, `status` (draft/issued/partially_dispensed/dispensed/cancelled), `kind` (prescription/advice), `complaint`, `diagnosis`, `diagnosis_shareable`, `vitals` json, `tests` json, `advice`, `follow_up_days`, `refill`, `issued_at`, `qr_signature` | owned by doctor module; unique `code` |
| `prescription_items` | `id`, `prescription_id`, `master_medicine_id`, `name`, `dose`, `per_day`, `timing`, `days`, `route`, `qty`, `unit_code`, `qty_override`, `schedule` json, `dispensed_qty_base` | |
| `prescription_access_grants` | `id`, `prescription_id`, `grantee_pharmacy_id`, `via` (otp/app/order/case), `ref_type`, `ref_id`, `once`, `granted_at`, `expires_at`, `used_at`, `revoked_at`, `consent_text`, `consent_by` | unique active per (rx, pharmacy) |
| `prescription_access_logs` | `id`, `prescription_id` null, `pharmacy_id`, `outlet_id`, `user_id`, `action` (lookup/otp_sent/otp_verified/otp_failed/view/load_pos/print/denied), `key_type` (code/qr/phone), `ip`, `device_id`, `at` | append-only; patient-visible |
| `rx_otp_challenges` | `id`, `patient_id`, `phone`, `pharmacy_id`, `code_hash`, `expires_at`, `attempts`, `verified_at` | see cross/auth-otp.md |
| `rx_dispensations` | `id`, `prescription_item_id`, `sale_id`, `sale_line_id`, `pharmacy_id`, `qty_base`, `substituted_for_medicine_id` null, `pharmacist_id`, `at` | prescribed vs sold |
| `rx_scans` | `id`, `pharmacy_id`, `number` (SCN-41), `patient_name`, `source` (camera/upload), `file_id`, `status` (processing/review/sent/discarded), `model`, `cost_tokens`, `created_by`, `at`, `sale_id` null | |
| `rx_scan_lines` | `rx_scan_id`, `raw_text`, `crop_file_id`, `matched_medicine_id` null, `alternatives` json `[{id, score}]`, `confidence`, `qty`, `unit_code`, `dose_text`, `state` (pending/confirmed/rejected), `confirmed_by` | |
| `dispensing_register` | DGDA rows written at sale | registers.md |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| POST | `/api/v1/pharmacy/rx/lookup` | `key_type` (code/qr/phone), `value` | code/qr: `{ rx_id, has_access, patient_masked_phone }`; phone: `{ challenge_id }` | `rx.view` (CLINICAL + sellers via POS) — throttled 10/min |
| POST | `/api/v1/pharmacy/rx/{id}/access/request-app` | — | `{ requested }` (push to patient) | `rx.view` |
| POST | `/api/v1/pharmacy/rx/{id}/access/otp` | — | `{ challenge_id, masked_phone }` | `rx.view` |
| POST | `/api/v1/pharmacy/rx/access/otp/verify` | `challenge_id`, `otp` | `{ grant, prescriptions[] }` | `rx.view` — `grantRxAccess` |
| GET | `/api/v1/pharmacy/rx` | `tab` (inbox/dispensed) | Rx with active grant | `rx.view` |
| GET | `/api/v1/pharmacy/rx/{id}` | — | `RxResource` (items + remaining + our stock + rack) — 403 without grant | `rx.view` |
| POST | `/api/v1/pharmacy/rx/{id}/to-pos` | `items[{item_id, qty?}]` | `{ pos_draft }` (remaining only) | `pos.sell` — `rxToPos` / `sendToPos` |
| POST | `/api/v1/pharmacy/rx/{id}/request-missing` | — | `{ request_ids[] }` | `requests.create` — `addRequest(rxId)` |
| GET | `/api/v1/pharmacy/rx/{id}/access-log` | — | log rows (own pharmacy) | MGMT |
| POST | `/api/v1/pharmacy/rx-scans` | multipart `photo`, `patient_name?` | `{ scan_id, status: processing }` | `rx.scan` + add-on `ai_scan` |
| GET | `/api/v1/pharmacy/rx-scans/{id}` | — | scan + lines | `rx.scan` |
| PATCH | `/api/v1/pharmacy/rx-scans/{id}/lines/{lineId}` | `state`, `matched_medicine_id`, `qty`, `unit_code` | line | `rx.scan` |
| POST | `/api/v1/pharmacy/rx-scans/{id}/send-to-pos` | — | `{ pos_draft }` (confirmed lines only) | `rx.scan` — `pcSaveScan(status sent)` + `sendToPos` |
| POST | `/api/v1/pharmacy/rx-scans/{id}/discard` | — | scan | `rx.scan` — `pcSaveScan(status discarded)` |
| GET | `/api/v1/pharmacy/rx-scans` | — | history | `rx.scan` |

## 7. Backend responsibilities (not visible on screen)
- `RxAccessService` — the only gate: `canRead(pharmacy, rx)` checks an active, unexpired, unrevoked grant; every Rx endpoint and the POS Rx load go through it; writes access logs. `once` grants are consumed at the first POS load/sale.
- OTP: generated server-side, hashed, SMS via queue `sms`, rate-limited per phone and per pharmacy; no demo OTP in production.
- Auto-grant on issue: doctor `issueRx` → if the case has `consent.rx_share` and a booking pharmacy → grant `via=case` + pharmacy notification "Rx এসেছে — <patient>" (care-desk.md).
- `PrescriptionDispenseGuard` (used by POS and online orders): Rx issued, grant active, remaining qty, substitution rules, controlled-drug register requirement; after sale writes `rx_dispensations`, updates item `dispensed_qty_base` and Rx status in the sale transaction.
- AI scan: `ProcessRxScan` job (queue `ai`) → OCR/vision model → line parser (dose pattern `1+0+1`, `x 5 days`, `tsf`) → `CatalogMatcher` (catalog + master only) → confidence + alternatives; deterministic qty calc (`per_day × days` → `splitToUnits`); if AI unavailable → "ছবি পড়া যাচ্ছে না — নিজে লিখুন". Usage metering for `ai_scan`.
- Policies: `PrescriptionPolicy@viewAsPharmacy` (grant), `RxScanPolicy` (+ add-on middleware `EnsureAddon:ai_scan`, plan Pro).
- Events: `RxAccessGranted` → pharmacy bell "Rx অ্যাক্সেস পেয়েছেন — <code>"; `RxDispensed` → patient app timeline + doctor follow-up; `RxScanCompleted` → broadcast to the waiting screen.
- Audit: access log (above) + scan confirm/reject decisions.
- Retention: scan photos 1 year (setting), access logs ≥ 5 years (regulatory).

## 8. Integrations with other modules
- Doctor portal (issue Rx, QR, code), Patient app (grant/revoke, see access log, send Rx to pharmacy), POS (`RxCodeSheet`, `RxRefForm`, `RxScanReview`, controlled checks), Care Desk (case Rx → POS), Online orders (Rx via order), Requests (missing items), Stock Network (find missing nearby), DGDA registers (dispensing register), Follow-ups.

## 9. Edge cases
- Wrong OTP 3 times → challenge locked 15 min; log `otp_failed`.
- Same Rx at two pharmacies → each needs its own grant; remaining qty is global (first sale wins; second sees reduced remaining).
- Rx issued for a medicine not in our catalog → line shows "ক্যাটালগে নেই" → substitute (same generic) or request.
- Patient revokes during a POS session → POS load fails with "রোগী অনুমতি তুলে নিয়েছেন".
- Scan photo of a non-prescription → all lines red → nothing sendable.

## 10. Open questions
- Grant duration and "once" semantics (one sale vs 24 h).
- Should pharmacists see diagnosis at all?
- Refill rules (how many repeats, interval) — set by doctor per Rx?
- Store scan photos permanently with the sale for DGDA inspection?

## 11. Prototype reference
- Screens: `src/portals/pharmacy/RxInbox.jsx` (finder, `ConsentPanel`, `RxView`, `QrSheet`), `src/portals/pharmacy/RxScan.jsx` (`DEMO_READ`), POS parts `src/portals/pharmacy/P1_RxGate.jsx` (`RxCodeSheet`, `RxRefForm`, `PhoneOtp`), `src/portals/pharmacy/pos/RxScanReview.jsx`.
- Actions: `grantRxAccess`, `rxToPos`, `issueRx`, `saveRx`, `placeOrder` (grant via order) (shared.js); `pcSaveScan` (pharmacyCare); `sendToPos`, `addRequest`, `completeSale` (store).
- State: `prescriptions` (care.js: RX-26-8K4P72 no access, RX-26-3QW9D1 access once, RX-26-7HM2C8 draft, RX-26-5TR4K9 access via case CC-10294), `pc_scans` (SCN-41 sent, SCN-38 discarded), `DEMO_OTP` (session.js).
- Prototype gaps: inbox also lists Rx of **connected doctors without any grant** (`hasAccess(r) || connected.has(r.doctorId)`), contradicting "only with consent"; no access log exists; grants never expire; Rx Inbox demo OTP is 4 digits (`4821`) while POS uses 6 (`123456`); `completeSale` marks the whole Rx `dispensed` even after a partial sale; Rx Scan confidence bands are 90/60 while POS_BRIEF and `RxScanReview` use 95/75; badge "একবার খোলার অনুমতি" shows for case/order grants too.
