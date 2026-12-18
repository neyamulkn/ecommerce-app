# মডারেশন — Moderation queue, admin rules, auto-hide, strikes, bans, new-member approval
**Portal:** Admin (community moderation) + Community (report button, held notices) · **Menu:** Admin → কমিউনিটি মডারেশন; Admin → Community Pulse · **Routes:** `/admin/community`, `/admin/community/pulse` · **Who:** moderator, admin (`moderate_community` permission); members file reports · **Plan/add-on:** — · **MVP phase:** 3 (must ship with the community)

## 1. What it does
Keeps the community safe and honest with a **non-tech-friendly single queue** and big buttons: **ঠিক আছে** (keep / publish held post), **লুকান** (remove + strike), **সংশোধন যোগ** (add a "Medical correction" note and keep), **সতর্ক করুন** (warn + strike), **নিষিদ্ধ** (ban the member + remove). Items come from member reports, AI screening holds (spam, misinformation), admin-rule holds (blocked words, phone numbers, unverified "আমি ডাক্তার" claims, new members' first posts), auto-hidden posts (N open reports), pending alerts and fake-medicine groups. A **Rules card** lets admins set: auto-hide after N reports, new-member approval for the first N posts, the blocked-word list, doctor-claim-needs-badge. Strikes: **3 strikes → posting suspended**; appeals clear strikes. Anonymous authors are **always visible to moderators**. Pulse shows anonymous aggregates (trending conditions, area demand, unanswered questions, average first-answer time, active members, reports per day).

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Queue (filter chips: সব · রিপোর্ট · AI আটকানো · নিয়মে আটকানো · নতুন সদস্য · সতর্কতা · নকল ওষুধ) | one card per open report: post/reply excerpt, held text for replies, reason(s), reporter, count of same reports, auto-hidden badge, "(পোস্টে নাম গোপন)" + real author | ঠিক আছে · লুকান · সংশোধন যোগ (FormPopover text) · সতর্ক করুন · নিষিদ্ধ (ConfirmDialog with reason) |
| Alerts card | pending alerts | অনুমোদন ও প্রকাশ · বাতিল |
| Fake-med groups | see safety-fake-medicine.md | নিশ্চিত → এলাকার সতর্কতা পাঠান |
| Rules card | auto-hide stepper (min 2), new-member approval toggle + count, doctor-claim toggle, blocked words chips (add/remove) | save (instant) |
| Members table | strikes, warnings | স্ট্রাইক মুছুন |
| Bans table | banned keys + reason + date | নিষেধ তুলুন |
| Pulse page | anonymous aggregates + consent note | — |

## 3. User flows
1. HealthDeal24 posts "১০০% গ্যারান্টি … অর্ডার করতে কল করুন" → AI spam + misinformation → `pending` + auto report "AI: Spam / বিজ্ঞাপন + ভুল চিকিৎসা-তথ্যের ঝুঁকি" → moderator **লুকান** → post removed, strike #2 → or **নিষিদ্ধ** → banned (cannot post or reply).
2. Member reports a post "ভুল চিকিৎসা-তথ্য" (antibiotic course myth); 5th open report → post auto-hidden (`pending`) "সাময়িক লুকানো হয়েছে, মডারেটর দেখবেন" → moderator **সংশোধন যোগ** "অ্যান্টিবায়োটিক পুরো কোর্স শেষ করতে হয় — ডাক্তারের পরামর্শ ছাড়া বন্ধ করবেন না" → kept with correction; all open reports on that post closed with one decision.
3. New member's first post → held "নতুন সদস্য — প্রথম পোস্টগুলো যাচাই হয়" → **ঠিক আছে** → live; after N accepted contributions no more holds.
4. "আমি একজন ডাক্তার, এই ওষুধ খান…" from an unverified account → held (doctor claim).
5. Member appeals → admin "স্ট্রাইক মুছুন".

## 4. Business rules
- **Screening pipeline on every post/reply/update:** AI rules (spam → hold; misinformation → hold; drug-dose advice → flag only, exempt for verified prescribers; emergency words → flag + emergency card) → admin rules (blocked words → hold; phone number pattern `01[3-9]XXXXXXXX` (Bangla digits too) → hold; "আমি ডাক্তার/I am a doctor" without verified badge → hold) → new-member approval (if on: author's accepted contributions (live posts + replies) < `new_member_posts` → hold; verified doctors/pharmacies exempt).
- **Auto-hide:** when open (non-reply) reports on a live post reach `auto_hide` (default 5, minimum 2) → post `pending` until a decision. Count member reports only (exclude system/AI reports) — prototype counts differently in the action vs the admin screen (see Open questions).
- **One decision closes every open report** on the same post/reply.
- Decisions: keep → `kept` (held post goes live); remove → post `removed` or reply deleted + **strike** to author; warn → `warned` + strike; dismiss → `dismissed`; ban → remove + `community_bans` row.
- **Strikes:** `STRIKE_LIMIT = 3` → cannot post/reply/follow-up ("৩টি Strike — পোস্ট করা সাময়িক বন্ধ"); strikes can be cleared on appeal; suggest auto-expiry of strikes after 90 days (open question).
- **Bans** block all writes; reads allowed; ban reason stored; unban by admin.
- **Anonymity:** moderators always see the real author; the author never learns who reported them.
- Corrections are shown on the post as "Medical correction — Moderator" with time.
- Moderators cannot edit member text (only correct/remove).
- Pulse: aggregates only; no drill-down to persons.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `moderation_reports` | `id`, `post_id`, `reply_id null`, `reason`, `note`, `reported_by_actor_type/id` or `system`, `auto bool`, `held_text null`, `held_author_actor_type/id`, `status enum(open,kept,removed,warned,dismissed)`, `decided_by_user_id`, `resolved_at`, `target_author_actor_type/id` | index `(status, created_at)`, `(post_id, status)` |
| `moderation_rules` | single row: `auto_hide`, `new_member_approval bool`, `new_member_posts`, `doctor_claim_badge bool`, `updated_by`, `updated_at` | + `moderation_rule_logs` |
| `blocked_words` | `word`, `added_by`, `at` | unique, case-insensitive |
| `community_profiles` | `strikes`, `warnings json`, `suspended_at` | per actor |
| `community_bans` | `actor_type/id`, `reason`, `banned_by`, `at`, `lifted_at`, `lifted_by` | |
| `community_posts` | `status`, `correction_text`, `correction_by`, `correction_at`, `flags` | |
| `community_pulse_daily` | `date`, `reports`, `active_members`, `unanswered`, `avg_first_answer_min`, `trending json` | aggregate |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/admin/community/queue?filter=` | — | `ModerationItemResource[]` (with real author for anon) | `moderate_community` |
| POST | `/api/v1/admin/community/reports/{id}/decide` | `ModerationDecisionRequest { action: keep\|remove\|warn\|dismiss, note?, correction? }` | report + post | moderator |
| POST | `/api/v1/admin/community/bans` | `{ actor_type, actor_id, reason, report_id? }` | ban | moderator (confirm) |
| DELETE | `/api/v1/admin/community/bans/{id}` | — | 204 | admin |
| POST | `/api/v1/admin/community/members/{actorType}/{actorId}/clear-strikes` | `{ reason }` | profile | admin |
| GET/PUT | `/api/v1/admin/community/rules` | `{ auto_hide, new_member_approval, new_member_posts, doctor_claim_badge }` | rules | admin |
| POST/DELETE | `/api/v1/admin/community/blocked-words[/{word}]` | `{ word }` | list | admin |
| GET | `/api/v1/admin/community/pulse` | — | aggregates | admin |
| POST | `/api/v1/community/posts/{id}/report` (member) | `{ reason, note, reply_id? }` | report (+ auto-hidden flag) | member |

## 7. Backend responsibilities (not visible on screen)
- `CommunityScreeningService` (shared by posts/replies/updates/follow-ups) reads rules + blocked words from cache (bust on change).
- `ModerationService::decide` transaction: lock report, resolve target author, apply action, strike, close sibling open reports, write correction, event `ModerationDecided` → author notification (generic, no reporter identity), feed cache bust, FB unpublish if removed.
- Auto-hide check inside the report transaction (count with lock).
- Scheduler `community:pulse` daily aggregates; `community:strike-expiry` (if adopted).
- Events: `PostHeld`, `PostAutoHidden`, `StrikeAdded` (author notice "সতর্কতা: …"), `MemberSuspended`, `MemberBanned`.
- Audit (system audit log): every decision, rule change, ban/unban, strike clear, view of anonymous author identity.

## 8. Integrations with other modules
- Feed/Q&A/composer (holds, reports), Alerts & fake-med (queue tabs), Reputation (strikes reduce trust by 15 each), Admin audit log, Notifications.

## 9. Edge cases
- Report on an already removed post → auto-dismiss.
- Post held by rules and also reported → one queue card, all reasons listed.
- Reply held (no reply row exists yet) → keep publishes the held text as a reply; remove discards it.
- Banned member's existing posts: stay unless removed (moderator choice).

## 10. Open questions
- Seed `new_member_posts = 2` while GAPS_v4 says "first 3 posts need approval" and code default is 3 — pick one.
- Auto-hide count: `com_report` counts all open post reports including system/AI ones, the admin screen counts only member reports — align (recommend member reports only).
- Strike expiry and appeal process (who reviews, SLA).
- Should doctor/pharmacy accounts be moderated by the same queue or a separate professional-conduct flow?

## 11. Prototype reference
`src/portals/admin/CommunityModeration.jsx` (queue, `BigBtn`, rules card, members/bans tables, fake-med tab), `src/portals/admin/CommunityPulse.jsx`; `src/mock/slices/community.js` (`RULES`, `aiScreen`, `adminRuleFlags`, `STRIKE_LIMIT`, `com_report`, `com_moderate`, `com_clearStrikes`), `src/mock/slices/communityPlus.js` (`ruleHits`, `cp_rules`, `cp_setRules`, `cp_addBlockedWord`, `cp_removeBlockedWord`, `cp_ban`, `cp_unban`, `cp_pulse`); seeds `com_reports` RPT-1…3, `com_rep['u:u7']` (1 strike).
