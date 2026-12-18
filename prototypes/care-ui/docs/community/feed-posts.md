# ফিড ও পোস্ট — Feed, composer, post types (poll, journey, need-support, fake-med, anonymous, voice), post detail
**Portal:** Community · **Menu:** ফিড (bottom tab 1) · **Routes:** `/community`, `/community/post/:id` · **Who:** any logged-in actor (patient, member, verified doctor, provider, pharmacy, supplier, partner); moderators/admins · **Plan/add-on:** Free · **MVP phase:** 3

## 1. What it does
The main stream. Feed tabs **আপনার জন্য · ফলো · আমার এলাকা · ট্রেন্ডিং · নতুন** plus type filter chips (সব, প্রশ্ন, ডাক্তার, ওষুধ, ফার্মেসি, অভিজ্ঞতা, ভোট, সাহায্য, হাসপাতাল, সচেতনতা, নকল ওষুধ). A composer (Modal / mobile full sheet) creates one of 13 post types, each with its own fields and card: প্রশ্ন, ডাক্তারের সুপারিশ, ফার্মেসির সুপারিশ, ওষুধ কোথায় পাব (live stock answer), ওষুধ নিয়ে আলোচনা, রোগের অভিজ্ঞতা, হাসপাতাল রিভিউ, স্বাস্থ্য সচেতনতা, ডাক্তারের পরামর্শ (Verified doctors only), **ভোট / জরিপ**, **চিকিৎসার যাত্রা**, **সাহায্য দরকার**, **নকল ওষুধ রিপোর্ট**. Posts can be **anonymous** ("নাম গোপন রাখুন" — admin can still see who), created by **voice** (demo: 0:12 clip → "লেখায় রূপান্তর"), optionally mirrored to the author's Facebook Page (community stays source of truth). Every post passes AI + admin-rule screening; held posts wait for a moderator. Actions: Helpful · Recommend · Discussion (reply) · Save · Follow · Report (no Like).

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Feed | tabs, filter chips, `PostCard` per type (type rail colour, author badge, area, time, best answer preview: accepted → doctor → most helpful) | open / react |
| Composer (Modal) | type grid (13, doctor-only hidden for non-doctors), per-type fields, area (from list, never exact address), group, tags, anon switch (ANON_TYPES), Facebook toggle (if Page linked), 🎤 voice, duplicate hint "এই প্রশ্নটা কি আগে হয়েছে?" (similar posts) | পোস্ট করুন |
| Post detail | full post, type block (poll bars / journey steps + updates / helplines / fake status / live availability / hospital rating), Follow card, replies (accepted → doctor → others), Facebook comments (source kept), reply bar ("Verified Doctor হিসেবে উত্তর — সাধারণ তথ্য দিন, প্রেসক্রিপশন নয়") | reply / helpful / accept / report |
| Report Popover | reason chips + note | পাঠান |
| Held notice | "পোস্টটি মডারেটরের যাচাইয়ের জন্য রাখা হয়েছে" | — |

## 3. User flows
**Create**
1. Nasrin taps "+" → type প্রশ্ন → title/body → duplicate hint shows CP-110 → still posts.
2. Server screening: AI rules (spam → hold, misinformation → hold, dose advice → flag (not for verified prescribers), emergency words → flag + show emergency card) + admin rules (blocked words, phone numbers, "আমি ডাক্তার" claim without badge, new-member approval) → `live` or `pending` + auto report.
3. Author auto-follows own post (reply notifications).
**Poll** — question + 2–5 options, ends in N days, show results "সবার জন্য / শুধু ভোটের পরে"; one vote per member, cannot change; closed after `ends_at`.
**Journey** — 5 fixed steps (শুরুর সমস্যা → কোন ডাক্তার দেখালেন → চিকিৎসার অভিজ্ঞতা → পরে কী বদলাল → অন্যদের জন্য পরামর্শ), medicine names shown but **dose hidden** publicly ("•••"), disclaimer "ব্যক্তিগত অভিজ্ঞতা, চিকিৎসার প্রমাণ নয়"; author can add later updates ("৬ মাস পর…") → followers notified.
**Need support** — kind মানসিক / আর্থিক / পরামর্শ, **anonymous by default**, defaults to group মানসিক সুস্থতা, shows helplines (999, 16263, mental 09612-119911 demo, 333).
**Fake medicine** — medicine, batch, pharmacy area, (private) pharmacy name, photo, problem chips; pharmacy name **never public until confirmed**; 3+ reports same medicine+batch → pending area alert (see safety-fake-medicine.md).
**Medicine availability** — medicine, strength, form, qty, area, needed by (আজই / ২৪ ঘণ্টায় / ৩ দিনে) → the card shows a **live answer** from network stock (respecting sharing) with "রেখে দিন" (reserve) — no pharmacy comments needed.
**Doctor / pharmacy recommendation** — also writes a recommendation for the target (one per person).
**Hospital review** — hospital, department, rating 1–5.
**Facebook** — toggle only if the author has a connected Page and post is live; comments come back via webhook marked `source=facebook`; replying routes to that Facebook thread.

## 4. Business rules
- Who can post: not banned, strikes < 3 (`STRIKE_LIMIT`), not suspended. Doctor-only type `doctor_answer` requires a **verified doctor** (BMDC) — providers are "Healthcare Provider", not doctors.
- Screening order: Spam → Medical claim/misinformation → Drug advice → Emergency (rule-based; AI model optional later). Dose-advice flag exempted only for verified prescribers (prototype exempts every `doc:` key including the provider — see Open questions).
- Anonymous: public sees "নাম গোপন" / "প্রশ্নকারী"; author key stored and visible to moderators/admin; anonymous posts excluded from "people I follow" feeds.
- Privacy setting `show = name | area | anon` (anon = sensitive types start anonymous).
- Area only — no exact address, no GPS on posts.
- Cannot Helpful/Recommend own post; Save is private.
- Hidden doses: public rendering of journey/experience text masks dose patterns (mg, mcg, ml, IU, এমজি, টা ট্যাবলেট, চামচ, ফোঁটা…); full text visible to admins/doctors.
- Trending = (helpful × 2 + replies × 3 + recommends + votes/2) for posts from the last 7 days.
- "আমার এলাকা" = posts whose area group matches the viewer's area.
- Author delete = soft (`removed_by=author`).

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `community_posts` | `id`, `type enum(question,doctor_rec,pharmacy_rec,med_avail,med_discussion,experience,hospital_review,awareness,doctor_answer,poll,journey,need_support,fake_med)`, `author_type`, `author_id`, `anon bool`, `group_id`, `area`, `title`, `body`, `tags json`, `status enum(live,pending,removed)`, `removed_by`, `flags json [{rule,label,hold}]`, `correction_text`, `correction_by`, `correction_at`, `doctor_id`, `pharmacy_id`, `hospital_id`, `rating`, `dept`, `medicine_id`, `qty`, `unit`, `strength`, `form`, `need_by`, `support_kind`, `voice_file_id`, `fb_on`, `fb_status`, `fb_external_id`, `fb_reactions` | fulltext `(title, body)`; index `(status, created_at)`, `(area, created_at)`, `(group_id)` ; soft delete |
| `post_reactions` | `post_id`, `actor_type/id`, `kind enum(helpful,recommend,saved)` | unique `(post_id, actor, kind)` |
| `post_replies` | `id`, `post_id`, `author_type/id`, `body`, `accepted bool`, `source enum(community,facebook)`, `reply_to_external_id`, `flags json`, `updated_at_by_author`, `status` | |
| `reply_helpfuls`, `reply_revisions`, `reply_follow_ups` | see qa-answers.md | |
| `poll_options` / `poll_votes` | `post_id`, `text`, `sort`; `option_id`, `post_id`, `actor` unique per post | `posts.poll_ends_at`, `poll_show enum(always,after_vote)` |
| `journey_steps` / `journey_updates` | `post_id`, `step_key`, `text`; `post_id`, `text`, `at` | `journey_meds json [{name,dose}]` dose private |
| `fake_medicine_reports` | see safety-fake-medicine.md | 1:1 with fake_med posts |
| `social_page_links` | `actor_type/id`, `provider='facebook'`, `page_name`, `page_id`, `token_ref` | encrypted token |
| `social_comments` | `post_id`, `external_id`, `name`, `body`, `at` | webhook |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/community/feed?tab=&filter=&group_id=&cursor=` | — | `PostCardResource[]` (cursor) | member |
| GET | `/api/v1/community/posts/similar?q=` | — | posts | member |
| POST | `/api/v1/community/posts` | `StorePostRequest` (type-specific rules) | `{ post, held: bool }` | `CommunityPostPolicy@create` (not banned, strikes < 3, doctor-only types) |
| GET | `/api/v1/community/posts/{id}` | — | `PostDetailResource` (anon-masked, dose-masked) | member (pending/removed: author + mods) |
| DELETE | `/api/v1/community/posts/{id}` | — | 204 | author |
| POST | `/api/v1/community/posts/{id}/react` | `{ kind: helpful\|recommend\|saved }` | counts | member, not own (except saved) |
| POST | `/api/v1/community/posts/{id}/vote` | `{ option_id }` | results | member, once, before end |
| POST | `/api/v1/community/posts/{id}/journey-updates` | `{ text }` | update | author |
| POST | `/api/v1/community/posts/{id}/report` | `{ reason, note?, reply_id? }` | report | member |
| POST | `/api/v1/community/posts/{id}/facebook` | `{ on: bool }` | fb status | author with linked page, live post |
| POST | `/api/v1/community/voice/transcribe` | audio | `{ text }` | member |
| POST | `/api/v1/social/facebook/webhook` | FB payload | 204 | signed |
| GET | `/api/v1/community/posts/{id}/availability` | — | live stock rows (med_avail) | member |

## 7. Backend responsibilities (not visible on screen)
- `CommunityScreeningService::screen(text, author, isPost)` = AI rules + admin rules (`moderation_rules`, `blocked_words`) + new-member approval count (accepted contributions = live posts + replies < `new_member_posts`) → flags; any `hold` → `pending` + auto `moderation_reports` row (`by=system`).
- Post creation transaction: post + type children (options/steps/fake report) + author follow + auto report; then side effects (fake-med threshold check, recommendation write, FB publish job).
- `FacebookPublishJob` / webhook ingest (queue `default`); never publish pending posts; unpublish on removal.
- `AvailabilityService` (shared with patient app) for med_avail cards; cache 60 s.
- Dose masking in the Resource layer for public viewers.
- Events: `PostCreated` (followers of topic/person/group → notifications), `PostHeld` (moderation queue badge), `PollClosed` (scheduler `community:close-polls` every 10 min → notify voters), `JourneyUpdated`.
- Audit: anonymous author identity access by moderators, deletes, FB publish/unpublish.
- Rate limits: posts per actor per hour (spam), replies per minute.

## 8. Integrations with other modules
- Doctors (verified badge, "এই ডাক্তার দেখান" → patient booking), pharmacies (stock sharing, reserve → patient orders), patients (identity, visits), Admin moderation, Safety centre (fake reports), Demand map (med_avail + searches), Notifications.

## 9. Edge cases
- Post held then author edits → re-screen; still pending.
- Poll ended → vote 422 "ভোট শেষ হয়ে গেছে"; already voted → "আপনি আগেই ভোট দিয়েছেন".
- Anonymous author replies on own post → shown as "প্রশ্নকারী".
- FB comment from a person not on the platform → shown with name + "Facebook" source; cannot be Helpful-ed into reputation.
- Med availability for a medicine nobody shares → "N টি ফার্মেসি স্টক দেখায় না" (hidden count).

## 10. Open questions
- AI screening exempts dose wording for every `doc:` author, including the rural provider p1 — should be verified prescribers only.
- Composer gates `doctor_answer` by `kind === 'doctor'` but not by `verified` — confirm verified-only.
- Voice posts: store audio or only the transcript?
- Facebook integration scope (Page tokens, app review) for launch.

## 11. Prototype reference
`src/portals/community/Feed.jsx`, `Composer.jsx`, `PostDetail.jsx`, `ui.jsx` (`PostCard`), `lib.js` (`POST_TYPES`, `ANON_TYPES`, `JOURNEY_STEPS`, `SUPPORT_KINDS`, `HELPLINES`, `FAKE_PROBLEMS`, `NEED_BY`, `hideDose`, `VOICE_SAMPLE`, `FEED_TABS`, `FEED_FILTERS`, `trendScore`, `availability`, `similarPosts`); `src/mock/slices/community.js` (`RULES`, `aiScreen`, `adminRuleFlags`, `com_post`, `com_react`, `com_vote`, `com_journeyUpdate`, `com_report`, `com_deletePost`, `com_fbToggle`); seeds `com_posts` CP-099…CP-125 (CP-106 FB-synced awareness, CP-110 updated doctor answer, CP-116 held spam).

## আপডেট ২০২৬-১১-১৫: এক জায়গায় সব খোঁজা

- **কোথায়:** ফিডের একদম ওপরে আর প্রশ্নোত্তর পাতায় "খুঁজুন — রোগ, ওষুধ, ডাক্তার, আগের প্রশ্ন…" ঘর (`SearchAll.jsx`, `data-tour="com-search"`)।
- **লিখলেই একসাথে দেখায়, এই ক্রমে:**
  1. **ওষুধের নাম থাকলে ওষুধের সহজ তথ্য।** রোগীর ভাষায় কী কাজে লাগে আর পার্শ্বপ্রতিক্রিয়া, লিখে দুটো ওষুধ থাকলে সতর্কতা। তথ্য আসে `lib/medInfo` থেকে। নিচে লেখা থাকে "ডোজ বদলানোর আগে ডাক্তার/ফার্মাসিস্ট"।
  2. **আগে যা জিজ্ঞেস করা হয়েছে।** যেগুলোর "কাজের উত্তর" বা ডাক্তারের উত্তর আছে, সেগুলো আগে, পাশে "উত্তর আছে ✓" লেখা।
  3. **ডাক্তার-যাচাইকৃত লেখা।**
  4. **কোর্স।**
- **নিচে দুই বোতাম:**
  - "ডাক্তার / ফার্মেসি খুঁজুন": খোঁজার পাতা খোলে একই শব্দ বসানো অবস্থায় (`/community/find?q=`)।
  - "নতুন প্রশ্ন করুন": প্রশ্ন লেখার ঘর খোলে, শিরোনামে লেখা শব্দগুলো বসানো থাকে। কিছু না পেলে বোতামের লেখা বদলে "কিছু পাইনি — প্রশ্ন করুন" হয়।
- **কেন:** মানুষ একই প্রশ্ন বারবার না করে আগের উত্তর পান, আর ডাক্তারদের একই উত্তর বারবার লিখতে হয় না।
- **মিল খোঁজার নিয়ম:** প্রশ্নবাচক আর সাধারণ শব্দ (কী, কেন, লাগে, করে ইত্যাদি) মিল হিসেবে গোনা হয় না। তাই "Napa কী কাজে লাগে" লিখলে শুধু Napa-সংক্রান্ত প্রশ্ন আসে।
- **নড়াচড়া:** ফিড আর প্রশ্নের তালিকা একটার পর একটা হালকা করে আসে (`stagger`)।
- **Backend:** `GET /api/v1/community/search?q=` → `{ med, posts[], articles[], courses[] }`। আসল বিল্ডে full-text search, বাংলা আর ইংরেজি দুই ভাষাতেই।
