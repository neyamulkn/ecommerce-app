# Facility portal — prices, bookings, reports, verified reviews, ambulance listing
**Portal:** Facility (new) · **Menu:** ড্যাশবোর্ড · বুকিং · সেবা ও দাম · রিভিউ · ফার্মেসির হিসাব · প্রোফাইল (menus per type) · **Routes:** `/facility`, `/facility/bookings|prices|reviews|statement|profile` · also `/community/find?tab=labs|ambulance`, `/patient/lab`, `/pharmacy/lab` · **Who:** facility owner / front desk; patients; pharmacy staff · **Plan/add-on:** free listing (paid features later) · **MVP phase:** 2

## 1. What it does
Real problem: patients don't know what a test costs or which lab is reliable; labs spend on touts and posters. The facility lists its **test prices** (picked from the master test list — type a price, nothing else), takes **bookings** from the patient app, a pharmacy counter or a doctor's prescription, moves each booking with **one button** (accept → sample → lab → report) and the report lands in the patient's Health Records and their doctor's view. Patients **compare prices** (cheapest first) and see **verified reviews**. Ambulances list their vehicle kinds, starting fare and "available now" and get **one-tap calls**; 999 is always first. Partner pharmacies get a fixed, disclosed booking fee per finished booking — never a % and never added to the patient's price; doctors get nothing per referral.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| ড্যাশবোর্ড (tests types) | "এখন যা করতে হবে" counts per step, this month's bookings, from pharmacies, rating (or "নতুন"), tests listed; nudge when < 6 prices | open step |
| ড্যাশবোর্ড (ambulance) | available now toggle, app calls, fare, rating, vehicle kinds | খালি / ব্যস্ত |
| বুকিং | chips per step; card: patient, tests, home/centre, date, source badge (রোগীর অ্যাপ / ফার্মেসি: name / প্রেসক্রিপশন), fasting; ONE next button + call | পরের ধাপ |
| সেবা ও দাম | master test list; price input (blank = "করি না"), "এলাকায় সবচেয়ে কম ৳X" hint; home collection on/off + fee | type price |
| রিভিউ | summary (avg + aspect bars after 5 reviews) + list; official reply (FormPopover) | জবাব দিন |
| ফার্মেসির হিসাব | per pharmacy: bookings, finished, fee owed this month | — |
| প্রোফাইল | names, phone, hours, area, licence (verified badge), pharmacy booking fee; ambulance: kinds + starting fare; demo switcher; "শীঘ্রই" types | edit (save on blur) |
| Find → টেস্টের দাম | tick tests → places doing all, cheapest first, home fee, rating; drawer with price lines, book, call, reviews | বুক করুন |
| Find → অ্যাম্বুলেন্স | 999 card, kind chips, list (free now → same city → cheaper), call (logged), "কেমন ছিল?" review after a call | কল করুন |
| Patient → ল্যাব টেস্ট | prices "৳X থেকে"; compare step lists every place with total; "রিভিউ দিন" on finished bookings | বুক করুন |

## 3. User flows
1. Popular's front desk sets CBC ৳২৮০ → Find "টেস্টের দাম" shows Popular first ("সবচেয়ে কম") instantly.
2. Shifa Pharmacy books FBS + HbA1c for Moriom (home) → Popular's inbox: badge "ফার্মেসি: Shifa Pharmacy" → গ্রহণ → নমুনা নেওয়া হলো → ল্যাবে পাঠানো হলো → রিপোর্ট দিন → report in Moriom's records; Shifa's dashboard "ওষুধের বাইরে আয়" counts the fee; Popular's statement shows it owed.
3. Nasrin opens "আমার বুকিং" → finished LB-12 → "রিভিউ দিন": 5★ + 4 হ্যাঁ/না → can't review the same booking again.
4. At night a family opens Find → অ্যাম্বুলেন্স → ICU chip → "কল করুন" (call logged) → later "কেমন ছিল?" review (সময়মতো, যে ভাড়া বলেছিল তাই নিয়েছে…).

## 4. Business rules
- Only verified, active facilities of a `ready` type appear to patients. Price null = test not offered; a place appears in comparison only if it does ALL picked tests; home only if every test allows it AND the facility collects at home.
- Reviews: one per finished booking (status `ready`) or logged ambulance call; stars + 4 yes/no aspects (+ optional text); average and aspect bars hidden until **5** reviews ("নতুন"); facility may reply, never edit/delete; no incentives for reviews; suspicious bursts → moderator (backend).
- Doctors are NOT star-rated publicly (recommend + verified visit only — see community docs).
- Pharmacy fee: fixed per facility (`pharmacyFee`), counted for finished bookings, settled monthly; shown to the patient as "রোগীর দাম বাড়ে না". No per-patient payment to doctors or agents (agents are rewarded for onboarding a facility, once).
- Ambulance list order: available now → same city → lower starting fare; fare is "থেকে" (starting), confirmed on the phone.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `facilities` | `id`, `type enum(lab,diagnostic,clinic,hospital,ambulance)`, `name`, `name_bn`, `area`, `phone`, `hours`, `licence_no`, `verified_at`, `active`, `home_collection`, `home_fee`, `pharmacy_fee`, `fleet json`, `fare`, `available` | one table, type-driven |
| `facility_prices` | `facility_id`, `test_code`, `price`, `updated_at` | unique `(facility_id, test_code)`; history table for audits |
| `lab_tests` (master) | `code`, `name`, `home_ok`, `fasting`, `tat` | admin |
| `lab_bookings` | + `lab_id → facilities.id`, `booked_by_pharmacy_id`, `from_rx_id` | shared with patient & pharmacy |
| `facility_reviews` | `id`, `facility_id`, `booking_id` / `call_id` (unique), `patient_id`, `stars`, `answers json`, `text`, `reply_text`, `reply_at`, `status` | one per booking/call |
| `facility_calls` | `id`, `facility_id`, `user_id`, `created_at` | enables ambulance reviews |
| `facility_members` | `facility_id`, `user_id`, `role (owner, front_desk)` | portal access |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/facilities?type=&area=` | — | list (public fields + rating summary) | public |
| GET | `/api/v1/labs/compare?tests=CBC,FBS&home=1` | — | options cheapest first | public |
| PUT | `/api/v1/facility/prices/{code}` | `{ price\|null }` | price | facility member |
| PATCH | `/api/v1/facility/profile` | profile fields | facility | facility owner |
| GET | `/api/v1/facility/bookings?status=` | — | bookings | facility member |
| POST | `/api/v1/facility/bookings/{id}/advance` | — | booking (next status) | facility member |
| POST | `/api/v1/facility/bookings/{id}/report` | file(s) | report | facility member |
| POST | `/api/v1/facility-reviews` | `{ booking_id\|call_id, stars, answers, text }` | review | the patient |
| POST | `/api/v1/facility-reviews/{id}/reply` | `{ text }` | review | facility owner |
| POST | `/api/v1/facilities/{id}/calls` | — | call id | user |

## 7. Backend responsibilities (not visible on screen)
- Licence verification queue (admin) before a facility is listed; re-verify on licence change.
- Report upload → patient record + notify patient (SMS) and linked doctor; booking SLA reminders to the facility.
- Monthly pharmacy-fee statement + settlement job.
- Review integrity: one per booking/call, burst detection, moderation, reply audit.
- Price audit history; stale-price nudge (not updated in 90 days).

## 8. Integrations with other modules
Patient app (lab booking, records, reviews), Pharmacy (counter lab booking, extra income), Doctor (Rx tests → booking, reports), Community Find (prices, ambulance, search), Admin (verification, master tests), Partner (facility onboarding reward), Identity (facility members).

## 9. Edge cases
- Facility removes a test that has open bookings → bookings stay; new comparisons exclude it.
- Price changed after booking → booking keeps its booked total.
- Ambulance marked busy but called anyway → call still logged.
- Patient cancels → no fee, no review.

## 10. Open questions
- Paid features for facilities (featured listing marked "বিজ্ঞাপন", analytics) — after the pilot.
- Clinic / hospital: which estimates are honest enough to publish (cabin per night, normal delivery package)?
- Ambulance in-app booking with tracking — needs real fleet partners.
- Government price-display rules for diagnostics — confirm with a lawyer.

## 11. Prototype reference
`src/lib/facilities.js` (`FACILITY_TYPES`, `hasFeature`, `labOptions`, `fromPrice`, `priceAt`, `reviewStats`, `canReview`, `REVIEW_ASPECTS`, `AMBULANCE_KINDS`, `MIN_REVIEWS`), `src/mock/slices/facility.js` (`fc_facilities`, `fc_reviews`, `fc_current`, `fc_calls`; actions `fc_setCurrent`, `fc_update`, `fc_setPrice`, `fc_review`, `fc_reply`, `fc_logCall`), `src/portals/facility/*` (routes with type-driven menu, Dashboard, Bookings `NEXT_STEP`, Prices, Reviews, Statement, Profile), `src/ui/FacilityReviews.jsx` (`ReviewSummary`, `ReviewList`, `ReviewButton`), `src/portals/community/FindCare.jsx` (`LabPrices`, `Ambulances`), `patient/Lab.jsx` + `pharmacy/LabBooking.jsx` (compare from real prices), `patient.js pat_advanceLab` (facility name on reports), `PortalHome.jsx`. Store KEY v21.
