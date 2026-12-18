# প্রেসক্রিপশন / পরামর্শপত্র — Rx builder, templates, issue & send
**Portal:** Doctor · **Menu:** প্রেসক্রিপশন → নতুন প্রেসক্রিপশন · খসড়া · দেওয়া · টেমপ্লেট (provider: পরামর্শপত্র → নতুন পরামর্শপত্র · আমার পরামর্শপত্র); ওষুধ ও ফার্মেসি · **Routes:** `/doctor/rx/new?patient=&case=&draft=&appt=&assisted=`, `/doctor/rx`, `/doctor/rx/:id`, `/doctor/pharmacy?rx=` · **Who:** physician + specialist (issue Rx); provider (recommendation only); assistant none · **Plan/add-on:** Free; AI panels need `ai_clinical` add-on; paper-Rx scan needs AI add-on · **MVP phase:** 2 (templates/favourites/layout polish: 3)

## 1. What it does
A structured prescription writer. The doctor picks medicines from the Global Medicine Catalog (Shifa stock + catalog-only rows), sets dose × times/day × days, and the **quantity is calculated** (doctor may override). Safety checks run live: **allergy is a hard stop** (the medicine is not even added; safer same-category options are offered), duplicate generic/class, interactions, condition warnings and child-dose info. The doctor adds complaint, history, O/E, diagnosis, tests, advice, diet, a follow-up protocol and an optional referral, then "প্রেসক্রিপশন দিন" issues it: an Rx code + QR is created, the patient gets it in the app/SMS, a follow-up is scheduled, and — when a pharmacy booked the consult with the patient's consent — the pharmacy gets "Rx এসেছে". A **rural provider** uses the same screen but saves a **পরামর্শপত্র (Clinical Recommendation, not a prescription)** and can escalate with "বড় ডাক্তার দেখান".

### Made easy (2026-11-14) — from the "Prescription System Ideas" chat (template + quick select, chamber header, Rx → POS)
Top → bottom, only the everyday fields are open; the rest fold under **“আরও …”** (opens by itself when it already holds text):
1. **কোথায় দেখছেন** chips (only when the doctor has 2+ places): pre-picked = the booking's chamber → where the doctor sits today → first place. Saved as `rx.chamberId`.
2. **দ্রুত শুরু:** (a) **এক লাইনে লিখুন** — “জ্বর ৩ দিন, কাশি, BP 130/85, জ্বর 101, 72 kg” → complaint + BP/temp/pulse/SpO₂/weight/sugar boxes (`lib.js parseQuick`, plain rules, Bangla or English digits, only sane ranges, never overwrites a filled box, no disease guessing); (b) **আগের মতো (Rx code)** — this patient's last prescription's medicines/tests/advice (safety checks run again); (c) the doctor's **templates as chips** (template also fills the complaint).
3. **সমস্যা ও মাপ:** C/C (+★ favourites / recent), Dx, 6 vitals. Folded: HPI, P/H, D/H, F/H, O/E.
4. **℞ ওষুধ:** search, or **“প্রায়ই দেন”** chips (this doctor's most used medicines). A medicine this doctor gave before comes in **with the doctor's own last dose** (“আপনার আগের নিয়মে বসানো”). Each medicine = 3 tap rows: **কখন খাবেন** `১+০+০ · ০+০+১ · ১+০+১ · ১+১+১ · ০+১+০ · ১+১+১+১ · দরকারে` → **খাবারের আগে / পরে** → **কত দিন** `৩ ৫ ৭ ১০ ১৪ ৩০`; one line “১+০+১ · খাবারের পরে · ৫ দিন → মোট ১০ ট্যাবলেট”. Folded: একবারে কত, other timing, route, বিশেষ নির্দেশ, মোট নিজে দেব. “টেমপ্লেট রাখুন” saves the set.
5. Safety: one green line when clean; the full list only when there is something.
6. **টেস্ট ও উপদেশ** (chips). Folded: খাবারের নিয়ম, রেফার.
7. **আবার দেখাবেন:** day chips + one plain line “নিজে থেকে: AI খোঁজ নেবে · ১ দিন আগে মনে করানো · ওষুধ খাওয়ার রিমাইন্ডার”. Folded: method, questions, escalation, toggles.
- Dose pattern is stored as `item.pattern` ('1+0+1'); `perDay` is kept (count) so the quantity engine and older Rx work; reminder times come from the pattern (`scheduleFor`: সকাল ৮ · দুপুর ২ · রাত ১০).
- **Header per place:** the printed Rx shows that place's name · address · days/time · serial phone (online → “অনলাইন পরামর্শ”); the প্যাড setting “চেম্বার / সময়” is only the fallback.
- **Written in a pharmacy chamber → that shop gets it** in “Rx এসেছে” (`access` via `chamber`) for Add to POS; any other shop still needs the Rx code / patient's OK.
- **SMS for patients without the app** (2026-11-14): on issue, ONE SMS (`doctor.js rxSmsText`, `sales_smsLog` kind `rx`): “Dr. X-এর প্রেসক্রিপশন (কোড N39QS8): ১) Napa 500 — সকাল-দুপুর-রাত, খাবারের পরে, ৫ দিন। আবার দেখাবেন ৫ দিন পর। ওষুধ কিনতে যেকোনো ফার্মেসিতে কোডটা বলুন।” (max 4 medicines listed; no per-dose SMS — cost). App users keep the full dose reminders (Reminders page). On the follow-up day AutoRunner sends “কেমন আছেন? ১ = ভালো, ২ = আগের মতো, ৩ = খারাপ” (`doc_followupSms`, once; skipped when the doctor chose to call themself). Demo: FU-32 due today.
- Owner decision: no extra consent screens / access logs for prescriptions — Rx code/QR is enough (see known-issues #2/#3, parked).
- **🎤 মুখে বলুন** (mic beside the one-line box): browser speech-to-text in Bangla (`pharmacy/auto/voice.js useSpeech('bn-BD')`, now also returns `error`). Words appear in the box while speaking; on stop they are placed automatically. Blocked mic / no support / no internet → one plain line “মাইক্রোফোনের অনুমতি দিন… নয়তো লিখে দিন”. (The desktop app's built-in browser blocks the mic — test in Chrome.) Real build: same parser server-side + a better Bangla STT vendor.
- **Medicines in the same line** (`lib.js parseMedLines`): “নাপা ১+১+১ ৫ দিন খাবারের পরে, ফেক্সো রাতে ৭ দিন” → ℞ rows with that pattern/days/timing. A part is a medicine only if the name strongly matches a catalog medicine (Bangla or English name) AND has a dose hint (১+০+১ · দুই/তিন বেলা · সকালে/রাতে · দরকারে · N দিন/সপ্তাহ/মাস · খাবারের আগে/পরে/খালি পেটে) — so “জ্বর ৩ দিন” stays a complaint. Allergy hard stop + provider rule apply exactly as with search.
- **✨ AI খসড়া** (`lib.js aiRxDraft`, decision support only — every line is a tap): বিপদচিহ্ন + route · “জিজ্ঞেস করে নিন” (missing info) · **সম্ভাব্য রোগনির্ণয়** chips → Dx · **টেস্ট / উপদেশ / ফলো-আপ দিন** chips + “সব বসান” (by topic: জ্বর, কাশি, গ্যাস, পাতলা পায়খানা, অ্যালার্জি, প্রেশার, ডায়াবেটিস, ব্যথা; Widal if fever ≥৫ দিন, CXR if cough ≥১৪ দিন) · **ওষুধ — আপনার নিজের আগের মতো কেস থেকে**: only the doctor's own templates and past prescriptions for similar cases (“বসান”). **AI never invents a medicine or sets the diagnosis**; safety checks run again on issue. Real build: an LLM can replace the rules behind the same output shape (`POST /doctor/rx/ai-draft` → { missing, redFlags, route, dx[], tests[], advice[], followUpDays, similar[] }), with the same no-medicine rule.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Builder page (`/rx/new`) | patient card, complaint/HPI/history/O-E (with ★ favourites quick-picks), vitals, diagnosis (provider: "মূল্যায়ন (আনুমানিক)"), medicine search, item rows, tests, advice, diet, follow-up block, referral toggle | StickyBar: খসড়া সেভ · প্রেসক্রিপশন দিন (red "অ্যালার্জি — বন্ধ" when blocked) · বিশেষজ্ঞকে জিজ্ঞেস করুন (physician) |
| Allergy hard-stop banner | lists critical hits; alternatives in same category | replace / remove |
| Safety card | critical (red) / warn (amber) / info (blue) list | — |
| Templates (Popover/Drawer) | "টেমপ্লেট" pick (Viral fever, Dyspepsia…), "টেমপ্লেট হিসেবে সেভ", delete (confirm) | apply |
| Patient history Drawer | "রোগীর ইতিহাস" beside the writer (UI_PATTERNS) | add current meds |
| Issue ConfirmDialog | "প্রেসক্রিপশন দেবেন? … Rx কোড ও QR তৈরি হবে" | হ্যাঁ, দিন |
| Rx list (`/rx`) | tabs দেওয়া হয়েছে · খসড়া · টেমপ্লেট (provider: আমার পরামর্শপত্র · টেমপ্লেট); Layout template card (A5/A4, header, footer, accent, QR, logo) | edit draft / delete draft |
| Rx view (`/rx/:id`) | printable Rx with QR, "Prescribed by Dr X (BMDC) · Assisted by <provider>" | ⋯ PDF · ছবি হিসেবে শেয়ার · কোন ফার্মেসিতে ওষুধ আছে; FormPopover "রোগীকে পাঠান" (SMS/WhatsApp/অ্যাপ); FormPopover "ফার্মেসিতে পাঠান" |
| ওষুধ ও ফার্মেসি (`/doctor/pharmacy`) | tabs ওষুধ খুঁজুন · কোথায় সব ওষুধ আছে · ফার্মেসি ও বাকি | "রোগীর জন্য অর্ডার" Modal |
| Provider AI panel | same care engine as the Care Desk (provider mode) | see ai-assistant.md |

## 3. User flows
**A. Doctor writes and issues an Rx**
1. Open from queue/workspace (patient, appt, case prefilled) or "নতুন প্রেসক্রিপশন" → pick patient.
2. Optionally apply a template → items/tests/advice/diet/follow-up days filled; toast "… বসানো হয়েছে — রোগী অনুযায়ী মিলিয়ে নিন".
3. Add medicine: server-side safety check first; if allergy hit → item rejected, banner + alternatives (`ShieldAlert`).
4. Set dose qty, times/day (১/২/৩/৪/SOS), timing (খাবারের পরে…), days, route → qty auto (`calcQty`); override toggles `qty_override`.
5. Follow-up block: days, method (অ্যাপে / SMS / AI খোঁজ / নিজে), ask list, escalate list, dose reminders on.
6. Optional referral toggle (hospital/emergency; emergency shows "রোগীকে এখনই হাসপাতালে পাঠান").
7. "প্রেসক্রিপশন দিন" → ConfirmDialog → `POST /prescriptions/{id}/issue`. Server: validate, final safety check, assign code, status `issued`, schedule follow-up, link visit/case, auto-grant consented pharmacy, notify patient, create referral if set → redirect to Rx view.
**B. Send**
8. "রোগীকে পাঠান" → channel SMS/WhatsApp/App → Rx code + link to the patient's phone.
9. "ফার্মেসিতে পাঠান" → pick a pharmacy → access grant (one-time) — **only with patient consent** (§4).
10. "কোন ফার্মেসিতে ওষুধ আছে" → ranking; "রোগীর জন্য অর্ডার" → delivery/pickup, who pays (রোগী হাতে / রোগী অনলাইন / আমার বাকিতে) → order to pharmacy (see partners-credit.md for doctor credit).
**C. Rural provider recommendation**
11. Provider opens "নতুন পরামর্শপত্র" (subtitle "আপনি প্রেসক্রিপশন দিতে পারেন না — পরামর্শ লিখে বড় ডাক্তারের কাছে পাঠান").
12. AI panel (provider mode) shows questions, red flags, route. Red → hospital referral, no recommendation.
13. Save → `kind=recommendation`; printed footer "এটি প্রেসক্রিপশন নয় — Clinical Recommendation".
14. "বড় ডাক্তার দেখান" → creates/updates Care Case → specialist booking (assisted video, patient sits with provider). The specialist's Rx later prints "Prescribed by Dr X (BMDC) · Assisted by Md. Abdur Rahim" and its follow-up returns to the provider.
**D. Templates & favourites**
15. Save current Rx as template (name, diagnosis, items, tests, advice, diet, follow-up days). Favourites: ★ on any complaint/O-E/advice/diet/test line (max 12 per kind).

## 4. Business rules
- **Only `physician`/`specialist` with verified BMDC can issue.** `PrescriptionPolicy@issue` denies providers and unverified doctors; the endpoint must refuse even if the UI is bypassed.
- **Allergy = hard stop** on the server: issuing with any critical safety hit returns 422 ("অ্যালার্জির ওষুধ আছে — ওষুধটি সরান বা বদলান"). Allergy match = patient allergy equals medicine `drug_class` or any generic part (combination generics split on "+").
- Warnings (duplicate generic, duplicate class except analgesic, interaction table, condition table e.g. Bisoprolol+Asthma, Metformin+CKD) and info (child < 12 on tablet/capsule → weight-based/syrup) do not block but are stored on the Rx (`safety_snapshot`) with the doctor's acknowledgement.
- **Quantity engine:** tablet/capsule `ceil(dose × per_day × days)` in base unit; liquid `ceil(dose_ml × per_day × days ÷ bottle_ml)` bottles (bottle ml parsed from form, default 100); SOS → doctor sets qty (default 6). Override keeps `calculated_qty` for audit.
- Schedule times default from per_day/timing (1 → 08:00 or 22:00 if "রাত", 2 → 08/20, 3 → 08/14/22, 4 → 06/12/18/22); the patient may change reminder time later without changing the clinical instruction.
- Issued Rx is **immutable**; corrections = new Rx that `supersedes_id` the old one. Only drafts can be deleted (confirm).
- Rx code: 6 chars from an unambiguous alphabet, unique; QR encodes a verify URL, not the content.
- Recommendation (provider) is never sent to a pharmacy as an Rx and cannot be "loaded to POS" for Rx-only medicines.
- **Sending to a pharmacy requires patient consent**: either case consent `rx_share` captured at booking, the patient's order (sending with an order = consent), patient approval of an access request, or `pharmacy_by_code` consent when the pharmacy enters the code. A doctor tap alone is not consent (prototype shortcut — see Open questions).
- Doctors never earn on medicine sales; pharmacy ranking order = has all items → open → delivery → distance (never "paid placement").
- Referral emergency → also fires the emergency path (no waiting for Rx).

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `prescriptions` | `id ulid`, `code char(6) unique`, `patient_id`, `doctor_id`, `kind enum(prescription,recommendation)`, `status enum(draft,issued,cancelled)`, `complaint`, `hpi`, `history json`, `oe json`, `diagnosis`, `vitals json`, `tests json`, `advice text`, `diet json`, `referral json null`, `follow_up_days`, `follow_up json {method, ask[], escalate[], reminder}`, `reminders json`, `care_case_id`, `appointment_id`, `assisted_by_doctor_id`, `issued_at`, `supersedes_id`, `refill_allowed bool`, `source enum(digital,scanned)`, `safety_snapshot json`, `layout_snapshot json` | index `(patient_id, issued_at)`, `(doctor_id, status)`; soft delete drafts only |
| `prescription_items` | `prescription_id`, `line_no`, `medicine_id`, `name_snapshot`, `generic_snapshot`, `strength`, `form`, `dose_text`, `dose_qty decimal`, `per_day tinyint null`, `is_sos bool`, `timing`, `days null`, `route`, `instruction`, `qty`, `calculated_qty`, `unit`, `qty_override bool`, `schedule json` | |
| `prescription_access_grants` | `prescription_id`, `pharmacy_id`, `via enum(case,order,code,request,patient_share)`, `ref`, `once bool`, `expires_at`, `granted_by_type/id`, `consent_ref`, `used_at`, `revoked_at` | |
| `rx_templates` / `rx_template_items` | `doctor_id`, `name`, `diagnosis`, `tests json`, `advice`, `diet json`, `follow_up_days`; items like prescription_items without snapshots | per doctor |
| `rx_layouts` | `doctor_id unique`, `paper enum(A5,A4)`, `header`, `sub`, `chamber_line`, `footer`, `accent`, `show_qr`, `show_logo` | snapshot onto Rx at issue |
| `doctor_favourites` | `doctor_id`, `kind enum(complaint,oe,advice,diet,tests)`, `text`, `sort` | max 12 per kind |
| `medicines` (+ catalog) | `rx_required bool`, `drug_class`, `generic`, `pack json` | owned by pharmacy/catalog |
| `drug_interactions`, `drug_condition_warnings` | `generic_a`, `generic_b`, `text`; `generic`, `condition`, `text` | admin-maintained knowledge base |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/doctor/prescriptions?status=&kind=` | — | `PrescriptionListResource[]` | doctor (own) |
| POST | `/api/v1/doctor/prescriptions` | `SavePrescriptionRequest` (all builder fields, items[]) | `PrescriptionResource` (draft or recommendation) | doctor/provider |
| PUT | `/api/v1/doctor/prescriptions/{id}` | same | `PrescriptionResource` | owner, draft only |
| DELETE | `/api/v1/doctor/prescriptions/{id}` | — | 204 | owner, draft only |
| POST | `/api/v1/doctor/prescriptions/check` | `{ patient_id, items[] }` | `{ checks[{level,text,medicine_id}], alternatives{medicine_id:[...]} , quantities[] }` | doctor/provider |
| POST | `/api/v1/doctor/prescriptions/{id}/issue` | `{ acknowledged_warnings: [] }` | `PrescriptionResource` (code, qr_url) | `PrescriptionPolicy@issue` |
| POST | `/api/v1/doctor/prescriptions/{id}/send-to-patient` | `{ channel: sms\|whatsapp\|app }` | `{ queued: true }` | owner |
| POST | `/api/v1/doctor/prescriptions/{id}/share-to-pharmacy` | `{ pharmacy_id }` | `AccessGrantResource` or `202 consent_requested` | owner + consent rule |
| GET | `/api/v1/doctor/prescriptions/{id}/pharmacy-match` | — | ranked `[{pharmacy, ok_count, total, lines[], price}]` | owner |
| POST | `/api/v1/doctor/prescriptions/{id}/orders` | `DoctorOrderRequest { pharmacy_id, lines[], delivery, responsibility: patient_cod\|patient_online\|doctor_credit, note }` | `OrderResource` | owner (+ connection for credit) |
| GET | `/api/v1/doctor/prescriptions/{id}/pdf` | — | PDF stream | owner, patient, granted pharmacy |
| GET/POST/DELETE | `/api/v1/doctor/rx-templates[/{id}]` | `TemplateRequest` | `TemplateResource` | owner |
| PUT | `/api/v1/doctor/rx-layout` | `LayoutRequest` | `LayoutResource` | self |
| POST | `/api/v1/doctor/favourites/toggle` | `{ kind, text }` | `{ list[] }` | self |
| GET | `/api/v1/doctor/catalog/search?q=` | — | medicines (brand, Bangla name, generic, strength, form, rx flag) | doctor |

## 7. Backend responsibilities (not visible on screen)
- `RxSafetyService` (allergy, duplicates, interactions, conditions, child) — the **same** service runs on add (check endpoint) and on issue (authoritative). Never trust client checks.
- `RxQuantityService` — calculation identical to the prototype; store both values.
- `PrescriptionIssueService::issue` in a **transaction**: lock the draft row, re-run safety (422 on critical), set code/issued_at/status, snapshot layout + names, create `followups` row (method/ask/escalate; if `assisted_by` is a provider the follow-up's `doctor_id` = provider and `prescribed_by_id` = issuing doctor), link `consultation_visits.prescription_id`, update care case (`status=rx_ready` when a consenting pharmacy booked; timeline "Rx ইস্যু — Dr X · Rx CODE · রোগীর সম্মতিতে <pharmacy>-এ পাঠানো হয়েছে"), create access grant `via=case`, create referral when set.
- Events: `PrescriptionIssued` → listeners: `SendRxToPatient` (push + SMS "আপনার প্রেসক্রিপশন: Rx CODE"), `NotifyPharmacyRxArrived` ("Rx এসেছে — <patient>"), `ScheduleDoseReminders` (patient app), `ScheduleFollowup`. Queue `notifications`.
- PDF/image render job (queue `default`), cached by `(rx_id, layout_hash)`.
- Audit: issue (doctor, BMDC, IP, device), warnings acknowledged, qty overrides, share-to-pharmacy, PDF downloads by non-owners.
- Caching: catalog search (Meilisearch/Scout or MySQL fulltext with Bangla + phonetic key like `lib/search.js`).

## 8. Integrations with other modules
- Consultations workspace embeds the builder (`embedded` mode); Care Case (case id, assisted provider); Follow-ups (created at issue); Specialist network ("বিশেষজ্ঞকে জিজ্ঞেস করুন" creates a case and opens `/doctor/specialists?case=`); Patient app Prescriptions/Reminders; Pharmacy Care Desk "Rx লোড করুন POS-এ" (`rxToPos`) and POS sale closes the case (`dispensed` → `closed`); Orders module (pharmacy) for doctor-placed orders.

## 9. Edge cases
- Allergy added while a draft is open → re-check on issue blocks it.
- Medicine discontinued in catalog after template saved → template item flagged, not silently dropped.
- Liquid with unknown bottle size → 100 ml default; doctor override.
- SOS items have no days → excluded from refill/adherence days math.
- Issue twice (double tap) → idempotent by draft lock; second call returns the issued Rx.
- Provider tries `issue` via API → 403.
- Pharmacy booked consult but patient did not consent → no auto-grant; pharmacy sees "Rx রোগীর অনুমতির অপেক্ষায়".

## 10. Open questions
- Prototype "ফার্মেসিতে পাঠান" grants access on the doctor's tap labelled "রোগীর সম্মতিতে" without capturing consent — confirm the consent capture UX (OTP to patient? in-app approval?).
- Recommendation lifecycle: prototype stores `status='recommendation'` (mixes kind and status) and never "issues" it, so no follow-up is created for provider recommendations — should saving a recommendation schedule a follow-up?
- Time limit for "Allow once" grants (24 h? until dispensed?).
- Who maintains the interaction / condition knowledge base (admin, licensed source)?
- Doctor-placed order (`doc_orderForPatient`) does not create an Rx access grant for the pharmacy, unlike patient orders — should it?

## 11. Prototype reference
`src/portals/doctor/RxBuilder.jsx` (`RxBuilder`, `finalize`, `askSpecialist`, allergy hard stop), `Prescriptions.jsx` (`Prescriptions`, `RxView`, layout card), `Pharmacy.jsx` (match + order modal), `lib.js` (`calcQty`, `toRxItem`, `fromRxItem`, `safetyChecks`, `scheduleFor`, `PER_DAY`, `TIMINGS`, `FU_METHODS`); shared actions `saveRx`, `issueRx`, `grantRxAccess`; doctor actions `doc_afterIssue`, `doc_saveTemplate`, `doc_deleteTemplate`, `doc_saveLayout`, `doc_deleteRx`, `doc_toggleFav`, `doc_orderForPatient`, `doc_addReferral`; seeds `doc_templates` TP-1…3, `doc_layouts` d1/d2/p1, `doc_favs`, prescriptions RX-26-8K4P72, RX-26-5TR4K9 (case round-trip), RX-26-7HM2C8 (draft, assistedBy p1); tours `prov-new`.
