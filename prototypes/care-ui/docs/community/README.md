# Health Community — হেলথ কমিউনিটি (module index)

The 7th layer, shared by every portal. Mobile-first app shell at `/community` with **5 bottom tabs — ফিড · প্রশ্নোত্তর · খুঁজুন · গ্রুপ · আমি** (decision: no 13-item menu). Extra spaces via side/help links: রক্ত ও জরুরি সাহায্য, এলাকার সতর্কতা, ইভেন্ট, যাচাই করা লেখা, Care Circle, এলাকার চাহিদা, নিরাপত্তা. Portals link with `?as=pt|doc|ph|sup|par` (real build: the logged-in account decides identity).

**MVP phase: 3** for the whole community (after pharmacy MVP = 1 and doctor/patient core = 2). Within phase 3: feed/Q&A/find/groups/moderation first; blood, alerts, events, articles, Care Circle, demand map, safety centre, Facebook sync next.

API root: `/api/v1/community/*`; admin moderation `/api/v1/admin/community/*`.

## Modules
| Doc | Space | Route(s) |
|---|---|---|
| [feed-posts.md](feed-posts.md) | ফিড + composer + post detail | `/community`, `/community/post/:id` |
| [qa-answers.md](qa-answers.md) | প্রশ্নোত্তর | `/community/qa` |
| [find-directory.md](find-directory.md) | খুঁজুন (doctors / pharmacies / hospitals) | `/community/find` |
| [groups-circles.md](groups-circles.md) | গ্রুপ + Care Circle | `/community/groups[/:id]`, `/community/circles[/:id]` |
| [blood-emergency.md](blood-emergency.md) | রক্ত ও জরুরি সাহায্য | `/community/blood` |
| [alerts-events-articles.md](alerts-events-articles.md) | সতর্কতা · ইভেন্ট · লেখা | `/community/alerts`, `/community/events`, `/community/articles[/:id]` |
| [demand-map.md](demand-map.md) | এলাকার চাহিদা | `/community/demand[?as=ph]` |
| [safety-fake-medicine.md](safety-fake-medicine.md) | নিরাপত্তা (fake medicine) | `/community/safety` |
| [moderation-rules.md](moderation-rules.md) | Admin moderation, rules, bans | `/admin/community` (+ pulse `/admin/community/pulse`) |
| [reputation-follow-notifications.md](reputation-follow-notifications.md) | আমি: points, badges, trust, follow, notifications, privacy | `/community/me` |
| [trust-verification.md](trust-verification.md) | Easy sign-up + verification ladder, trust limits, doctor seal, leaderboard, official review replies | `/community/me`, `/community/top` |

## Decisions that hold everywhere (GAPS_v3 §C2, GAPS_v4)
- **Community owns** posts, replies, Q&A, recommendations, groups, blood, alerts, events, articles, circles, reports. **Stock, orders, appointments, doctor/pharmacy profiles stay in their own modules** — read them, never copy.
- **No open DMs** (spam, fake doctors, medicine selling). Private messages exist only inside a Care Circle. Doctor talk → paid consult link ("এই ডাক্তার দেখান").
- **Recommend count ≠ star rating ≠ verified visit** — three separate metrics.
- Personal health data: anonymous option ("নাম গোপন রাখুন" — admins still see who), consent text, **never exact location (area only)**.
- Doctor answers are "সাধারণ তথ্য, প্রেসক্রিপশন নয়"; AI screening flags spam/misinformation/dose advice/emergency — it never gives medical advice.
- Actions are **Helpful / Recommend / Discussion (reply) / Save** — no plain Like.

## Identity model (author keys)
Prototype keys `pt:<patientId>`, `doc:<doctorId>`, `ph:<pharmacyId>`, `sup:`, `par:`, `u:<communityUserId>`. Real build: polymorphic `actor_type` + `actor_id` (`patient`, `doctor`, `pharmacy`, `supplier`, `partner`, `member` = user without patient record) on a `community_profiles` row per actor (points base, strikes, privacy, ban). Badge = Verified Doctor (BMDC verified), Healthcare Provider (পল্লী চিকিৎসক), Verified Pharmacy (live/connected + licence), Verified Supplier, Care Partner, রোগী, সদস্য.

## Core tables (community-owned)
`community_profiles`, `community_posts`, `post_replies`, `reply_follow_ups`, `reply_revisions`, `post_reactions`, `reply_helpfuls`, `poll_options`, `poll_votes`, `journey_steps`, `journey_updates`, `fake_medicine_reports`, `community_groups`, `group_members`, `community_recommendations`, `hospitals`, `blood_requests`, `blood_offers`, `blood_donors`, `health_alerts`, `community_events`, `event_attendees`, `articles`, `article_helpfuls`, `moderation_reports`, `moderation_rules`, `blocked_words`, `community_bans`, `community_follows`, `community_notifications`, `social_page_links`, `care_circles` (+ members, messages, todos, questions), `area_demand_weekly`, `specialty_demand_weekly`.
