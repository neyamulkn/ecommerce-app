# খুঁজুন — Find doctors, pharmacies, hospitals (recommend vs rating vs verified visit)
**Portal:** Community · **Menu:** খুঁজুন (bottom tab 3) · **Routes:** `/community/find?tab=doctors|pharmacies|hospitals&q=&area=` · **Who:** any member (read); members recommend; patients with a real visit add "যাচাইকৃত ভিজিট" · **Plan/add-on:** Free · **MVP phase:** 3

## 1. What it does
A community directory that **reads** the real records — doctors from the doctor module, pharmacies from the network, hospitals & clinics from the community-owned directory — and adds community signals. For each place it shows **three separate metrics, never mixed**: **Recommend count** (people who recommend, by area: "কোন এলাকা থেকে কত জন"), **star rating** (doctor's review rating / hospital reviews average), and **✓ যাচাইকৃত ভিজিট** (recommendations from people who really had an appointment or prescription with that doctor, including their family). Pharmacies show verified/listed status, delivery, stock-sharing level and area. Hospitals show type, departments with reviews. Every doctor card links to booking ("সিরিয়াল নিন" → patient app), every pharmacy to medicine search/order.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Tabs + search | ডাক্তার · ফার্মেসি · হাসপাতাল; search (Bangla/English/phonetic `searchItems`/`searchPlaces`); area filter | — |
| Doctor card | name, BMDC ✓, specialty, metrics row: Recommend N · ✓ যাচাইকৃত N · ★ rating (N রিভিউ) | open |
| Doctor DetailDrawer | badges (✓ BMDC … যাচাইকৃত, অভিজ্ঞতা, ভাষা), metrics, AreaBars, recent recommendation notes, doctor's community answers (helpful counts), posts about this doctor | Recommend (FormPopover) · সিরিয়াল নিন |
| Recommend FormPopover | explains tier: "আপনার (বা পরিবারের) appointment/প্রেসক্রিপশন পাওয়া গেছে — এটি যাচাইকৃত ভিজিট হিসেবে গণনা হবে" or "… সাধারণ কমিউনিটি সুপারিশ"; optional short note | সুপারিশ করুন / তুলে নিন |
| Pharmacy list | যাচাইকৃত ফার্মেসি / তালিকাভুক্ত badge, distance, delivery, sharing text ("পরিমাণসহ স্টক দেখায়" / "আনুমানিক…" / "আছে/নেই…" / "স্টক শেয়ার করে না"), recommend count | ওষুধ খুঁজুন · কল · Recommend |
| Hospital list / drawer | type (হাসপাতাল / সরকারি হাসপাতাল / ডায়াগনস্টিক / ক্লিনিক), avg rating from reviews, departments, reviews (PostCard) | লিখুন রিভিউ (composer hospital_review) · Recommend |

## 3. User flows
1. Search "মেডিসিন মিরপুর" → Dr. Mahmudul: Recommend 6 · ✓ যাচাইকৃত 3 · ★ 4.7 (182).
2. Abdul Karim (had appointment AP-901) taps Recommend → popover says it counts as verified visit → adds note "জ্বর-গ্যাস্ট্রিকে দ্রুত ভালো হয়েছি" → `community_recommendations` row (area = his area).
3. A member without a visit recommends → counted in Recommend total but not in ✓.
4. Tap again → withdraw.
5. "সিরিয়াল নিন" → patient app doctor profile/booking.

## 4. Business rules
- **Recommend ≠ rating ≠ verified visit**: never compute one score from them; sorting options are explicit (most recommended / nearest / verified pharmacy first).
- One recommendation per person per target; cannot recommend yourself.
- Verified visit tier is **derived at read time** from appointments (status `done`) or issued prescriptions with that doctor for the recommender or their family — never stored as a flag. (Prototype counts any non-cancelled appointment, including future `confirmed` ones — see Open questions.)
- Doctor directory shows only marketplace-listed (verified) doctors; providers appear only as community members with "Healthcare Provider", not in the doctor list.
- Pharmacy "যাচাইকৃত" = licence verified + live/connected on the network; unverified shops are "তালিকাভুক্ত" only.
- Area shown, never exact address of members; recommendation area = recommender's area at the time.
- Recommend taps on posts about a target (doctor_rec / pharmacy_rec posts) are counted separately (`post_recs`) and labelled.
- Hospital rating = average of live `hospital_review` posts' ratings; department breakdown from `dept`.
- No paid ranking, no "best doctor" label.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `community_recommendations` | `id`, `target_type enum(doctor,pharmacy,hospital)`, `target_id`, `by_actor_type/id`, `area`, `text`, `at` | unique `(target_type, target_id, by_actor_type, by_actor_id)`; soft delete on withdraw |
| `hospitals` | `id`, `name`, `name_bn`, `type`, `area`, `area_bn`, `address`, `phone`, `lat/lng`, `emergency bool`, `departments json`, `verified_by_admin` | community-owned directory (no hospital module yet) |
| `doctors`, `pharmacies` (network) | read-only | owners: doctor / pharmacy modules |
| `doctor_reviews` | `doctor_id`, `patient_id`, `appointment_id`, `rating`, `text` | if rating is collected post-visit (open question) |
| view `doctor_verified_visitors` | `doctor_id`, `patient_id` (incl. family via guardian) | from appointments done + issued Rx |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/community/directory/doctors?q=&area=&specialty=` | — | `DirectoryDoctorResource[] { doctor, rec_total, rec_verified, rating, reviews, areas[] }` | member |
| GET | `/api/v1/community/directory/doctors/{id}` | — | detail + recent notes + answers | member |
| GET | `/api/v1/community/directory/pharmacies?q=&area=` | — | pharmacies + verified + sharing level + rec_total | member |
| GET | `/api/v1/community/directory/hospitals?q=&area=` | — | hospitals + avg rating + departments | member |
| POST | `/api/v1/community/recommendations` | `{ target_type, target_id, text? }` | `{ rec, tier: verified\|community }` | member, not self |
| DELETE | `/api/v1/community/recommendations/{targetType}/{targetId}` | — | 204 | own |
| POST | `/api/v1/admin/community/hospitals` | `HospitalRequest` | hospital | admin |

## 7. Backend responsibilities (not visible on screen)
- `RecommendationStatsService` computes totals, verified subset (join to visitors view), area breakdown; cache 5 min per target, bust on rec create/withdraw and on appointment `done`.
- Search uses the shared search service (Bangla + phonetic + fuzzy).
- Abuse controls: rate-limit recommendations; detect clusters (same device/IP) → hold for review.
- Events: `RecommendationAdded` (target doctor/pharmacy notification "একজন আপনাকে সুপারিশ করেছেন"), reputation +1 for target posts.
- Audit: admin hospital edits.

## 8. Integrations with other modules
- Doctor module (profile, verified, rating), Pharmacy network (verified, sharing, delivery), Patient app (booking, medicine search), Feed (doctor_rec/pharmacy_rec/hospital_review posts), Reputation.

## 9. Edge cases
- Doctor loses verification → hidden from directory; recommendations kept.
- Recommender's appointment later cancelled → drops from ✓ automatically (derived).
- Hospital duplicates (Bangla/English names) → admin merge.

## 10. Open questions
- `hasVisited` in the prototype counts `confirmed` (not yet happened) appointments — should require `done` or an issued Rx.
- Where do doctor star ratings come from (post-consult rating by patients?) — prototype uses seeded `rating/reviews`.
- Hospital directory ownership: community vs a future hospital module.

## 10b. AI খুঁজুন + ম্যাপ (added 2026-11-13)
- One box for names AND everyday sentences ("মিরপুরে বাচ্চার জ্বর, আজ দেখাবো", "CBC আর সুগার বাসা থেকে, কম দামে", "ICU অ্যাম্বুলেন্স এখন"), plus 🎤 and tap-to-fill examples. `parseQuery` → { kind (doctor/lab/ambulance/hospital), specialty route, area, female, online, today, home, cheap, maxFee, tests, ambulanceKind } shown as **chips; ✕ removes a filter** (manual control, no form). Real build swaps the parser for an LLM returning the same shape.
- Results say **why** each is shown (specialty match, chamber in area, online, female, fee, today, verified-visit recommendations) and warn in amber when a soft wish isn't met ("আজ বসেন না — পরের সময় …", fee over limit). Hard filters only for what was clearly asked (specialty, female, online, area). No paid ranking; AI picks a specialty ROUTE, never "best doctor".
- Labs reuse the facility price lists (cheapest first, home collection); ambulances: free now → nearest; hospitals: same area → nearest.
- **তালিকা ↔ ম্যাপ** for any result set (doctor chambers, labs, ambulances, hospitals) using the shared NearbyMap; online-only doctors are listed but not pinned ("…টি অনলাইন — ম্যাপে নেই"). Places without coordinates get area centres (`lib/geo.js AREA_COORDS`, `placeGeo`).
- Doctors now carry `gender` (for "মহিলা ডাক্তার").

## 11. Prototype reference
*(AI search)* `src/lib/aiSearch.js` (`parseQuery`, `chipsOf`, `dropChip`, `rankDoctors`, `rankLabs`, `rankAmbulances`, `rankHospitals`, `AI_EXAMPLES`), `src/portals/community/AiFind.jsx` (`AiFind`, `VoiceButton`, `AiExamples`), `Find.jsx` (one box), `lib/geo.js` (`AREA_COORDS`, `placeGeo`), `mock/care.js` (doctor `gender`). Store KEY v22.

`src/portals/community/Find.jsx` (`AreaBars`, `RecommendSheet`, doctor/pharmacy/hospital tabs, `Metric`), `lib.js` (`recStats`, `hasVisited`, `who`), `src/lib/search.js`, `src/lib/names.js`; action `com_recommend`; seeds `recs` REC-1…22, `hospitals` (h_shishu, h_delta…), `doctors` rating/reviews.

- **২০২৬-১১-১৫:** `?q=` দিয়ে খুললে খোঁজার ঘরে শব্দগুলো আগে থেকেই বসানো থাকে (হোমের খোঁজা থেকে আসার পথ)।
