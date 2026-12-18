# রক্ত ও জরুরি সাহায্য — Blood requests, donor registry, emergency help
**Portal:** Community · **Menu:** side link "রক্ত ও জরুরি সাহায্য" · **Routes:** `/community/blood` · **Who:** any member (request, offer, register as donor); moderators (close abusive requests) · **Plan/add-on:** Free · **MVP phase:** 3

## 1. What it does
Fast blood help. A member posts a request (blood group, bags, hospital, area, needed by — ৬ ঘণ্টার মধ্যে / আজকের মধ্যে / আগামীকাল / ২ দিনের মধ্যে, reason, contact number). The system finds **matching donors** (compatible group, available, ≥ 90 days since last donation, same city first) and notifies them by SMS/push. Others tap **"আমি দিতে পারব"**; only the requester sees who offered and can call them; the requester marks "রক্ত পেয়েছি" (fulfilled) or বাতিল. Members register a **donor profile** (group, area, "এখন দিতে পারব"); the number is never public. Emergency numbers (999, 16263) are always one tap away. This is a community coordination tool, not a blood bank.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Blood page | open requests (urgent < 8 h highlighted red), closed requests dimmed, donor CTA | new request / donor profile |
| Request FormDrawer "রক্তের অনুরোধ" | group picker (8 groups), bags stepper, need-by select, hospital, area, contact ("সবাই আংশিক নম্বর দেখবে; যে ডোনার রাজি হবেন শুধু তিনি পুরো নম্বর পাবেন"), reason | "অনুরোধ প্রকাশ করুন" |
| Blood card | group badge, hospital, area, bags, time ago, "N ঘণ্টায় দরকার", offers count, matched donors count, author | আমি দিতে পারব / ১৬২৬৩ · (author) offers list with call, রক্ত পেয়েছি, বাতিল · মিলে যাওয়া ডোনার list |
| Donor FormDrawer "ডোনার প্রোফাইল" | group, area, available switch, note "শেষ দানের ৯০ দিন পর আবার মিলবে। আপনার নম্বর কখনো পাবলিক হয় না।" | save |

## 3. User flows
1. Shahnaz posts B+ ×2 at Delta Medical College Hospital, Mirpur 1, within 6 h, "সিজারিয়ান অপারেশন — মা ও শিশু", contact 01711-xxx-482 (masked publicly).
2. Server matches donors: compatible with B+ (B+, B−, O+, O−), available, last donation ≥ 90 days, Dhaka first → SMS/push "B+ রক্ত দরকার — ডেল্টা মেডিকেল, ৬ ঘণ্টার মধ্যে. দিতে পারলে অ্যাপে 'আমি দিতে পারব' চাপুন".
3. Arif taps "আমি দিতে পারব" → offer stored; requester gets push; Arif receives the full contact number privately ("অনুরোধকারী আপনার নম্বর পাবেন (শুধু তিনি)").
4. Requester calls Arif → "রক্ত পেয়েছি" → status `fulfilled`; donors' `last_donated` can be updated by the donor ("আজ দিয়েছি").
5. Need-by passes without fulfilment → auto `expired`, requester asked to repost.

## 4. Business rules
- Compatibility table (recipient → donor groups): A+ ← A+,A−,O+,O−; A− ← A−,O−; B+ ← B+,B−,O+,O−; B− ← B−,O−; AB+ ← all; AB− ← AB−,A−,B−,O−; O+ ← O+,O−; O− ← O−.
- Eligible donor: `available` and ≥ 90 days since last donation; ordering same city → eligible → exact group.
- Contact numbers: stored encrypted; shown masked (`01711-xxx-482`) to everyone; full number only to the requester (for offering donors) and to the offering donor (for the requester's number) — via a reveal endpoint, logged.
- Donor list visible on a request should show **first name/area only** (or nothing) to non-requesters (prototype shows full donor names to everyone — see Open questions).
- Cannot offer on own request; offer toggles (withdraw).
- No payments, no selling blood; any money/price mention → blocked-word rule (moderation).
- Rate-limit: max open requests per member (e.g. 2) to prevent spam; moderators can close requests.
- Emergency card (999, 16263) on every blood card; the community never replaces emergency services.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `blood_requests` | `id`, `author_actor_type/id`, `blood_group enum(A+,A-,B+,B-,AB+,AB-,O+,O-)`, `bags`, `hospital_id null`, `hospital_name`, `area`, `need_by`, `reason`, `contact_enc`, `contact_masked`, `status enum(open,fulfilled,closed,expired)`, `created_at` | index `(status, blood_group, area)` |
| `blood_offers` | `request_id`, `actor_type/id`, `at`, `withdrawn_at`, `contact_revealed_at` | unique `(request_id, actor)` |
| `blood_donors` | `id`, `actor_type/id null`, `name`, `blood_group`, `area`, `city`, `last_donated_on`, `available`, `phone_enc` | |
| `blood_notifications` | `request_id`, `donor_id`, `channel`, `sent_at` | dedupe |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/community/blood-requests?status=open&area=` | — | `BloodRequestResource[]` (masked contact, matched count) | member |
| POST | `/api/v1/community/blood-requests` | `BloodRequestRequest { blood_group, bags, hospital, area, need_by_minutes, reason?, contact }` | request + `{ notified: n }` | member (limit) |
| POST | `/api/v1/community/blood-requests/{id}/offer` | — | offer (toggle) | member, not author |
| GET | `/api/v1/community/blood-requests/{id}/offers` | — | offers with reveal | author |
| POST | `/api/v1/community/blood-requests/{id}/contact-reveal` | — | `{ phone }` | author or offering donor |
| POST | `/api/v1/community/blood-requests/{id}/status` | `{ status: fulfilled\|closed }` | request | author / moderator |
| GET/PUT | `/api/v1/community/donor-profile` | `{ blood_group, area, available, last_donated_on? }` | donor | member |

## 7. Backend responsibilities (not visible on screen)
- `DonorMatchingService` (pure, unit-tested compatibility + eligibility).
- On create: job `NotifyMatchingDonors` (queue `notifications`, high priority): eligible donors, same city first, cap (e.g. 50), SMS + push; dedupe per donor per request.
- Scheduler `blood:expire` every 15 min: `need_by` passed → `expired` + requester push.
- Events: `BloodRequestCreated`, `BloodOfferMade` (requester push "Arif দিতে রাজি"), `BloodRequestFulfilled` (thank donors; "Blood Hero" badge).
- Audit: contact reveals, moderator closures.
- Privacy: phone numbers encrypted; never in logs or analytics.

## 8. Integrations with other modules
- Reputation (Blood Hero badge, contribution count), Notifications/SMS, Find hospitals (hospital picker), Moderation (abuse).

## 9. Edge cases
- Donor offers on two requests at the same time → allowed; mark first fulfilled.
- Requester never closes → auto-expire.
- Rare group (O−) with zero eligible donors → show helplines and nearby blood banks (static list).

## 10. Open questions
- Prototype's matched-donor list shows donor names, areas and days since last donation to every viewer — limit to the requester?
- Should verified hospitals/blood banks post requests directly?
- SMS cost of donor notifications (platform-funded?).

## 11. Prototype reference
`src/portals/community/Help.jsx` (`Blood`, `BloodRequestSheet`, `DonorSheet`, `BloodCard`, `GroupPicker`), `lib.js` (`BLOOD_GROUPS`, `CAN_RECEIVE`, `matchDonors`); actions `com_bloodRequest`, `com_bloodOffer`, `com_bloodStatus`, `com_setDonor`; seeds `com_blood` BL-1 (B+ Delta), BL-2 (O− Rangpur), `com_donors` DN-1…10.
