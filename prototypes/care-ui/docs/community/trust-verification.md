# Trust & verification — easy sign-up, verified voices, real contribution
**Portal:** Community · **Menu:** আমি → যাচাই card · সেরা অবদানকারী (side links) · doctor seal inside answers · **Routes:** `/community/me`, `/community/top`, `/community/post/:id#a-<replyId>` · **Who:** every member; doctors for the seal; admin for thresholds · **Plan/add-on:** Free · **MVP phase:** 3

## 1. What it does
Makes the community trustworthy without making sign-up hard. **Sign-up = phone + OTP only** (level 1). Further checks are optional and each one unlocks more:
| Level | How | Trust base | Unlocks |
|---|---|---|---|
| 1 ফোন যাচাই | OTP at sign-up | 30 | ask, answer, Helpful, vote; posts limited per day while trust < 40; links held for review while trust < 50 |
| 2 পরিচয় যাচাই | NID + selfie **or automatically** after a real visit/prescription at a network doctor/pharmacy | 45 | recommendations & reviews are **counted publicly**; "যাচাইকৃত সদস্য" tick; helper invite at trust 80+ |
| 3 পেশাজীবী যাচাই | BMDC / nursing / pharmacist registration (admin) | 60 | doctor seal on others' answers |
| 4 প্রতিষ্ঠান যাচাই | drug / trade licence (admin) | 60 | organisation badge, events, live stock answers |

Plus: **doctor seal** (one tap "✓ ঠিক আছে" or a short correction on a member's answer), an auto-picked **"এক মিনিটে সাহায্য করুন"** list of 3 answers for busy doctors, a **সেরা অবদানকারী** leaderboard (this month / all time, by kind, my area), and **অফিসিয়াল জবাব** when the reviewed doctor/pharmacy replies to a review.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| আমি → যাচাই card | ladder with ✓ per step, how level 2 was reached, "আপনি যা করতে পারেন" (✓ / 🔒 + what it needs). Fully verified accounts see one line only | যাচাই করুন |
| Identity Drawer | NID (demo: last 4 digits) + selfie → submit | যাচাইয়ের জন্য পাঠান |
| Trust popover | breakdown: level base, activity, account age, visit, strikes; how points come | — |
| আমি → doctor check list | 3 auto-picked member answers (own field first, most-read next) | ঠিক আছে / সংশোধন দিন |
| Answer card | badges: ডাক্তার যাচাই করেছেন · অফিসিয়াল জবাব; amber "ডাক্তারের সংশোধন" box; doctor bar ✓ / সংশোধন (FormPopover) | seal |
| সেরা অবদানকারী | chips: এই মাস/সব সময় · সবাই/সদস্য/ডাক্তার/ফার্মেসি · সব এলাকা/আমার এলাকা; my rank card with "আর N পয়েন্ট হলে #k" | উত্তর দিন |
| Admin → Community → নিয়ম | daily post limit below trust, trust needed for links | stepper |

## 3. User flows
1. New member Mehedi (phone only, trust 36): sees 🔒 "দিনে যত খুশি পোস্ট — Trust 40+". Posts a 4th time today → "কাল আবার পারবেন, উত্তর দেওয়া চালু". Recommends a doctor → "সেভ হয়েছে — যাচাই হলে গোনা হবে".
2. Mehedi taps যাচাই করুন → NID + selfie → level 2, trust 51 → links, unlimited posts, recommendations counted.
3. A patient who had an appointment/prescription in the network is level 2 automatically — nothing to do.
4. Dr. Nusrat opens আমি → 3 answers → taps ✓ on the antibiotic answer → member gets "+৫" notification; answer shows "ডাক্তার যাচাই করেছেন · Dr. …" and moves up.
5. A wrong answer → doctor taps সংশোধন → 1–2 lines → amber correction under the answer; author notified to update.
6. Dr. Mahmudul replies on a review about him → "অফিসিয়াল জবাব" badge; composer reminds: no asking to remove reviews, no offers.

## 4. Business rules
- Level is **derived**, never typed by the user: BMDC flag (doctor), licence/live link (pharmacy), visit/prescription or NID result (members). The NID number itself is never stored in the community.
- Trust = base(level) + min(25, points/12) + min(10, months/2) + 5 (verified visit) − 15 × strikes, clamped 0–100.
- Limits (admin-editable `cp_rules.trust`): `dailyPosts` 3 when trust < `dailyBelow` 40; links (`http`, `www`, `bit.ly`, `.com`…) held for a moderator when trust < `linksFrom` 50; helper invite at `helperFrom` 80 + level 2. Answers are never rate-limited (helping must stay easy).
- Verified doctors/pharmacies are exempt from link holds and new-member approval.
- Recommendations from level-1 accounts are stored but **not counted** in public totals ("আরও N টি যাচাইয়ের অপেক্ষায়").
- Doctor seal: only level-3 doctors; not on their own answer, not on other doctors' answers, **not on "which doctor is good" threads or reviews** (conflict of interest); same verdict again removes it; 'fix' needs a note ≥ 5 chars. Points: author +5 (ok), doctor +2 per check.
- Answer order: accepted → doctor answer → doctor-checked → others.
- Leaderboard: posts 5, answers 3, Helpful 2, accepted 10, doctor-checked 5, checks given 2; all-time adds historic base points. Anonymous content never counts; 3 strikes or ban → removed from the list. Points/ranks can't be bought and aren't money.
- Official reply: reply author equals the reviewed doctor/pharmacy key.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `identity_verifications` (Identity service) | `user_id`, `method enum(nid,service,pro,org)`, `status enum(pending,verified,rejected)`, `ref` (hashed), `verified_at`, `reviewed_by` | NID stays here only |
| `community_profiles` | + `level tinyint`, `level_via`, `trust_cache`, `joined_at` | level recomputed on events |
| `community_reply_checks` | `reply_id`, `doctor_actor_id`, `verdict enum(ok,fix)`, `note`, `created_at` | unique `(reply_id)`; latest doctor wins |
| `community_rules` | `+ trust json {daily_posts, daily_below, links_from, helper_from}` | admin |
| `community_leaderboard_monthly` (cache) | `month`, `actor`, `area`, `kind`, `score`, `answers`, `accepted`, `helpful`, `checked`, `rank` | rebuilt nightly |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| POST | `/api/v1/identity/verify/nid` | `{ nid, dob, selfie }` | `{ status }` | member |
| GET | `/api/v1/community/me/trust` | — | `{ level, via, trust, band, parts, perks[] }` | member |
| POST | `/api/v1/community/replies/{id}/check` | `{ verdict: ok\|fix, note? }` | reply | verified doctor |
| GET | `/api/v1/community/doctor/check-queue` | — | 3 replies | verified doctor |
| GET | `/api/v1/community/leaderboard` | `?window=30d\|all&kind=&area=` | rows + my rank | member |
| PUT | `/api/v1/admin/community/rules` | `{ trust: {...} }` | rules | admin |

## 7. Backend responsibilities (not visible on screen)
- `TrustService` computes level/trust/perks; `PostRateLimiter` + `LinkHoldRule` run inside the existing screening pipeline (same moderation queue).
- Level-2 auto-upgrade listener on `AppointmentCompleted` / `PrescriptionIssued` (no user action).
- NID check via the identity provider/EC API in the Identity service; selfie match; manual queue on mismatch.
- Nightly job `community:leaderboard` (monthly + all-time caches, per area/kind).
- Check-queue selection: unchecked member answers on health questions, doctor's field first, then Helpful count; excludes doctor-recommendation threads.
- Anti-fake signals (later): same device/phone across accounts, bursts of recommendations to one target from new accounts, review rings → admin queue, never auto-ban.
- Audit: verification decisions, seals/corrections, rule changes.

## 8. Integrations with other modules
Identity (central NK Point ID, OTP, NID) · Doctor portal (BMDC verified flag) · Pharmacy (licence / live link) · Appointments & prescriptions (auto level 2, Verified Visitor) · Moderation (holds, strikes) · Notifications (seal/correction notes) · Admin rules.

## 9. Edge cases
- Member loses access to the phone → re-OTP on a new number keeps the level (identity service).
- A doctor's seal on an answer later edited by its author → seal stays but the answer shows "আপডেট করা হয়েছে"; real build: clear the seal on edit and re-queue.
- Strikes reduce trust below thresholds → limits apply again automatically.
- Anonymous posts: verification never reveals identity; rank excludes them.

## 10. Open questions
- NID API provider and cost per check; whether to require level 2 for blood requests.
- Should a pharmacist (not doctor) also give seals on medicine-availability / generic questions?
- Monthly recognition (certificate, profile badge) for top contributors — no cash.
- Clear the doctor seal automatically when an answer is edited?

## 11. Prototype reference
`src/portals/community/lib.js` (`LEVELS`, `levelOf`, `levelVia`, `TRUST_BANDS`, `trustRules`, `reputation` → `level/parts/band`, `perksFor`, `recStats.waiting`, `checkQueue`, `leaderboard`, `BOARD_KINDS`), `Me.jsx` (`VerifyCard`, `CheckQueue`, trust popover), `PostDetail.jsx` (`DocCheckBar`, `DocCheckNote`, official reply), `Top.jsx`, `ui.jsx` (`TopContributors`, verified-member tick), `admin/CommunityModeration.jsx` (trust rules); actions `com_docCheck`, `com_verifyId`; slice `community.js` (daily limit, link hold, `com_verify` seed, RP-8 seal), `communityPlus.js` (`cp_rules.trust`); demo identity `u:u5` (phone-only member). Store KEY v17.
