# AI ব্যবস্থাপনা / AI management
**Portal:** Admin · **Menu:** AI → নিরাপত্তা নিয়ম · ট্রায়াজ প্রোটোকল · প্রোভাইডার · প্রম্পট · ব্যবহার ও খরচ (+ সন্দেহজনক ফল যাচাই) · **Routes:** `/admin/ai?tab=safety|protocols|providers|prompts|usage|review` · **Who:** Super Admin, Medicine Curator / Clinical team (rules, protocols), clinician reviewer (approve), Finance (usage) · **Plan/add-on:** menu tagged "Add-on" (feeds `ai_scan`, `ai_care`, `ai_business`) · **MVP phase:** 3 (Rx scan usage: 2)

## 1. What it does
Controls everything AI does on the platform: the fixed **safety rules** (red flags that stop the flow), versioned **triage protocols** that go Draft → Clinical review → Published (old version retired; rollback possible), AI **providers** (Claude for care intake & summaries, OpenAI fallback, Google Vision for Rx scan OCR), **prompt** versions, **usage & cost per tenant**, and a review queue of **low-confidence / mismatched** results (e.g. "Tofen 1mg" read as "Tofen 7mg", red-flag rule and AI answer disagreed).

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Tab নিরাপত্তা নিয়ম | rows: লক্ষণ / শর্ত, কী করতে বলবে, মাত্রা (লাল — জরুরি / হলুদ — আজই ডাক্তার), on | add / edit / remove / toggle (`bizAdd/Update/Remove adm_redFlags`) |
| Tab ট্রায়াজ প্রোটোকল | protocols (Fever adult, Child fever & vomiting, Chest pain) with versions, status badges, rules, note, author, reviewer | "নতুন Draft" (`adm_protoDraft`), edit rules (`adm_protoEdit`), submit / approve / reject with "ফেরত পাঠানোর কারণ" (`adm_protoStep`), rollback (`adm_protoRollback`) |
| Tab প্রোভাইডার | name, use, model tier, on, primary | toggle / set primary |
| Tab প্রম্পট | Prompt, Version, আপডেট, Owner | new version |
| Tab ব্যবহার ও খরচ | টেন্যান্ট, scans, chats, cost | — |
| Tab সন্দেহজনক ফল যাচাই | টেন্যান্ট, ধরন, কী হয়েছে, Confidence | resolve (`bizUpdate adm_lowConfidence`) |

## 3. User flows
1. **New protocol version:** curator → "নতুন Draft" (copies latest rules, e.g. v4 from v3; blocked if a draft/review exists) → edits rule "জ্বর ৫ দিনের বেশি → ডাক্তার + Widal/Blood culture বিবেচনা" → submit → status `review` → clinician (not the author) approves → `published`, old published → `retired` → care engine uses v4 from the next assessment ("Published — নতুন AI triage এই version ব্যবহার করবে"). Reject → back to draft with a comment.
2. **Rollback:** problem found → pick retired v3 → rollback → v3 published immediately, v4 retired.
3. **Provider outage:** primary Claude down → toggle off → fallback used; if all off → pharmacy/patient flows run rules-only ("গাইডেড প্রশ্নে চালিয়ে যান").
4. **Low-confidence review:** Rx scan line 58% → reviewer checks the image → corrects mapping → feedback stored for prompt/OCR tuning.

## 4. Business rules
- Red flags always run before AI and override AI; a red rule can never be disabled for children/chest pain without Super Admin + clinician (two-person rule proposal).
- Protocol statuses: draft → review → published → retired; only one draft/review at a time per protocol; only one published.
- Approver ≠ author; approval records reviewer name and time.
- Every assessment stores the protocol version used (traceability).
- Providers: data sent = no names/phones; Bangla prompts; per-feature primary + fallback.
- Usage cost per tenant drives add-on pricing and fair-use limits (open).
- "AI confidence %" is never shown to pharmacists/patients for care outcomes (completeness only); OCR confidence is shown in Rx scan review (≥95 green, 75–94 amber, <75 red manual).

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `safety_rules` (= `adm_redFlags`) | id, text, action, level (red/yellow), on, updated_by | |
| `triage_protocols` | id (TP-FEV…), name, area, owner | |
| `triage_protocol_versions` | protocol_id, v, status, rules json [{text, action, level, condition_dsl}], note, author_id, reviewer_id, review_comment, submitted_at, published_at, retired_at | immutable after publish |
| `ai_providers` | id, name, use, model, on, primary, credentials (encrypted) | |
| `ai_prompts` / `ai_prompt_versions` | name, version, body, owner, updated_at | |
| `ai_calls` | tenant_type/id, feature, provider, model, tokens_in/out, cost, latency_ms, ok, created_at | partition monthly |
| `ai_low_confidence` | id, tenant, kind (Rx Scan/Care intake), text, confidence, file_id, status, resolved_by, correction json | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| CRUD | `/api/v1/admin/ai/safety-rules` | text, action, level, on | rule | curator/Super |
| GET | `/api/v1/admin/ai/protocols` | — | protocols + versions | curator |
| POST | `/api/v1/admin/ai/protocols/{id}/draft` | — | new version | curator (`adm_protoDraft`) |
| PATCH | `/api/v1/admin/ai/protocols/{id}/versions/{v}` | rules, note | version | author (`adm_protoEdit`) |
| POST | `/api/v1/admin/ai/protocols/{id}/versions/{v}/{step}` | step submit/approve/reject, comment | version | author (submit) / clinician (approve/reject) (`adm_protoStep`) |
| POST | `/api/v1/admin/ai/protocols/{id}/versions/{v}/rollback` | — | version | Super/clinician (`adm_protoRollback`) |
| GET/PATCH | `/api/v1/admin/ai/providers/{id}` | on, primary | provider | Super |
| GET/POST | `/api/v1/admin/ai/prompts/{id}/versions` | body | version | curator |
| GET | `/api/v1/admin/ai/usage?month=` | — | per tenant | Finance/Super |
| GET/PATCH | `/api/v1/admin/ai/low-confidence/{id}` | `{ status, correction }` | row | curator |

## 7. Backend responsibilities (not visible on screen)
- `TriageProtocolService::published(protocolId)` cached; `ProtocolPublished` busts cache; care engine reads it.
- `AiGateway` service: provider selection (primary → fallback → none), timeouts, redaction, cost logging to `ai_calls`, circuit breaker.
- `AiUsageRollupJob` nightly → per-tenant monthly totals for billing/fair use.
- Mismatch detector: if red rule hit but AI summary lacks emergency wording (or vice versa) → `ai_low_confidence` row.
- Audit: every rule/protocol/provider/prompt change.

## 8. Integrations with other modules
`cross/ai-care-engine.md` (Care Desk, patient AI, provider, doctor copilot), pharmacy Rx scan (OCR), AI business assistant, community AI screening, Dashboard/Reports (AI cost), Billing (add-on pricing).

## 9. Edge cases
- Clinician unavailable → drafts wait; published version continues.
- Rule text changed after an assessment → old assessments keep their version reference.

## 10. Open questions
- Executable rule format (the prototype rules are text; the engine's `triage()` rules are code) — need a JSON condition DSL so admin edits actually change behaviour.
- Fair-use caps per add-on (scans/month).

## 11. Prototype reference
`src/portals/admin/AiManagement.jsx`, `business.js` (`adm_redFlags`, `adm_triageProtocols`, `adm_aiProviders`, `adm_prompts`, `adm_aiUsage`, `adm_lowConfidence`, `adm_protoDraft`, `adm_protoEdit`, `adm_protoStep`, `adm_protoRollback`), `src/lib/careEngine.js`.
