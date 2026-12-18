# লগইন ও প্রথম সেটআপ / Login & onboarding wizard
**Portal:** Public → Pharmacy · **Menu:** — · **Routes:** `/login`, `/onboarding` · **Who:** pharmacy owner (setup), all staff (login) · **Plan/add-on:** new pharmacy starts on trial · **MVP phase:** 1

## 1. What it does
Login = phone + OTP (details in `cross/auth-otp.md`). The **first-time setup wizard** gets a new pharmacy selling in ~10 minutes: ১ ফার্মেসি ও লাইসেন্স (name, owner, phone, DGDA drug licence number + expiry + photo, trade licence) → ২ ঠিকানা (Division → District → Upazila → Area + map pin) → ৩ ওষুধ (pick from the Global Master or import Excel) → ৪ শুরুর স্টক (strips, cost per strip, expiry, batch per medicine) → ৫ স্টাফ (name, phone, role) → ৬ প্রিন্টার ও রসিদ (58mm / 80mm / A4 / none, header, footer, preview) → done (`setupDone`). The draft survives reloads; the owner may skip to the dashboard and come back.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Stepper (non-interactive progress) | 6 steps | পরের ধাপ / আগের ধাপ |
| Step 1 | profile + licence fields, "মেয়াদ শেষের ৬০ দিন আগে মনে করিয়ে দেব", photo upload | next (needs name + licence no.) |
| Step 2 | location tree from `adm_locations` (fallback list), address text, map pin | next |
| Step 3 | search global master (Bangla/English), common picks, Excel import + template | select |
| Step 4 | per picked medicine: strips, cost/strip, expiry, batch | next |
| Step 5 | staff rows | next |
| Step 6 | printer, receipt header/footer, live receipt preview | "শেষ করুন" |
| "পরে করব" link | save draft → `/pharmacy` | — |

## 3. User flows
1. New owner verified by OTP → `/onboarding` → fills steps → "শেষ করুন" → `sessionCompleteSetup(data)` → medicines added (global → tenant catalog with pack template from form), opening batches + movement `Opening` + WAC, staff rows status `invited` (+ invite SMS), settings profile/invoice saved, `setupDone = true` → toast "সেটআপ সম্পন্ন — ফার্মেসি চালু!" → dashboard.
2. Owner leaves at step 3 → draft saved (`sessionSaveSetup`) → next login lands on `/onboarding` at the same step.
3. Licence data → verification request to admin.

## 4. Business rules
- Step 1 requires pharmacy name and drug licence number; licence expiry must be in the future.
- Opening stock is a **stock-in path**: batches with expiry ≥ today only (expired lines skipped), movement type `Opening`, WAC applied; never via adjustment.
- New tenant medicine from a global row: pack chain from form (syrup/suspension/drop → Bottle; else Box 100 → Strip 10 → Tablet/Capsule), cost default ≈ MRP × 0.86 until real purchase, maxDisc 5, rack `NEW`, reorder 100, `global_medicine_id` set.
- Staff: name + phone required; role default Cashier; plan staff limit enforced.
- Wizard is owner-only; staff never see it.
- Trial plan created at registration (Pro trial, e.g. 14 days — `stk_plan.trial`).

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `onboarding_drafts` (= `ses_setup`) | organization_id, step, data json, finished_at | |
| `organizations` / `pharmacy_settings` | profile (name, owner, phone, address, licence, licence_expiry, trade_licence, tin, bin), invoice (printer, header, footer, show_generic, qr) | |
| `outlets` | default `main` with location + lat/lng | |
| `medicines`, `medicine_packs`, `batches`, `stock_movements` | opening stock | |
| `memberships` | invited staff | |
| `verification_requests` | licence | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET/PUT | `/api/v1/pharmacy/onboarding/draft` | `{ step, data }` | draft | owner (`sessionSaveSetup`) |
| POST | `/api/v1/pharmacy/onboarding/complete` | `{ profile, location, picks[], staff[], invoice }` | summary (medicines, batches, staff) | owner (`sessionCompleteSetup`) |
| GET | `/api/v1/locations/tree` | — | tree | public |
| GET | `/api/v1/global-medicines/search` | q | rows | auth |
| POST | `/api/v1/pharmacy/imports` | `{ kind: medicines\|opening_stock, file_id }` | import preview | owner |

## 7. Backend responsibilities (not visible on screen)
- `OnboardingService::complete()` in ONE transaction: catalog rows, packs, batches, movements, WAC, staff memberships, settings, outlet location, `setup_done`; then events `OnboardingCompleted`, `StaffInvited` (SMS), `VerificationRequested`, onboarding checklist ticks (catalog, stock, staff, printer).
- Plan limits (SKUs, staff) checked before commit.
- Audit "Setup completed" with counts.

## 8. Integrations with other modules
Auth OTP, admin verification, medicine master, locations, imports, staff, settings, partner my-pharmacies / admin onboarding checklists.

## 9. Edge cases
- Excel with unknown medicines → offered as private medicines + submissions to admin.
- Same phone already an owner of another pharmacy → allowed (multi-tenant owner) with membership picker.
- Network drop during complete → idempotency key on the request; retry safe.

## 10. Open questions
- Trial length and plan (Pro trial vs Starter).
- Map pin provider (OSM/Google) and whether pin is required.

## 11. Prototype reference
`src/Login.jsx`, `src/Onboarding.jsx` (steps, `StepMedicines`, `importExcel`, `FALLBACK_LOCATIONS`), `session.js` (`sessionLogin`, `sessionSaveSetup`, `sessionCompleteSetup`, `packFor`, `ses_setup`), `pharmacyStock.js` (`stk_settings.profile/invoice`, `stk_staff`).
