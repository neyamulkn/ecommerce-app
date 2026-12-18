# প্রশ্নোত্তর — Q&A, answers, accepted & verified-doctor answers, follow-ups, updates
**Portal:** Community · **Menu:** প্রশ্নোত্তর (bottom tab 2) · **Routes:** `/community/qa`, answers on `/community/post/:id` · **Who:** any member asks/answers; verified doctors get the Verified Doctor answer badge; asker accepts · **Plan/add-on:** Free · **MVP phase:** 3

## 1. What it does
Health questions (type `question` and `med_discussion`) with filters **সব প্রশ্ন · উত্তর বাকি · ডাক্তারের উত্তর · আমার প্রশ্ন**. Ask openly or "নাম গোপন রেখে" for sensitive topics. Answers are ranked: the asker's **accepted** answer ("প্রশ্নকারীর কাজে লেগেছে" / "কাজের উত্তর"), then **Verified Doctor** answers (badge + "সাধারণ তথ্য, প্রেসক্রিপশন নয়" + "এই ডাক্তার দেখান" → patient booking), then by Helpful. Readers can ask a **follow-up question under an answer**; the answerer replies there. An answer's author can **update** it ("আপডেট করা হয়েছে" + date, old text kept). A duplicate hint ("এই প্রশ্নটা কি আগে হয়েছে?") appears while typing a question.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| QA hero | "স্বাস্থ্য নিয়ে যেকোনো প্রশ্ন করুন" | প্রশ্ন করুন · নাম গোপন রেখে |
| Chips | counts per filter | filter |
| QuestionRow | title, asker (or নাম গোপন), area, reply count, doctor-answered mark | open |
| Answer card | badges (accepted / Verified Doctor / updated), author line (doctor: specialty · degrees), body, Helpful, "এতে কাজ হয়েছে" (asker only), follow-ups thread, "আপডেট" (author, FormPopover with history), report | act |
| Doctor CTA strip | "সাধারণ তথ্য, প্রেসক্রিপশন নয়" + "এই ডাক্তার দেখান" | open booking |
| Follow-up box | "উত্তরের নিচে প্রশ্ন" | পাঠান |
| Accept hint | "যে উত্তরে কাজ হয়েছে সেটা চিহ্নিত করুন" (asker, when community answers exist and none accepted) | — |

## 3. User flows
1. Salma asks "৭ বছরের বাচ্চার ১০২° জ্বর — কখন হাসপাতালে নেব?" → live (screening OK).
2. Dr. Nusrat (verified) answers with danger signs; Salma taps "এতে কাজ হয়েছে" → accepted (one per question; tapping again un-accepts).
3. Salma asks a follow-up under that answer; Dr. Nusrat replies in the thread → both get notifications.
4. Dr. Nusrat updates the answer → history row saved, followers + asker notified "একটি উত্তর আপডেট হয়েছে".
5. Reader taps "এই ডাক্তার দেখান" → `/patient/doctors` profile → booking (paid consult) — the community never hosts private doctor chat.

## 4. Business rules
- Only the asker can accept; only one accepted answer per question.
- Verified Doctor badge = doctor actor with `verified_at` (BMDC). Providers show "Healthcare Provider", pharmacies "Verified Pharmacy" — neither gets the doctor badge. ("ডাক্তারের উত্তর" filter must use the verified flag; prototype uses only `kind`.)
- Doctor answers always render the disclaimer; doctors are told in the reply bar "সাধারণ তথ্য দিন, প্রেসক্রিপশন নয়". Prescribing for a named person in public is a moderation reason.
- Screening applies to answers, follow-ups and updates (held answers create a report with `held_text`; updates that would be held are refused).
- Cannot Helpful own answer; Helpful toggles.
- Follow-ups: max depth 1 (thread under an answer), banned/suspended users blocked.
- Updating keeps `reply_revisions`; moderators see all versions.
- "উত্তর বাকি" = questions with zero replies; admin pulse tracks unanswered count and average first-answer time.
- Questions with emergency words show the emergency card on top (999 / 16263) before any answers.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `post_replies` | `id`, `post_id`, `author_type/id`, `body`, `accepted bool`, `source`, `flags json`, `edited_at`, `status enum(live,removed)` | partial unique: one accepted per post (enforce in service) |
| `reply_helpfuls` | `reply_id`, `actor_type/id` | unique |
| `reply_revisions` | `reply_id`, `body`, `at` | append on update |
| `reply_follow_ups` | `id`, `reply_id`, `author_type/id`, `body`, `at`, `status` | |
| `moderation_reports` | `reply_id`, `held_text` | held answers |
| `community_posts` | questions (type question / med_discussion) | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/community/questions?filter=all\|open\|doctor\|mine` | — | `QuestionRowResource[]` | member |
| POST | `/api/v1/community/posts/{id}/replies` | `{ body, reply_to? , source? }` | reply or `{ held: true }` | member (not banned/suspended) |
| PATCH | `/api/v1/community/replies/{id}` | `{ body }` | reply (+ revision) | reply author |
| POST | `/api/v1/community/replies/{id}/helpful` | — | count | member, not own |
| POST | `/api/v1/community/replies/{id}/accept` | — | post replies | asker only |
| POST | `/api/v1/community/replies/{id}/follow-ups` | `{ body }` | follow-up | member |
| POST | `/api/v1/community/replies/{id}/report` | `{ reason, note }` | report | member |

## 7. Backend responsibilities (not visible on screen)
- `ReplyService` runs `CommunityScreeningService`; held → no reply row, report with text; else reply + notifications to post followers + asker (except the replier).
- `AcceptService` transaction: clear other accepted flags, set this one (toggle), reputation recalculation event.
- Notifications: `ReplyCreated`, `ReplyUpdated`, `FollowUpCreated` → `community_notifications` (+ push if enabled).
- Metrics job (daily) for admin pulse: unanswered questions, average first-answer minutes.
- Audit: accept/unaccept, updates (revisions), moderator removals.

## 8. Integrations with other modules
- Feed/post detail (shared components), Doctor profiles & booking ("এই ডাক্তার দেখান"), Reputation (accepted ×10, helpful ×2), Moderation.

## 9. Edge cases
- Asker is anonymous → accept still works (server knows the author).
- Accepted answer later removed by a moderator → question returns to "no accepted".
- Doctor loses verification → existing answers lose the badge on render (computed, not stored).
- Facebook-sourced replies cannot be accepted (open question).

## 10. Open questions
- Should a doctor answer on a question automatically offer a paid consult with *that* doctor only, or any doctor of that specialty?
- SLA nudges: notify verified doctors of unanswered questions in their specialty?
- Can Facebook comments be accepted answers?

## 11. Prototype reference
`src/portals/community/Feed.jsx` (`QA`, `QuestionRow`), `PostDetail.jsx` (answer ranking, `com_followUp`, update FormPopover, doctor CTA), `lib.js` (`who`, `similarPosts`); actions `com_reply`, `com_replyHelpful`, `com_accept`, `com_updateReply`, `com_followUp`, `com_report`; seeds CP-104 (anon gynae question, accepted doctor answer), CP-109 (Seclo vs Sergel), CP-110 (updated answer + follow-ups FU-1/2); tours `qa-ask`, `qa-list`.
