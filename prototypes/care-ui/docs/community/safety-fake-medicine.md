# নিরাপত্তা — Safety centre: fake / substandard medicine reports, DGDA check, emergency numbers
**Portal:** Community (+ Admin fake-med queue) · **Menu:** side link "নিরাপত্তা"; composer type "নকল ওষুধ রিপোর্ট" · **Routes:** `/community/safety`; admin `/admin/community` (fake-med tab) · **Who:** any member reports; moderators verify; pharmacies see confirmed alerts for their stock · **Plan/add-on:** Free · **MVP phase:** 3

## 1. What it does
One place for medicine safety. Members report a suspected **নকল/ভেজাল** medicine: medicine (from catalogue or "তালিকায় নেই"), **batch number**, area where bought, pharmacy name (**optional and private — only moderators see it until confirmed**), problem chips (রং বা আকার আলাদা, প্যাকেটের লেখা ঝাপসা/ভুল বানান, মেয়াদের তারিখ ঘষা, MRP স্টিকার বদলানো, খেয়ে কোনো কাজ হয়নি, সিল খোলা ছিল) and a photo of the pack. Reports of the **same medicine + batch are grouped**; **3+ reports auto-create a pending area alert** for moderators (never auto-published). The list shows status **যাচাই হচ্ছে / নিশ্চিত — নকল/ভেজাল / ভুল রিপোর্ট**. A "আসল ওষুধ কীভাবে চিনবেন" checklist and a **DGDA verify-by-SMS demo** (code → "আসল" / "মেলেনি") help people check, plus emergency numbers 999, 16263 and a (demo-labelled) mental health helpline.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Emergency strip | 999 · 16263 · 09612-119911 (demo) | call |
| Report FormDrawer "নকল/ভেজাল ওষুধ রিপোর্ট" | medicine, batch (≥3 chars, uppercased), area, pharmacy name (private hint "শুধু মডারেটর দেখবেন। যাচাইয়ের আগে কেউ জানবে না।"), problems, photo | "যাচাইয়ের জন্য পাঠান" |
| Report groups list | medicine + batch, number of reports, areas, status chip, latest time; pharmacy name shown **only** when confirmed | filter chips (সব / যাচাই হচ্ছে / নিশ্চিত / ভুল) |
| How to check (CHECK_STEPS) | 5 plain steps | — |
| DGDA SMS check (`DgdaCheck`) | type the pack code → demo SMS reply | পাঠান |
| Admin fake-med queue | groups with all reports, private pharmacy names, photos | নিশ্চিত → এলাকার সতর্কতা পাঠান · ভুল রিপোর্ট · আবার যাচাই |

## 3. User flows
1. Member buys "Napa Extra" batch NX-7712 in Mirpur 11 — colour different → reports (pharmacy name private) → toast "রিপোর্ট জমা হয়েছে — যাচাই না হওয়া পর্যন্ত দোকানের নাম গোপন থাকবে".
2. Two more members report the same medicine+batch → group size 3 → system creates a **pending** alert "Napa Extra (Batch NX-7712) — নকল/ভেজাল সন্দেহ" for the area, source "কমিউনিটি রিপোর্ট (৩টি) — স্বয়ংক্রিয়" → moderator queue badge.
3. Moderator verifies (calls company/DGDA, checks photos) → **নিশ্চিত** → all reports in the group become confirmed, pharmacy name becomes visible on the report, area alert approved ("এই ব্যাচ কিনবেন না। কেনা থাকলে ব্যবহার বন্ধ করে ফার্মেসিতে ফেরত দিন।") → members of the area notified; pharmacies holding that batch get a stock warning.
4. Or **ভুল রিপোর্ট** → group closed; reporters notified kindly; no strike unless malicious.
5. Reporter's contribution "সঠিক রিপোর্ট" count increases on confirmation.

## 4. Business rules
- **Pharmacy is never named publicly until a moderator confirms.** Before that only moderators/admin see `ph_name`; the public sees area only.
- Group key = normalised medicine name + normalised batch (case/space-insensitive).
- **Threshold:** ≥ 3 non-removed reports of the same key and no existing alert for that key → auto pending alert (`by=system`, `fake_key`). Alerts are never auto-approved.
- Verdict applies to **every report** in the group; status precedence for display: any confirmed → confirmed; all wrong → wrong; else checking.
- Confirmed → optional area alert + notify pharmacies that stock that medicine/batch (stock module can quarantine: "বিক্রি বন্ধ রাখুন").
- Malicious/false reports targeting a competitor pharmacy → moderator may warn/strike (ordinary moderation).
- Photos are stored privately; shown to moderators; public sees a blurred thumbnail or none.
- The safety centre gives general guidance only; it never says a specific product is safe.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `fake_medicine_reports` | `id`, `post_id null` (composer path), `reporter_actor_type/id`, `medicine_id null`, `medicine_name`, `batch_no`, `group_key`, `area`, `area_group`, `pharmacy_name_private`, `pharmacy_id null` (resolved by moderator), `problems json`, `photo_file_id`, `status enum(checking,confirmed,wrong)`, `reviewed_by`, `reviewed_at`, `alert_id null` | index `(group_key, status)`; **one table** for both entry paths |
| `health_alerts` | `fake_key`, `post_ids json`, `source` | alerts-events-articles.md |
| `dgda_verify_logs` | `code`, `result`, `at` (no user id) | demo of SMS check |
| `batches` (pharmacy) | `batch_no`, `medicine_id` | used to warn holding pharmacies |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/community/safety/reports?status=` | — | groups (public view, no private names unless confirmed) | member |
| POST | `/api/v1/community/safety/reports` | `FakeReportRequest { medicine_id?, medicine_name?, batch_no, area, pharmacy_name?, problems[], photo? }` | report + `{ group_size, alert_created }` | member (rate-limited) |
| POST | `/api/v1/community/safety/dgda-check` | `{ code }` | `{ result }` | member |
| GET | `/api/v1/admin/community/fake-groups` | — | groups with private details | moderator |
| POST | `/api/v1/admin/community/fake-groups/{groupKey}/verdict` | `{ status: confirmed\|wrong\|checking, send_alert: bool, pharmacy_id? }` | group + alert | moderator |

## 7. Backend responsibilities (not visible on screen)
- `FakeMedicineService::report` transaction: insert report (normalise key), count group, create pending alert at threshold (idempotent by `fake_key`), event `FakeMedicineThresholdReached` → moderator push.
- `FakeMedicineService::verdict` transaction: update all reports in group, set `reviewed_*`, approve/create alert if confirmed, event `FakeMedicineConfirmed` → listeners: area member notifications, `WarnPharmaciesHoldingBatch` (match `batches.batch_no`), DGDA report export (CSV/email to regulator — open question).
- DGDA SMS integration (real API or SMS gateway short code) — prototype uses a demo genuine list.
- Audit: who viewed private pharmacy names, verdicts, alert sends.

## 8. Integrations with other modules
- Feed composer (fake_med post type writes the same table), Alerts, Pharmacy stock/batches (quarantine "বিক্রি বন্ধ"), Admin moderation, Reputation (correct reports).

## 9. Edge cases
- Same batch reported with typos ("NX 7712" vs "nx-7712") → normalisation strips spaces/dashes and case.
- Report for a medicine not in catalogue → grouped by name.
- Confirmed then overturned (company proves genuine) → status back to checking/wrong; alert retracted with correction notice.

## 10. Open questions
- Prototype keeps two report stores — composer posts (`com_posts` type `fake_med`) and the Safety page's `cp_fakeMeds` — and the 3+ auto-alert counts only the composer posts. The real build must use one table for both entry points.
- Two different problem lists exist (composer `FAKE_PROBLEMS` vs Safety `PROBLEMS`) — pick one.
- Do we forward confirmed cases to DGDA automatically?
- Real mental-health helpline number (currently labelled demo).

## 11. Prototype reference
`src/portals/community/Safety.jsx` (`ReportSheet`, `DgdaCheck`, `EMERGENCY`, `PROBLEMS`, `CHECK_STEPS`), `lib.js` (`FAKE_PROBLEMS`, `FAKE_STATUS`, `HELPLINES`); `src/mock/slices/communityPlus.js` (`fakeReports`, `fakeGroups`, `cp_reportFake`, `cp_reviewFakeGroup`, `cp_dgdaGenuine`); `src/mock/slices/community.js` (`com_post` fake_med threshold, `com_fakeStatus`, `fakeKey`); admin `src/portals/admin/CommunityModeration.jsx` (fake-med tab).
