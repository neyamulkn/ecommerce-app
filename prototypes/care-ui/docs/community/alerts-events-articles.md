# সতর্কতা, ইভেন্ট ও লেখা — Local health alerts, events & health camps, medically reviewed articles
**Portal:** Community · **Menu:** side links "এলাকার সতর্কতা", "ইভেন্ট ও ক্যাম্প", "যাচাই করা লেখা" · **Routes:** `/community/alerts`, `/community/events`, `/community/articles`, `/community/articles/:id` · **Who:** alerts — any member submits, **moderator approves**; events — verified doctors, pharmacies, providers, suppliers, partners host; members register; articles — written/reviewed by verified doctors, published by admin · **Plan/add-on:** Free · **MVP phase:** 3

## 1. What it does
**Local Health Alerts** warn an area ("মিরপুরে ডেঙ্গু রোগী বাড়ছে", "পল্লবীতে ডায়রিয়া রোগী বেশি — পানি ফুটিয়ে খান", confirmed fake-medicine batches). Anyone can submit with a source; nothing is published until a moderator approves; approved alerts notify members of that area and show source + "যাচাই করেছেন". **Events & health camps** (free diabetes screening, eye camp, blood donation camp, online webinars) let verified organisations post an event with date/time/seats and members "নাম লিখুন / রেজিস্টার" (SMS reminder the day before). **Medically reviewed articles** are short Bangla explainers (ডেঙ্গু: কখন ঘরে, কখন হাসপাতালে…) each showing the reviewing doctor and review date, with Helpful and "ডাক্তারকে দেখুন".

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Alerts list | approved alerts by level (high/medium/low colour), area, body, "সূত্র: … · যাচাই করেছেন: … · সময়" ; my pending submissions | "সতর্কতা জমা দিন" |
| Alert submit FormDrawer | area, title, body, source, level | submit → "মডারেটর যাচাই করে প্রকাশ করবেন" |
| Events list | title, organiser, area/Online, date (Bangla), time, kind (camp/webinar/blood), free badge, seats left, going count | নাম লিখুন / রেজিস্টার · ✓ যাচ্ছি (toggle) |
| Event FormDrawer (hosts only) | title, area, date, time, kind, seats, free | publish |
| Articles list | title, summary, tags, reviewer (Dr …), read minutes | open |
| Article page | paragraphs, reviewer + date, Helpful count | Helpful · ডাক্তারকে দেখুন |

## 3. User flows
1. Rahim (Pallabi) submits "পল্লবীতে ডায়রিয়া রোগী বেশি", source "স্থানীয় সদস্যের রিপোর্ট" → `pending` → moderator checks (calls source/health officer) → approve → push to members whose area group = Pallabi + appears on demand map.
2. System alert from 3+ fake-medicine reports → `pending` with `fake_key` → moderator approves after verification.
3. Shifa + Dr. Mahmudul publish "ফ্রি ডায়াবেটিস স্ক্রিনিং ক্যাম্প", 120 seats → members register → seat count updates → day-before SMS.
4. Admin publishes an article reviewed by Dr. Mahmudul → readers mark Helpful.

## 4. Business rules
- Alerts are **never auto-published** (including system-generated ones); statuses `pending → approved | rejected`; approved shows reviewer and time; expires after `expires_at` (default 14 days) unless renewed.
- Alert content: area-level only, no patient identities, no pharmacy names unless a fake-medicine verdict is `confirmed`.
- Event hosts must be verified organisations (`doctor`, `pharmacy`, `provider`, `supplier`, `partner` kinds — verified); members cannot host. Paid events are out of scope (free only) unless decided.
- Registration capped by seats ("সিট পূর্ণ"); toggling releases a seat.
- Articles must have `reviewed_by` = a verified doctor and `reviewed_at`; re-review yearly (stale badge after 12 months).
- Health information is general — articles end with danger signs / "ডাক্তার দেখান" where relevant; never dosing schedules for individuals.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `health_alerts` | `id`, `area`, `area_group`, `title`, `body`, `level enum(high,medium,low)`, `source`, `status enum(pending,approved,rejected,expired)`, `submitted_by_actor_type/id` (or `system`), `fake_key null`, `post_ids json`, `reviewed_by_user_id`, `reviewed_at`, `expires_at` | index `(status, area_group)` |
| `community_events` | `id`, `title`, `org_name`, `org_actor_type/id`, `area`, `date`, `time_label`, `kind enum(camp,webinar,blood,other)`, `free bool`, `seats`, `status`, `link_url null` | |
| `event_attendees` | `event_id`, `actor_type/id`, `registered_at`, `reminded_at` | unique |
| `articles` | `id`, `title`, `summary`, `body json [paragraphs]`, `tags json`, `reviewed_by_doctor_id`, `reviewed_at`, `read_minutes`, `status enum(draft,published,archived)`, `published_at` | |
| `article_helpfuls` | `article_id`, `actor_type/id` | unique |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/community/alerts?area=` | — | approved alerts (+ my pending) | member |
| POST | `/api/v1/community/alerts` | `AlertRequest { area, title, body, source, level }` | alert (`pending`) | member (rate-limited) |
| POST | `/api/v1/admin/community/alerts/{id}/review` | `{ decision: approve\|reject, note? }` | alert | moderator |
| GET | `/api/v1/community/events` | — | events + going + seats_left | member |
| POST | `/api/v1/community/events` | `EventRequest` | event | verified host |
| POST | `/api/v1/community/events/{id}/toggle-going` | — | attendance | member; 422 if full |
| GET | `/api/v1/community/articles[/{id}]` | — | articles | public/member |
| POST | `/api/v1/community/articles/{id}/helpful` | — | count | member |
| POST/PUT | `/api/v1/admin/community/articles[/{id}]` | `ArticleRequest { …, reviewed_by_doctor_id }` | article | admin |

## 7. Backend responsibilities (not visible on screen)
- Alert approval → event `HealthAlertApproved` → job `NotifyAreaMembers` (push; SMS only for `high`) to members whose profile area matches; feed pin for 48 h.
- Scheduler `alerts:expire` daily; `events:remind` daily 18:00 for next-day events (SMS "আগামীকাল … — নাম লেখা আছে"); `articles:review-due` monthly (stale reviews → admin list).
- Moderation queue shows pending alerts with source details.
- Audit: alert decisions, article publish/review changes, event creation by orgs.

## 8. Integrations with other modules
- Safety centre (fake-med alerts), Demand map (active alerts per area), Moderation, Find (event organisers link to directory), Doctors (reviewers), Notifications.

## 9. Edge cases
- Duplicate alerts for the same area/topic → moderator merges (keep one, link sources).
- Event cancelled → notify attendees; status `cancelled`.
- Reviewer doctor loses verification → article flagged "পুনরায় যাচাই দরকার".

## 10. Open questions
- Should approved alerts be pushed to the area's pharmacies/doctors too (e.g. dengue → NS1 stock)?
- Official sources (DGHS) integration vs community reports.
- Paid events/webinars allowed?

## 11. Prototype reference
`src/portals/community/Help.jsx` (`Alerts`, `Events`, `Articles`, `ArticlePage`, `Reviewer`, `LEVEL`, `canHost`); actions `com_submitAlert`, `com_reviewAlert`, `com_eventGo`, `com_addEvent`, `com_articleHelpful`; seeds `com_alerts` AL-1 (approved dengue Mirpur), AL-2 (pending Pallabi), `com_events` EV-1…4, `com_articles` AR-1…4.
