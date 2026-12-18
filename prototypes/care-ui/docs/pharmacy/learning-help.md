# Help & Learning — সাহায্য ও শেখা (User guide + Courses)
**Portal:** Pharmacy · **Menu:** সাহায্য ও শেখা · **Routes:** `/pharmacy/learning` (segments: ব্যবহারের গাইড · কোর্স) · **Who:** all roles (`ALL`) · **Plan/add-on:** user guide / help = free for everyone; courses (lessons + quiz + certificate) = add-on `learning` · **MVP phase:** 2 (help guide + page tours), 3 (courses, quiz, certificates)

## 1. What it does
**ব্যবহারের গাইড:** short step-by-step cards for daily tasks in plain Bangla (ওষুধ বিক্রি, বাকিতে বিক্রি ও টাকা জমা, Rx কোড দিয়ে বিক্রি, ফেরত, পয়েন্ট দিয়ে ছাড়, পারচেজ, মাল বুঝে নেওয়া, মেয়াদ, স্টক গণনা, দিনশেষ, খরচ, হাজিরা, শিফট, বেতন, নতুন স্টাফ) with search, category chips, "শিখেছি ✓" progress and a deep link to the page. **কোর্স:** short courses for owner & staff (ওষুধের মূল ধারণা, OTC — কখন দেবেন কখন না, অ্যান্টিবায়োটিক সচেতনতা (AMR), স্টাফ POS ট্রেনিং): lessons (video/text) → 5-question quiz → certificate when score ≥ 4/5. Guided tours (`data-tour` steps) are started from help entries.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Segmented ব্যবহারের গাইড / কোর্স | Switch | — |
| Help: search box | "কী করতে চান? যেমন: বাকি, বেতন, ফেরত" | Filter |
| Help: category chips (`HELP_CATS`) | সব · কাউন্টার · স্টক ও কেনা · হিসাব · স্টাফ (with counts) + "N টির মধ্যে M টি শিখেছেন" | Filter |
| Help card → DetailDrawer | Steps, "পাতায় যান" link, tour start, শিখেছি toggle | Mark learned |
| Course grid | Course card: Bangla title, level (শুরু/জরুরি/স্টাফ), minutes, progress %, certificate badge | Open course |
| Course view | Lesson list (done ✓), lesson player, quiz lock until all lessons done | পরের পাঠ / কুইজ |
| Quiz | 5 MCQs, score, best score | Submit |
| Certificate | When best score ≥ 4 | Download/print (proposed) |

## 3. User flows
1. New cashier → সাহায্য ও শেখা → কাউন্টার → "ওষুধ বিক্রি করবেন কীভাবে" → reads 5 steps → "পাতায় যান" → POS tour → back → শিখেছি ✓.
2. Owner assigns "স্টাফ POS ট্রেনিং" (proposed) → staff completes 4 lessons → quiz 5/5 → certificate; owner sees progress per staff.
3. Without `learning` add-on → courses show locked with "অ্যাড-অন চালু করুন" (owner) — help stays free.

## 4. Business rules
- Help content is free for all roles and plans; show only cards relevant to the user's role/plan (e.g. hide salary for cashier) *(proposed; prototype shows all)*.
- Learned state and course progress are **per user** (prototype stores `wf_helpDone` and `pc_learning` once per shop).
- Course progress % = (lessons done + (best score ≥ 4 ? 1 : 0)) / (lessons + 1).
- Quiz unlocks after all lessons; store best score and last score; certificate at ≥ 4/5.
- Courses gated by add-on `learning` (prototype page badge says "প্রিমিয়াম সুবিধা" for the whole page and does not gate courses — inconsistent with the menu comment "Help is free; paid courses are the learning add-on").
- Help text must match the real flow and the glossary: e.g. return card says "নষ্ট হলে কোয়ারেন্টিনে" → use "বিক্রি বন্ধ"; day-close card says "কম/বেশি থাকলে কারণ লিখুন" but day close has no reason field yet.
- Content is managed centrally (Admin) and versioned; Bangla first, English optional.
- Clinical courses (OTC, AMR) are education only; no prescribing advice beyond OTC guidance approved by clinical review.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `help_topics` | id (`h-pos`…), category (`counter`/`stock`/`money`/`staff`), icon, title_bn, title_en, steps json, route, tour_key, roles json, plan, sort, version | platform content (Admin managed); prototype `HELP` const |
| `help_progress` | user_id, pharmacy_id, help_topic_id, learned_at | `wf_helpDone` |
| `courses` | id (`concept`/`otc`/`abx`/`pos`), title, title_bn, level, minutes, color, addon (`learning`), published | `courses` const |
| `course_lessons` | id, course_id, sort, title, video_url, body | |
| `quiz_questions` | id, course_id, text, options json, correct_index | |
| `learning_progress` | user_id, pharmacy_id, course_id, lessons_done json, best_score, last_score, completed_at, certificate_no | `pc_learning` |
| `tours` | key (`care`, `pos` …), steps json (data-tour id, text) | UI tour registry |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/pharmacy/help?category=&q=` | — | topics + my learned flags | any |
| POST | `/api/v1/pharmacy/help/{id}/learned` | learned bool | state (`wf_helpToggle`) | self |
| GET | `/api/v1/pharmacy/courses` | — | courses + my progress | any (locked flag if no add-on) |
| GET | `/api/v1/pharmacy/courses/{id}` | — | lessons, quiz (without answers) | addon `learning` |
| POST | `/api/v1/pharmacy/courses/{id}/lessons/{idx}/done` | — | progress (`pcLessonDone`) | addon `learning` |
| POST | `/api/v1/pharmacy/courses/{id}/quiz` | answers[] | score, best, certificate? (`pcQuizScore`) — graded on server | addon `learning` |
| GET | `/api/v1/pharmacy/learning/team-progress` | — | per staff progress | MGMT |

## 7. Backend responsibilities (not visible on screen)
- Grade quizzes server-side (never send correct answers to the client).
- Certificate number generation + PDF (queue `default`).
- Content cache (platform-wide) with version; tenant can't edit.
- Events: `CourseCompleted` → notify owner (optional).
- Audit: none required (learning), except certificate issued.

## 8. Integrations with other modules
Every module (deep links + tours via `data-tour` ids), Staff (team progress), Settings (add-on `learning`), Admin (content management), Care Desk (tour `care`), Dashboard ("আজকের কাজ" could link help).

## 9. Edge cases
- Route in a help card locked by plan/role → show lock hint instead of a broken link.
- Course updated after a user finished → keep the old certificate; progress recalculated only for new lessons.
- Offline → help cards cached for reading.

## 10. Open questions
- Is the whole Learning page premium or only courses? (page badge vs menu comment).
- Can owners create their own shop-specific help/SOP cards?
- Certificates: any regulatory value (pharmacy training) or just internal?

## 11. Prototype reference
- Files: `src/portals/pharmacy/Learning.jsx` (`HelpCenter`, `HELP`, `HELP_CATS`, `CourseGrid`, `CourseView`, quiz).
- Data: `courses` (pharmacyCare.js: concept, otc, abx, pos with lessons + quiz).
- Actions: `wf_helpToggle` (workforce.js), `pcLessonDone`, `pcQuizScore` (pharmacyCare.js).
- State: `wf_helpDone`, `pc_learning { concept: {done:[0,1], score:null}, pos: {done:[0..3], score:5} }`.

## আপডেট ২০২৬-১১-১৫: AI-কে জিজ্ঞেস আর কোর্সের বাজার

- **প্রথম ট্যাব এখন "AI-কে জিজ্ঞেস"।**
  - ওষুধের তথ্য স্টাফের ভাষায় ([../cross/medicine-info.md](../cross/medicine-info.md))।
  - সাথে মিলে যাওয়া গাইড আর কোর্স।
- **কোর্স ট্যাবে আগের কোর্সের নিচে আরও দুটো অংশ:**
  - "আরও কোর্স": কেন্দ্রের বাজার থেকে। মালিক বা ম্যানেজার "স্টাফকে দিন" চাপতে পারেন।
  - "কোর্স করান": শিক্ষক হিসেবে আবেদন।
- **বিস্তারিত:** [../cross/learning-academy.md](../cross/learning-academy.md)।
