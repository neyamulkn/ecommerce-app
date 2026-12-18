# কমিউনিটি মডারেশন ও হালচাল / Community moderation & Community Pulse
**Portal:** Admin · **Menu:** কমিউনিটি → মডারেশন (কাজের তালিকা) · কমিউনিটির হালচাল · **Routes:** `/admin/community` (tabs queue, rules, members, log), `/admin/community/pulse` · **Who:** Moderators, Super Admin; clinician for misinformation corrections · **Plan/add-on:** — · **MVP phase:** 3

## 1. What it does
Keeps the Health Community safe with **one simple queue and big buttons** for non-tech moderators: member reports, posts held by the AI/rule screen, fake-medicine reports and local health alerts waiting for approval. Each item gets one decision — ঠিক আছে (keep) / লুকান (hide) / সংশোধন যোগ (add correction note) / সতর্ক করুন (warn, strike) / নিষিদ্ধ (ban). A Rules card sets automation (auto-hide after N reports, new-member first posts need approval, blocked words, doctor claims need a verified badge). **Community Pulse** shows anonymous aggregates only ("শুধু মোট সংখ্যা, কারো নাম নয়").

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Tab কাজের তালিকা with filter chips সব / সদস্যের রিপোর্ট / AI আটকানো / নকল ওষুধ / সতর্কতা | one card per item: post text, why flagged, reporter, author trust/strikes | ঠিক আছে · লুকান · সংশোধন যোগ · সতর্ক করুন · নিষিদ্ধ |
| "সংশোধনী যোগ করুন" FormPopover | correction text shown under the post | save |
| "সদস্য নিষিদ্ধ করবেন?" confirmAsk | ban author key | ban (`cp_ban`) |
| Fake-med group | same medicine + batch grouped; "নিশ্চিত → এলাকার সতর্কতা পাঠান" / ভুল রিপোর্ট | `cp_reviewFakeGroup`, `com_fakeStatus` |
| Alerts | pending local health alerts (e.g. পল্লবীতে ডায়রিয়া) | approve / reject (`com_reviewAlert`) |
| Tab নিয়ম | "কতগুলো রিপোর্ট হলে নিজে থেকেই লুকাবে" (N), new-member approval + count, blocked words list (add/remove), "নিজেকে ডাক্তার বললে Verified ব্যাজ লাগবে" | `cp_setRules`, `cp_addBlockedWord`, `cp_removeBlockedWord` |
| Tab সদস্য / স্ট্রাইক | member, badge type, trust, strikes, warnings | clear strikes (`com_clearStrikes`), unban (`cp_unban`) |
| Tab সিদ্ধান্তের লগ | post, decision, reason, note, when | — |
| EmptyState "সব দেখা শেষ" | queue empty | — |
| Pulse `/admin/community/pulse` | trending conditions, area demand (searched-not-found, specialties asked), উত্তর পায়নি এমন প্রশ্ন, প্রথম উত্তর আসতে গড়ে, সক্রিয় সদস্য (৭ দিন), রিপোর্ট (৭ দিন) + consent note | read |

## 3. User flows
1. Post "১০০% গ্যারান্টি… অর্ডার করতে কল" → AI rule `spam` (hold) → status `pending` → queue → moderator লুকান + সতর্ক করুন → author strike +1 → log.
2. Member reports misinformation on "অ্যান্টিবায়োটিক কোর্স" → clinician adds correction "পুরো কোর্স শেষ করুন…" → post stays with correction.
3. Three reports of the same medicine + batch → pending alert auto-created → moderator verifies (DGDA SMS check) → "নিশ্চিত" → area alert approved → pharmacy name revealed only now (if confirmed) → reporters get contribution points ("reports that were correct").
4. Rules: set auto-hide = 3 → a post with 3 open reports hides itself until reviewed.

## 4. Business rules
- AI screen order: Spam → Medical claim (misinformation) → Drug advice (dose; not flagged for verified doctors) → Emergency (shows helplines, not held). `hold: true` rules make posts pending.
- Admin rules (`cp_rules`): `autoHide` N reports; `newMemberApproval` + `newMemberPosts` (3) — only truly new members (no accepted contributions) wait; `blockedWords` (medicine selling, "ক্যাশ অন ডেলিভারি", phone-number spam); `doctorClaimBadge`.
- Decisions on reports: open → kept | removed | warned | dismissed; strikes accumulate per author key; ban stored in `cp_bans` with reason.
- Fake-med: pharmacy name private until admin confirms; statuses checking → confirmed | wrong.
- Local alerts are moderator-approved before public.
- No open DMs; private messages only inside Care Circles.
- Pulse: aggregates only; areas never smaller than an area (no person-level); hide cells with < 5 contributors (k-anonymity proposal).

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `community_reports` (= `com_reports`) | id, post_id, reply_id, reason, reporter_key, auto, status, note, resolved_by, resolved_at | |
| `community_posts` | id, type, author_key, anon, status (live/pending/removed), flags json, correction, … | see community docs |
| `community_reputation` (= `com_rep`) | author_key, base_points, strikes, warnings json, suspended | |
| `community_bans` (= `cp_bans`) | author_key, reason, at, by, lifted_at | |
| `community_rules` (= `cp_rules`) | auto_hide, new_member_approval, new_member_posts, blocked_words json, doctor_claim_badge | single row |
| `community_alerts` (= `com_alerts`) | id, area, title, body, level, source, status, by_key, reviewed_by, fake_key | |
| `fake_med_reports` (= `cp_fakeMeds` / post.fake) | id, medicine_id, medicine_text, batch, area, pharmacy_name_private, problem, file_id, reporter_key, status, alert_id | |
| `moderation_decisions` | id, item_type, item_id, decision, reason, note, by, at | log |
| `community_pulse_daily` | date, area, metric, value | aggregates (job) |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/admin/community/queue?kind=` | — | items | moderator |
| POST | `/api/v1/admin/community/reports/{id}/decide` | `{ decision: kept\|removed\|warned\|dismissed, note }` | report | moderator (`com_moderate`) |
| POST | `/api/v1/admin/community/posts/{id}/correction` | `{ text }` | post | moderator/clinician |
| POST | `/api/v1/admin/community/members/{key}/ban` / DELETE | `{ reason }` | ban | moderator (`cp_ban`, `cp_unban`) |
| POST | `/api/v1/admin/community/members/{key}/clear-strikes` | — | rep | moderator (`com_clearStrikes`) |
| POST | `/api/v1/admin/community/alerts/{id}/review` | `{ status }` | alert | moderator (`com_reviewAlert`) |
| POST | `/api/v1/admin/community/fake-groups/{key}/review` | `{ status: confirmed\|wrong }` | group + alert | moderator (`cp_reviewFakeGroup`, `com_fakeStatus`) |
| GET/PUT | `/api/v1/admin/community/rules` | rules | rules | moderator (`cp_setRules`) |
| POST/DELETE | `/api/v1/admin/community/rules/blocked-words` | `{ word }` | list | moderator |
| GET | `/api/v1/admin/community/pulse` | `days=7` | aggregates | moderator/Super |

## 7. Backend responsibilities (not visible on screen)
- `CommunityScreenService` runs rule regexes + admin rules on every post/reply before save (synchronous, cheap); optional AI classifier async → may add flags.
- `AutoHideListener` on `CommunityReported` counts open reports → hide at N.
- `FakeMedClusterListener`: 3+ reports same medicine+batch → pending alert (idempotent by `fake_key`).
- `CommunityPulseJob` nightly + hourly light refresh into `community_pulse_daily`.
- Audit all decisions (moderation log is the audit).

## 8. Integrations with other modules
Community portal (posts, replies, alerts, safety centre, demand), patient/doctor/pharmacy identity keys, verification (doctor badge), Local Health Demand (pharmacy view links to purchase), notifications.

## 9. Edge cases
- Moderator decides an item already decided by another → 409 show current decision.
- Banned author tries to post → 403 with plain message.
- Anonymous post → moderators can still see who (author key) — never shown publicly.

## 10. Open questions
- Appeal process for bans/strikes.
- Who may add clinical corrections (any verified doctor vs staff clinician)?

## 11. Prototype reference
`src/portals/admin/CommunityModeration.jsx`, `src/portals/admin/CommunityPulse.jsx`, `src/mock/slices/community.js` (`RULES`, `adminRuleFlags`, `com_reports`, `com_rep`, `com_alerts`, `com_moderate`, `com_clearStrikes`, `com_reviewAlert`, `com_submitAlert`, `com_fakeStatus`), `src/mock/slices/communityPlus.js` (`cp_rules`, `cp_bans`, `cp_fakeMeds`, `cp_searches`, `cp_specialtyAsks`, `cp_pulse`, `ruleHits`, `cp_setRules`, `cp_addBlockedWord`, `cp_removeBlockedWord`, `cp_ban`, `cp_unban`, `cp_reviewFakeGroup`), GAPS_v3.md C2, GAPS_v4.md.
