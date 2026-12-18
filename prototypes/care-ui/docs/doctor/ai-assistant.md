# AI সহায়তা — Doctor copilot & provider mode
**Portal:** Doctor · **Menu:** AI সহায়তা (AI Clinical Assistant) + AI panels inside workspace and Rx builder · **Routes:** `/doctor/ai` · **Who:** physician, specialist (doctor mode — copilot); provider (provider mode — recommendation + route) · **Plan/add-on:** add-on `ai_clinical` ("Add-on" badge in menu); rules-only fallback is always free · **MVP phase:** 3

## 1. What it does
Decision support built on the **one shared care engine** (`careEngine`) that also runs at the pharmacy counter and in the patient app — same questions, same fixed red-flag rules, different permissions per `mode`. For doctors it is a **copilot**: it re-reads a Care Case that arrived from the patient app / counter / provider and shows what was asked, what is missing ("তথ্য কতটা পূর্ণ %"), which red flags fired and why it was routed; it checks a medicine list (allergy, duplicates, interactions, conditions, child dose) and offers voice-to-text drafting ("বলে লেখা"). For **rural providers** it gives plain advice lines (not an Rx), danger signs and a specialist route ("বড় ডাক্তার দেখান"). **AI never diagnoses, never prescribes, never finishes a sale**; the page subtitle says "শুধু সাহায্য — AI প্রেসক্রিপশন লেখে না".

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Patient bar | optional patient (allergies + chronic come along) | রোগী বাছুন / বদলান |
| Tab কেস বোঝা | "আসা কেস থেকে শুরু করুন (আগের উত্তরসহ)" Menu of cases that reached me; copilot card: level, reasons, red list, review list, missing items, asked Q&A, source ("রোগীর অ্যাপের AI চেক" / "পল্লী চিকিৎসক" / "ফার্মেসি কাউন্টার"), summary; free input (complaint, history, vitals) → missing questions, red flags, considerations, route, completeness | load case / analyse |
| Tab ওষুধ মিলিয়ে দেখা | medicine search + chips → safety list | check |
| Tab বলে লেখা | mic button (demo) → complaint/history/Rx draft for the doctor to review | dictate |
| AiPanel (embedded) | same analysis inside workspace "AI" tab and Rx builder (provider: compact panel) | — |

## 3. User flows
1. Patient Nasrin's AI check for Ayaan (🟠, diarrhoea 8–9×/day) booked Dr. Nusrat; Dr. Nusrat opens AI → picks CC-10321 → copilot re-runs the rules on saved answers → shows "দিনে ৮ বারের বেশি পাতলা পায়খানা", nothing missing (100%), source patient app.
2. Doctor types extra vitals (SpO₂ 92) → red flag "SpO₂ কম (92%)" → route "RED FLAG — Emergency referral বিবেচনা করুন".
3. Doctor checks Azithromycin + Ciprofloxacin → warn "QT prolongation ঝুঁকি".
4. Provider p1 in Rx builder → provider panel: why ("বড় ডাক্তার দেখানো দরকার — Assisted video / Case review বুক করুন"), advice lines, danger signs, route Pediatrics.
5. AI service down → banner "গাইডেড প্রশ্নে চালিয়ে যান" — rules still run (summary header "শুধু নিয়ম (AI পাওয়া যায়নি):").

## 4. Business rules
- **Order of evaluation:** questions → **fixed red-flag rules first** (chest pain ± sweating, breathing difficulty, face/lip swelling, bleeding/black stool, stiff neck/worst headache, blood in cough, temp ≥104°F or ≥103°F under 5, cannot drink, repeated vomiting under 5) → levels (🟢 নিজে যত্ন · 🟡 ফার্মাসিস্ট দেখবেন · 🟠 ডাক্তার দেখান · 🔴 জরুরি) → mode-specific next step. On red: **stop, no medicine, urgent path**; summary "নিয়ম আগে চলেছে: … = জরুরি। কোনো ওষুধ নয়। AI ব্যবহার হয়নি।"
- AI (LLM) is only allowed to write the plain-language summary from the structured answers; it must not add diagnoses, doses or medicine names in patient/provider modes. Doctor-mode "considerations" (e.g. "Viral fever", "Dengue — NS1/CBC বিবেচনা") are labelled as considerations for the clinician, never shown to patients.
- Never show "AI confidence %". Show only "তথ্য কতটা পূর্ণ %" + missing items.
- Doctor vitals red flags: temp ≥103, SpO₂ <94, pulse >120 (>140 child), BP ≥180/110, glucose >16.7 or <3.9, keywords (শ্বাসকষ্ট, বুকে ব্যথা, অজ্ঞান/খিঁচুনি, রক্ত). Route: ≥2 reds or chest/SpO₂/unconscious → emergency; any red or child → specialist/doctor review.
- Provider mode: recommendation (not Rx) + route; red → hospital referral, "অনলাইন marketplace নয়".
- AI picks a specialty route, never "best doctor".
- Case access = same as `CareCasePolicy` (cases assigned/booked to me, opened by me, or I am a request recipient).
- Add-on gate: copilot/voice need `ai_clinical`; without it the menu shows locked + upgrade; the rules-only engine (red flags, safety checks in Rx) is never paywalled.
- Patient data sent to an external AI vendor must be minimised (no name/phone; age, sex, answers only) and the patient's `ai_summary` consent respected.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `care_cases` | `answers json`, `complaints json`, `reasons json`, `completeness`, `missing json`, `ai_summary`, `ai_mode`, `ai_model`, `ai_off bool` | engine output stored on the case |
| `ai_runs` | `id`, `actor_type/id`, `mode enum(patient,pharmacy,provider,doctor)`, `care_case_id null`, `input_hash`, `rules_result json`, `llm_used bool`, `model`, `prompt_tokens`, `completion_tokens`, `latency_ms`, `error`, `at` | audit + cost; no raw PII in prompt log |
| `drug_interactions`, `drug_condition_warnings` | as rx-builder.md | |
| `addon_subscriptions` | `owner_type doctor`, `owner_id`, `addon_key ai_clinical`, `status` | cross/plans-addons-fees |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/doctor/ai/cases` | — | cases that reached me | doctor + add-on |
| GET | `/api/v1/doctor/ai/cases/{id}/copilot` | — | `CopilotResource { level, reasons, red, review, missing, pct, asked[], from, summary }` | `CareCasePolicy@view` + add-on |
| POST | `/api/v1/doctor/ai/analyse` | `{ patient_id?, complaint, history, vitals{} }` | `{ missing[], red_flags[], considerations[], route, completeness }` | doctor + add-on |
| POST | `/api/v1/doctor/ai/provider-advice` | `{ care_case_id }` | `{ why, route, advice[], danger[], level }` | provider |
| POST | `/api/v1/doctor/prescriptions/check` | see rx-builder.md | safety list | doctor/provider (free) |
| POST | `/api/v1/doctor/ai/dictate` | audio upload | `{ complaint, history, items_draft[] }` (draft only) | doctor + add-on |

## 7. Backend responsibilities (not visible on screen)
- `CareEngine` PHP port of `src/lib/careEngine.js` (QUESTIONS, triage, completeness, advice, danger signs, specialty, summary) — **deterministic**, unit-tested with the prototype's demo cases; the JS and PHP versions must give identical levels (golden tests).
- `AiSummaryService` (queue `ai`, timeout 8 s): calls LLM with structured answers only; on failure/timeout falls back to the deterministic summary and sets `ai_off=true`.
- Output guard: post-filter LLM text for medicine names/dose patterns in patient/provider modes; reject and fall back.
- Dictation: speech-to-text vendor (Bangla) → draft fields; never auto-issues.
- Rate limits per doctor; cost tracking in `ai_runs`.
- Audit: every copilot view of a case (who, case, at) and every AI call (`ai_runs`).

## 8. Integrations with other modules
- Pharmacy Care Desk (pharmacy mode), Patient AI care (patient mode), Rx builder (provider panel, safety checks), Consultations (AI tab), Care Case (inputs/outputs), Add-ons/billing.

## 9. Edge cases
- Older/provider cases with only a level and free text → copilot shows the case's stored level "কেসে লেখা স্তর: … — প্রশ্নের উত্তর এখনো নেই".
- Conflicting new answers (case was 🟠, now red) → red wins immediately.
- Doctor without add-on opens a case link → copilot hidden; the raw case answers are still visible.

## 10. Open questions
- LLM vendor and data residency (Bangla quality, cost per case).
- Who signs off the clinical rule set (version it: `rules_version` on each case).
- Should doctor-mode "considerations" be shown at all, given "never diagnose" (they are clinician-only differential hints)?

## 11. Prototype reference
`src/portals/doctor/AiAssistant.jsx`, `common.jsx` (`AiPanel`), `lib.js` (`aiAnalysis`, `safetyChecks`); `src/lib/careEngine.js` (`MODES`, `LEVEL`, `QUESTIONS`, `triage`, `copilot`, `providerAdvice`, `aiSummaryOf`, `assess`); demo cases CC-10291 (provider), CC-10294 (counter), CC-10321 (patient app); tour id `doc-copilot`.

- **২০২৬-১১-১৫: AI প্যানেলের "পরের পথ"-এ এখন বাটন আছে।**
  - "বড় ডাক্তারের মত নিন": `/doctor/specialists`, কেস সাথে যায়।
  - বিপদচিহ্ন থাকলে "হাসপাতালে রেফার করুন": `?tab=referral`।
  - **নতুন মেনু "শেখা ও ওষুধ তথ্য"** (`/doctor/learn`)।
