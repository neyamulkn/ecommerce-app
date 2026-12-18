# গ্রুপ ও Care Circle — Condition & local groups, private Care Circles
**Portal:** Community · **Menu:** গ্রুপ (bottom tab 4); Care Circle via side link · **Routes:** `/community/groups`, `/community/groups/:id`, `/community/circles`, `/community/circles/:id` · **Who:** groups — any member; Care Circle — invited members only (owner, patient, carers, family) · **Plan/add-on:** Free · **MVP phase:** 3

## 1. What it does
**Groups** are open spaces: condition circles (ডায়াবেটিস কেয়ার, হার্ট ও প্রেশার, শিশুর স্বাস্থ্য, নারীর স্বাস্থ্য, মানসিক সুস্থতা, প্রবীণদের যত্ন, পুষ্টি ও ফিটনেস) and local communities (মিরপুর, পল্লবী, রংপুর, চট্টগ্রাম, ঢাকা…) with join/leave and a group feed. **Care Circle** is a **private** family/caregiver space for one patient (max **10** members): invite by phone (SMS), roles (রোগী / দেখাশোনাকারী / পরিবার), a private chat thread (**the only private messaging in the community**), a shared to-do list (ওষুধ কেনা, ডাক্তার দেখানো, অন্য কাজ), a "ডাক্তারকে কী জিজ্ঞেস করবো" list, and — only if the patient (or their guardian) switches consent on — **read-only links** to the patient's prescriptions and appointments from the patient module (never copied).

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Groups list | condition / local sections, emoji, member count (base + joined), description | যোগ দিন / বের হন |
| Group page | hero with join button, group feed (posts with `group_id`), compose into group | post |
| Circles list | my circles (only where I am a joined member), intro "শুধু আপনি যাঁদের যোগ করবেন তাঁরাই দেখবেন", consent badges ("Rx দেখার অনুমতি আছে") | create (FormDrawer: name, emoji, patient = me / family member / someone without record, my role) |
| Circle page tabs | মেসেজ · কাজ · প্রশ্ন · সদস্য · অনুমতি | — |
| Chat | messages with name + time | send |
| To-dos | kind chip, due text, done by | add / done / delete |
| Questions | list for next doctor visit, "জিজ্ঞেস করা হয়েছে" toggle | add / toggle / delete |
| Members | role, masked phone, joined/invited; ActionMenu: role change, "যোগ দিয়েছেন (ডেমো)", remove (confirm) | invite (FormPopover: name, phone, role) |
| Consent (অনুমতি) | Switch Rx / Appointments (only patient or guardian can change), last change time; read-only lists of appointments and Rx when on | toggle |
| Leave | "সার্কেল ছেড়ে দিন" (confirm; owner cannot leave without handing over) | leave |

## 3. User flows
1. Nasrin creates "আব্বার যত্ন" 👴 for her father (pt5) → members: Nasrin (carer, owner), Abul Kashem (patient).
2. Invites brother Rashed (01712…) as family → SMS invite → he joins with OTP → status `joined`.
3. Rashed: "Bislol শেষ হয়ে আসছে, আমি শুক্রবার নিয়ে আসব" → adds to-do "Bislol 2.5 — ৩০টা কিনতে হবে, শুক্রবার".
4. Nasrin (guardian of pt5) turns on Rx + Appointments consent → members see read-only "Dr. Mahmudul — ভিডিও ফলো-আপ আজ রাত ৯:৪৫" and the Rx list with links.
5. Questions list "খালি পেটে সুগার ৮–৯ থাকছে — Comet-এর ডোজ কি বদলাতে হবে?" → during consult mark asked.
6. Join "ডায়াবেটিস কেয়ার" group → group posts appear in "ফলো" feed.

## 4. Business rules
- Circle size ≤ 10 (members incl. invited). Duplicate phone blocked.
- Only joined members can see anything in a circle; invited people see nothing until they join (OTP).
- Owner cannot be removed and cannot leave until ownership is transferred.
- **Consent**: only the patient (`patient_key`) or the patient's guardian on record can change Rx/appointment visibility; every change stored with who/when; default off.
- Circle shows Rx/appointments **by reference** (query at read time with consent check) — no copies; revoking consent hides immediately.
- Chat content is private: not screened publicly, but blocked words/phone spam rules still apply to prevent abuse; reported messages go to moderators with circle context (open question — see §10).
- No doctors or pharmacies as circle members by default (doctor talk → paid consult); a circle may link to booking.
- Groups: open join; posting in a group = normal post screening; local group membership doesn't reveal address.
- Group member count shown = seeded base + actual (prototype) → real build: actual count only.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `community_groups` | `id`, `kind enum(condition,local)`, `slug`, `name_bn`, `name_en`, `emoji`, `description`, `area_group null`, `active` | admin-managed |
| `group_members` | `group_id`, `actor_type/id`, `joined_at` | unique |
| `care_circles` | `id`, `name`, `emoji`, `patient_id null`, `patient_name`, `owner_actor_type/id`, `consent_rx bool`, `consent_appts bool`, `consent_changed_by`, `consent_changed_at`, `created_at` | private |
| `care_circle_members` | `id`, `circle_id`, `user_id null`, `actor_type/id null`, `name`, `phone_hash`, `phone_masked`, `role enum(patient,carer,family)`, `status enum(invited,joined,removed)`, `invited_by`, `joined_at` | unique `(circle_id, phone_hash)`; max 10 enforced in service |
| `care_circle_messages` | `circle_id`, `member_id`, `body`, `at`, `deleted_at` | encrypted at rest |
| `care_circle_todos` | `circle_id`, `text`, `kind enum(medicine,doctor,other)`, `due_text`, `done`, `done_by`, `created_by` | |
| `care_circle_questions` | `circle_id`, `text`, `asked bool`, `created_by` | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/community/groups` | — | groups + my membership | member |
| POST | `/api/v1/community/groups/{id}/toggle-join` | — | membership | member |
| GET | `/api/v1/community/groups/{id}/feed` | — | posts | member |
| GET/POST | `/api/v1/community/circles` | `{ name, emoji, patient_id?, patient_name, my_role }` | circle | member |
| GET | `/api/v1/community/circles/{id}` | — | circle (members, todos, questions, consent; Rx/appts if consent) | `CareCirclePolicy@view` (joined member) |
| POST | `/api/v1/community/circles/{id}/invites` | `{ name, phone, role }` | member (`invited`) | joined member (owner/carer?) |
| POST | `/api/v1/community/circle-invites/{token}/accept` | OTP | member (`joined`) | invitee |
| PATCH/DELETE | `/api/v1/community/circles/{id}/members/{memberId}` | `{ role }` | member | owner |
| POST | `/api/v1/community/circles/{id}/leave` | — | 204 | member (not owner) |
| GET/POST | `/api/v1/community/circles/{id}/messages` | `{ body }` | message | joined member |
| POST/PATCH/DELETE | `/api/v1/community/circles/{id}/todos[/{todoId}]` | `{ text, kind, due }` / toggle | todo | joined member |
| POST/PATCH/DELETE | `/api/v1/community/circles/{id}/questions[/{qId}]` | `{ text }` / toggle asked | question | joined member |
| PUT | `/api/v1/community/circles/{id}/consent` | `{ rx?: bool, appts?: bool }` | consent | patient or guardian only |

## 7. Backend responsibilities (not visible on screen)
- `CareCircleService` enforces size limit, duplicate phone, owner rules; invite SMS with signed token (expires 7 days); OTP on accept.
- Consent read path: `CircleHealthLinksService` queries prescriptions/appointments of `patient_id` only when consent flags are true and the viewer is a joined member; logs each view.
- Broadcast channel `circle.{id}` for chat; push to members (respect notification prefs).
- Events: `CircleMemberInvited` (SMS "Nasrin আপনাকে 'আব্বার যত্ন' Care Circle-এ যোগ করেছেন"), `CircleConsentChanged`, `CircleTodoAdded`.
- Audit: consent changes (legal), member add/remove, health-link views.
- Data: messages encrypted at rest; deleted on circle delete after 30 days.

## 8. Integrations with other modules
- Patient module (Rx, appointments, guardian links), Family (guardian determination), Notifications/SMS, Feed (group posts), Doctors booking (link from to-do "ডাক্তার দেখানো").

## 9. Edge cases
- Invited phone already belongs to a platform user → link to that user on accept.
- Patient dies / circle closed → owner archives; data retention policy.
- Patient (adult) revokes consent that the guardian gave → patient's choice wins.
- 11th invite → 422 "একটি সার্কেলে সর্বোচ্চ ১০ জন".

## 10. Open questions
- Who can invite (any member or owner/carer only)?
- Moderation of private circle chat (report flow, admin visibility) without breaking privacy.
- Prototype generates circle ids with the same `CC` prefix as Care Case ids (`nextId('CC')`) — use separate keys/tables (no collision in the real build).

## 11. Prototype reference
`src/portals/community/Groups.jsx` (`Groups`, `GroupPage`), `Circle.jsx` (`Circles`, `CirclePage`, `ROLES`, `TODO_KIND`); `src/mock/slices/community.js` (`groups`, `com_joinGroup`); `src/mock/slices/communityPlus.js` (`MAX_CIRCLE`, `circles` CC-1/CC-2, `cp_createCircle`, `cp_invite`, `cp_markJoined`, `cp_setRole`, `cp_removeMember`, `cp_leaveCircle`, `cp_sendChat`, `cp_addTodo`, `cp_toggleTodo`, `cp_removeTodo`, `cp_addQuestion`, `cp_toggleAsked`, `cp_removeQuestion`, `cp_setConsent`).
