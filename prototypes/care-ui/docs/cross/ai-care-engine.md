# AI কেয়ার ইঞ্জিন / AI care engine
**Portal:** Pharmacy (Care Desk, POS "রোগীর সমস্যা? (AI)"), Patient (AI check), Doctor (copilot), Provider (পল্লী চিকিৎসক) · **Menu:** Pharmacy → প্রেসক্রিপশন ও কেয়ার → কেয়ার ডেস্ক; Patient → সমস্যা বলুন; Doctor → AI / case view · **Who:** pharmacist (+MGMT), patient, doctor, provider · **Plan/add-on:** pharmacy `ai_care` add-on + Pro tier; patient free; doctor/provider included · **MVP phase:** 3

## 1. What it does
One **deterministic, explainable** engine for every portal: adaptive questions (one at a time) → **fixed red-flag rules (run before and without AI)** → one of 4 care levels → next step for this portal. AI only writes the plain-language summary. It **never diagnoses, never prescribes, never finishes a sale**. If AI is unavailable the same flow runs as "গাইডেড প্রশ্নে চালিয়ে যান" (rules only).

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Step ১ কে | patient (existing or quick add), age, sex, weight; patient mode prefills from profile ("এই তথ্য ঠিক আছে?") | next |
| Step ২ কী সমস্যা | complaint chips (জ্বর, কাশি, পেট খারাপ, মাথাব্যথা, অ্যালার্জি, ব্যথা, অ্যাসিডিটি, বুক ব্যথা, র‍্যাশ), free text, 🎤; then one question at a time as big chips / steppers | answer |
| Step ৩ ফলাফল | one colour card: level, plain reason, "তথ্য কতটা পূর্ণ %" + missing items, danger signs in red, advice, OTC options (pharmacy only), next-best-action buttons | অনুমোদন / বদলান / ডাক্তারে পাঠান / জরুরি |
| Advice slip / referral slip | printable Bangla layouts | print |
| Doctor copilot | re-runs rules on saved answers: what was asked, missing, why routed | read |

## 3. User flows
1. **Pharmacy:** cashier taps "রোগীর সমস্যা? (AI)" in POS (locked without `ai_care`) → 3 steps → 🟢/🟡: pharmacist picks OTC → "Approve & Add to POS" (`sendToPos` with `caseId`) → sale closes the case (`pcCaseSold`). 🟠: book online doctor (see `cross/care-case.md`). 🔴: no sale; 999 / 16263, nearest hospital list (`pc_hospitals`), referral slip.
2. **Patient:** "সমস্যা বলুন — AI সাহায্য করবে" → prefill card → questions only for what is missing → 🟢 ঘরে যত্ন + warning signs + "কাছের ফার্মেসিতে ফার্মাসিস্টের সাথে কথা বলুন"; 🟠 suggested specialty → doctor list (online now / earliest, fee, rating, BMDC) → mode → pay → booked with AI summary attached; 🔴 emergency only, **no booking**.
3. **Provider:** same questions → recommendation "পরামর্শ — প্রেসক্রিপশন নয়" → "বড় ডাক্তার দেখান" → assisted video (patient sits with the provider).
4. **Doctor:** opens a case that arrived with answers → copilot shows level, reasons, missing %, asked list, summary — no re-asking.

## 4. Business rules
- **Modes:** `patient` (most conservative: advice + next step, **no medicine names/doses**, own medicine list becomes "এখন অন্য ওষুধ চলছে — নতুন কোনো ওষুধের আগে ফার্মাসিস্টকে বলুন"); `pharmacy` (OTC options, pharmacist decides); `provider` (recommendation, specialist route); `doctor` (copilot; interactions/dose checks stay in the doctor portal).
- **Levels:** `green` 🟢 নিজে যত্ন · `review` 🟡 ফার্মাসিস্ট দেখবেন · `yellow` 🟠 ডাক্তার দেখান · `red` 🔴 জরুরি. Patients see 3 (review → green: 🟢 ঘরে যত্ন).
- **Red flags (stop, no medicine):** chest pain/pressure (+ sweating), breathing difficulty, face/lip swelling, bleeding / black stool (dengue warning), black stool or blood vomit, sudden severe headache / stiff neck, cough with blood, temp ≥104°F (≥103°F under 5), cannot drink, under-5 repeated vomiting. A "yes" on a `red` question stops further questions.
- **Doctor (yellow) triggers:** fever > 3 days; cough ≥ 14 days (TB test); other problem > 7 days; acidity > 14 days; fever + rash; dehydration; blood/mucus in stool; ≥ 8 stools/day; weight loss / night sweats; getting worse; fever under 1 year; under-5 with rash; chronic disease + temp ≥ 101.
- **Review triggers:** pregnant or unsure; chronic disease; age ≥ 65; age < 2 (weight-based dose); current medicines (interaction check).
- **Completeness** = answered / applicable questions × 100 with the list of missing items — **never an "AI confidence %"**, never a diagnosis.
- **OTC suggestion order:** need → generic → safety → stock (never "because in stock"); Rx-only items never suggested; allergy matches removed; child (< 12) gets syrup; patient mode returns none. Antibiotic / steroid / Rx-only blocked without a clinician route.
- **Specialty route, not "best doctor":** < 12 → Pediatrics; pregnant → Gynecology; else Medicine (also matches General Physician). Doctor order: preferred → connected → others; fixed published fees, no bidding.
- **Emergency never goes to the online marketplace.**
- Disclaimers per mode: patient "AI সহায়তা — এটা চিকিৎসা বা রোগ নির্ণয় নয়"; pharmacy "AI সহায়তা — সিদ্ধান্ত আপনার"; provider "পরামর্শ — প্রেসক্রিপশন নয়। দরকারে বড় ডাক্তার দেখান।"; doctor "Decision support — সিদ্ধান্ত ডাক্তারের".
- Red result summary text: "নিয়ম আগে চলেছে: … = জরুরি। কোনো ওষুধ নয়। AI ব্যবহার হয়নি।" — AI is not called on red.
- Rules version: the engine must run the **published** triage protocol version (Admin → AI → ট্রায়াজ প্রোটোকল) and store `protocol_version` on the assessment.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `care_assessments` | id, care_case_id, mode, patient_id, answers json, complaints json, urgency, reasons json, red json, review json, completeness_pct, missing json, specialty, otc_suggested json, summary, ai_used (bool), ai_provider, protocol_id, protocol_version, created_by, created_at | global (case-linked); immutable rows (one per run) |
| `triage_protocols` / `triage_protocol_versions` | see `admin/ai-management.md` | rules json, status |
| `safety_rules` (= `adm_redFlags`) | text, action, level, on | admin |
| `ai_calls` | id, tenant, feature (care_summary/rx_scan/business_chat), provider, tokens, cost, latency, ok | usage & cost |
| `ai_low_confidence` | tenant, kind, text, confidence, status | review queue |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| POST | `/api/v1/care/assess` | `{ mode, patient{age,sex,weight,allergies,chronic,pregnant}, complaints[], text, answers{} }` | `assess()` result: level, reasons, why, advice, danger, specialty, otc[], completeness, summary | pharmacy (`ai_care`), patient, doctor, provider |
| GET | `/api/v1/care/questions` | `complaints[], patient, answers` | next questions (`questionsFor`) | same |
| GET | `/api/v1/care/cases/{id}/copilot` | — | `copilot()` | doctor with case access |
| GET | `/api/v1/care/hospitals?near=` | — | nearest ER list | any |

## 7. Backend responsibilities (not visible on screen)
- `CareEngine` PHP port of `src/lib/careEngine.js` (pure functions, unit tests from seeded cases CC-10291…CC-10321).
- Rules first, AI second: only when not red, call the AI provider for `summary` with a prompt that forbids diagnosis/medicine; timeout 4 s → rules-only summary ("শুধু নিয়ম (AI পাওয়া যায়নি)").
- Never send patient name/phone to the AI provider; send age, sex, answers only.
- Log `ai_calls` (cost per tenant) and push mismatches (red rule vs AI wording) to `ai_low_confidence`.
- Add-on check `EnsureAddon:ai_care` for pharmacy mode.
- Events: `CareAssessed` → case timeline row "নিয়মে যাচাই — 🟠 ডাক্তার দেখান (…)".

## 8. Integrations with other modules
`cross/care-case.md`, `pharmacy/care-desk.md`, `pharmacy/pos.md` (entry + cart), patient AI assistant & doctors list (`patient/`), doctor copilot & provider flows (`doctor/`), `admin/ai-management.md` (safety rules, protocol versions, providers, usage, low-confidence review).

## 9. Edge cases
- Answers changed after result → re-run; keep both assessments.
- Old cases with only a level and free text → copilot keeps the case level until questions are answered.
- Pregnant unknown → review, OTC limited.
- Voice input fails → text field stays.

## 10. Open questions
- Admin `adm_redFlags` and protocol rules are not yet read by the engine in the prototype (rules are hard-coded in `triage()`); the real build must load the published version — data format for executable rules (JSON DSL) still to define.
- Medico-legal review of every Bangla wording before launch.
- Which AI provider is primary for Bangla summaries (admin shows Claude primary, OpenAI fallback).

## 11. Prototype reference
`src/lib/careEngine.js` (`MODES`, `LEVEL`, `PATIENT_LEVEL`, `STATUS`, `COMPLAINTS`, `QUESTIONS`, `questionsFor`, `completeness`, `prefillFromProfile`, `triage`, `WHY*`, `dangerSigns`, `adviceFor`, `suggestSpecialty`, `suggestOtc`, `aiSummaryOf`, `assess`, `copilot`, `providerAdvice`), CARE_BRIEF.md, CARE_BRIEF_2.md, `src/portals/pharmacy/CareDesk.jsx`, `src/portals/patient/AiAssistant.jsx`, `business.js` (`adm_redFlags`, `adm_triageProtocols`, `adm_aiProviders`, `adm_aiUsage`, `adm_lowConfidence`), tour `care`.
