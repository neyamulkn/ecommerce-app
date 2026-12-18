# আমি — Reputation, badges, trust, follow, notifications, privacy
**Portal:** Community · **Menu:** আমি (bottom tab 5) + bell in the top bar · **Routes:** `/community/me?tab=posts|answers|saved|following|contrib` · **Who:** every member · **Plan/add-on:** Free · **MVP phase:** 3

## 1. What it does
The member's own space: tabs **আমার পোস্ট · উত্তর · Saved · ফলো করছি · অবদান** (helpful answers, recommends, reports that were correct, blood help, votes), **contribution points, badges and a trust score** (Community Educator for doctors, Helpful Voice, সেরা উত্তরদাতা, Verified Visitor, Blood Hero, Local Guide), strikes/warnings if any, and **privacy settings** (show name / area only / "স্পর্শকাতর পোস্টে নাম গোপন" default). **Follow** works on three things: a post (reply notifications), a person (their posts in "ফলো" feed), a topic/condition tag. The bell shows in-app notifications (new answer on a followed post, answer updated, follow-up under my answer, poll in a followed topic, medicine back in stock…), marked read when opened. Identity line shows who you are (রোগী / Verified Doctor / Verified Pharmacy…); in the prototype an identity switcher simulates portals.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Profile header | name (or area-only per privacy), badge, verified mark, points, trust %, badges row, strikes warning | — |
| Stats | posts, replies, helpful received, কাজের উত্তর (accepted) | — |
| Tabs | posts / answers (with Helpful + "কাজের উত্তর") / saved / following (posts, people, topics with unfollow) / অবদান counts | open / unfollow |
| Privacy card | নাম দেখাবে · শুধু এলাকা · স্পর্শকাতর পোস্টে নাম গোপন | select |
| Verified pro card | for verified doctor/pharmacy: Facebook Page link status, educator badge info | — |
| Notifications Drawer (bell) | list newest first, unread dot | open post (marks read) |
| Follow card (post detail) | "ফলো করুন — নতুন উত্তর এলে জানানো হবে" / person follow | toggle |

## 3. User flows
1. Nasrin follows question CP-110 → Dr. Nusrat updates her answer → bell: "Dr. Nusrat Jahan "৭ বছরের বাচ্চার ১০২° জ্বর" প্রশ্নে উত্তর আপডেট করেছেন".
2. Follows topic "Diabetes" → new poll tagged Diabetes → notification.
3. Follows Dr. Nusrat → her posts appear in the "ফলো" feed tab.
4. Sets privacy "শুধু এলাকা" → her posts show "Mirpur 10-এর একজন সদস্য"; person follow on her disabled.
5. Gets a strike → profile shows warning text and remaining strikes.

## 4. Business rules
- **Points** = base (seeded history) + posts × 5 + replies × 3 + helpful received × 2 + accepted × 10 + recommends received + doctor-checked answers × 5 + checks given (doctors) × 2 (live content only).
- **Trust** (0–100) = level base (30/45/60/60) + activity min(25, points/12) + account age min(10, months/2) + verified visit 5 − strikes × 15. Bands: নতুন < 40 ≤ নিয়মিত < 70 ≤ বিশ্বস্ত. Levels, perks and limits → **trust-verification.md**.
- **Badges:** Community Educator 🎓 (verified doctor with ≥2 answers/doctor_answer/awareness posts), Helpful Voice 🤝 (≥10 helpful), সেরা উত্তরদাতা ✅ (≥1 accepted), Verified Visitor 🩺 (recommended a doctor they visited), Blood Hero 🩸 (offered blood), Local Guide 📍 (≥2 posts in local groups).
- Points are not money and cannot be redeemed (avoid paid-review incentives).
- Follow: cannot follow yourself; anonymous posts never surface through person-follow; you always follow your own posts.
- Notifications: created for followers of a post (except the actor), the post author on new answers, the answerer on follow-ups; in-app always, push if enabled; no notification reveals anonymous identities.
- Privacy `show`: `name` (default), `area` (hide name, show area), `anon` (sensitive post types start anonymous by default — the member can still switch per post).
- No DMs from profiles (decision). "Message" only exists inside Care Circles.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `community_profiles` | `actor_type`, `actor_id`, `base_points`, `points_cache`, `trust_cache`, `strikes`, `warnings json`, `privacy_show enum(name,area,anon)`, `area`, `suspended_at` | unique `(actor_type, actor_id)` |
| `community_follows` | `follower_actor_type/id`, `kind enum(post,person,topic)`, `target` (post id / actor key / tag) | unique |
| `community_notifications` | `id`, `to_actor_type/id`, `post_id null`, `type`, `text`, `read_at`, `created_at` | index `(to_actor, read_at)`; prune after 90 days |
| `community_badges` (cache) | `actor`, `badge_key`, `earned_at` | recomputed |
| `social_page_links` | FB page per actor | feed-posts.md |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/community/me` | — | `CommunityMeResource { identity, points, trust, badges, strikes, warnings, stats, privacy }` | member |
| GET | `/api/v1/community/me/{tab}` | — | lists | member |
| PUT | `/api/v1/community/me/privacy` | `{ show: name\|area\|anon }` | profile | member |
| POST | `/api/v1/community/follows/toggle` | `{ kind, target }` | `{ following: bool }` | member |
| GET | `/api/v1/community/notifications` | — | notifications + unread count | member |
| POST | `/api/v1/community/notifications/read-all` | — | 204 | member |
| GET | `/api/v1/community/profiles/{actorType}/{actorId}` | — | public profile (privacy-respecting) | member |

## 7. Backend responsibilities (not visible on screen)
- `ReputationService` recomputes points/trust/badges on events (`PostCreated`, `ReplyCreated`, `ReplyAccepted`, `HelpfulGiven`, `StrikeAdded`, `BloodOfferMade`, `RecommendationAdded`) via queued listener (queue `default`), cached on `community_profiles`.
- `CommunityNotificationService::fanOut(postId, text, exceptActor, extraTo)` — followers of the post + extras; batch insert; push via notification channel if prefs allow.
- Scheduler `community:prune-notifications` weekly.
- Privacy enforced in Resources (name masking) — never trust the client.
- Audit: privacy changes; admin views of member profiles with strikes.

## 8. Integrations with other modules
- Feed/Q&A (follows, notifications), Moderation (strikes → trust), Blood (Blood Hero), Find (Verified Visitor via appointments/Rx), Patient/Doctor portals (identity, verified flags), Notifications/push.

## 9. Edge cases
- Content removed → points recomputed (removed content doesn't count).
- Member changes privacy to `area` → old posts re-render with area only (computed at read time).
- Identity across portals: one user may be both a patient and a doctor → separate community actors; the UI asks which identity to post as (real build) instead of the demo switcher.

## 10. Open questions
- Should trust affect ranking in feed/Q&A, or display only?
- Multiple identities per user (doctor who is also a patient) — default identity and switching rules.
- Push notification defaults for community (opt-in vs opt-out).

## 11. Prototype reference
`src/portals/community/Me.jsx`, `Layout.jsx` (identity switcher, bell, side links), `PostDetail.jsx` (follow card), `lib.js` (`reputation`, `contributions`, `followsOf`, `privacyOf`, `isFollowed`, `IDENTITIES`, `identityFromParam`, `who`); actions `com_follow`, `com_readNotes`, `com_setPrivacy`, `com_setMe`; seeds `com_rep`, `com_follows`, `com_privacy`, `com_notes` NT-1…3.
