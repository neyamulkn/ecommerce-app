# ডেমো ট্যুর / Guided demo tours
**Portal:** Public + all portals (overlay) · **Menu:** role page "২ মিনিটে দেখে নিন", `/tour` chooser · **Routes:** `/tour`, `/tour/results` (unlinked) · **Who:** prospects, field testers, partners demoing · **Plan/add-on:** — · **MVP phase:** prototype / field-test tool (keep for sales demos in the real build: phase 2)

## 1. What it does
Step-by-step guided demos as plain data: each step opens a route, signs in the right demo user, spotlights an element (`data-tour` ids), tells the tester what to do, and checks whether it was done ("হয়েছে ✓") by comparing store state since the tour started. At the end the tester gives feedback (saved locally) and `/tour/results` lists all feedback with "Copy as text". Tours: **owner** (ফার্মেসি মালিক, ~10 min: sell, buy, collect বাকি, expiry, out of stock, day close, profit), **cashier**, **care** (কেয়ার ডেস্ক — ফার্মাসিস্ট: fever patient → questions → OTC → POS; case → online doctor → Rx back → POS), **doctor**, **patient** (রোগী / পরিবার), **supplier**.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| `/tour` TourChooser | list of tours: title, who, minutes, intro | start |
| TourHost overlay | step card (title, body, task), spotlight ring/dim, progress, "পরের ধাপ", "এই ধাপের পাতায় ফিরুন" | next / skip |
| Feedback phase | rating + comments | save |
| `/tour/results` | saved feedback list | "Copy as text" |
| TourPromo | entry card on pages | start |

## 3. User flows
1. Role page → tour `owner` → `start` logs out → step 1 `/for/pharmacy` → … login step spotlights demo user button → OTP → POS step checks a sale of Napa ≥ N base units after `since` → done tick.
2. Tester finishes → feedback → stored → coordinator copies results.

## 4. Business rules
- Tour/step ids are stable (field-test guide prints them).
- Steps never change real data in production: in the real build tours run only against a **demo tenant** (seeded, resettable) — never a customer's tenant.
- Tour progress in `sessionStorage` (`care-ui-tour`) so a reload continues; feedback in `localStorage` (`care-ui-tour-feedback`).
- Simple mode is turned off during tours (`care-ui-simple = 0`) so spotlight targets exist.

## 5. Data (tables & key columns)
Prototype: client-only. Real build (optional): `demo_tenants` (id, seed_version, reset_at), `tour_feedback` (tour_id, step_reached, rating, text, device, at) if collected server-side.

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| POST | `/api/v1/demo/session` | `{ role }` | token for the demo tenant user | public (rate limited) |
| POST | `/api/v1/demo/reset` | — | 204 | demo tenant only |
| POST | `/api/v1/tour-feedback` | `{ tour_id, rating, text, steps_done }` | 201 | public |

## 7. Backend responsibilities (not visible on screen)
- Demo tenant reset job nightly (`DemoTenantResetJob` 04:00) from seed; isolate demo SMS (never send real SMS — log only).
- Rate limit demo sessions.

## 8. Integrations with other modules
Role pages, login (demo users), POS, care desk, doctor/patient/supplier portals, `data-tour` attributes across screens.

## 9. Edge cases
- Target element hidden on phone → first visible selector in the priority list; else no spotlight.
- Tester navigates away → "go back to this step's page" link.

## 10. Open questions
- Keep tours in production for sales/partners, or prototype-only?

## 11. Prototype reference
`src/tour/scripts.js` (`TOURS`, `tourById`, `TOUR_FOR_ROLE`, helpers `asRole`, `asDoctor`, `community`, `loginTargets`, POS targets), `src/tour/Tour.jsx` (`TourHost`, `TourChooser`, `TourResults`, `TourPromo`, `RUN_KEY`, `FEEDBACK_KEY`), `src/main.jsx` (routes `/tour`, `/tour/results`).

## ১২. সব ট্যুর যাচাই (২০২৬-১১-১৫)

৬টা ট্যুরের মোট ৪৮টা ধাপ আসল ট্যুর-চালক দিয়ে ধাপে ধাপে চালানো হয়েছে।

| ট্যুর | ধাপ | পাতা খোলে | আলো করে দেখানোর জিনিস পাওয়া গেছে |
|---|---|---|---|
| owner | ১২ | সব | ১১ (রসিদ আসে বিক্রির পরে) |
| cashier | ৬ | সব | সব |
| care | ১০ | সব | ৯ (ডাক্তারের দিক আসে বুকিংয়ের পরে) |
| doctor | ৭ | সব | সব (হোম ধাপে টার্গেট নেই) |
| patient | ৯ | সব | ৮ (বিভাগের ডাক্তার আসে AI প্রশ্ন শেষে; হাতে চালিয়ে দেখা হয়েছে, শিশু থেকে Dr. Nusrat Jahan থেকে বুকিং শিট পর্যন্ত ঠিক আছে) |
| supplier | ৪ | সব | সব (প্রোফাইল দাবির বক্স খোলা থাকলে ট্যুর কার্ড ছোট হয়ে থাকে, নকশা অনুযায়ী) |

**ট্যুরের লেখা যাচাই:** লেখায় “...” চিহ্নের ভেতরে যত বোতামের নাম আছে, সব অ্যাপের কোডে মিলিয়ে দেখা হয়েছে। শুধু "2 দিন" কোডে হুবহু নেই, কারণ ওটা দিনের সংখ্যা থেকে তৈরি হয়।

**যা ঠিক করা হয়েছে:**
- **care/cr-book:** লেখা পুরোনো ছিল ("ফি দেখুন → POS-এ টাকা নিন")। এখন এখনকার বুকিং পাতার মতো: "পরের ধাপ — টাকা" → "৳… ক্যাশ নিলাম — বুক করুন" → "ঠিক আছে"। টাকা ডাক্তার ফি খাতায় ওঠে।
- **owner:** অ্যাপের ভেতর থেকে শুরু করলে প্রথম ধাপ লগইনে চলে যেত। এখন `start()` আগে প্রথম ধাপের পাতা খোলে, পাতা সত্যিই বদলানো পর্যন্ত অপেক্ষা করে, তারপর লগআউট করে (Tour.jsx)।

**আবার যাচাই করার পদ্ধতি:**
- ব্রাউজারে ট্যুর চালানো: dev server খোলা অবস্থায় console-এ `await import('/src/tour/scripts.js')` দিয়ে ধাপ পড়ুন, `care-tour` ইভেন্ট দিয়ে ট্যুর শুরু করুন, তারপর প্রতিটা ধাপে "পরের ধাপ" চাপুন।
- লেখা যাচাই: node-এ `scripts.js` বান্ডল করে প্রতিটা “নাম” src-এ খুঁজুন।

## ১৩. একই WiFi-তে ফোনে খোলা আর মাঠের টেস্টের প্রস্তুতি (২০২৬-১১-১৫)

**"ফোনে খুলুন" কার্ড** (`/tour` পাতার নিচে, `TourChooser` → `PhoneLinkCard`, `data-tour="tour-phone-link"`):
- **কীভাবে চলে:**
  1. ল্যাপটপে `npm run dev` চালান। এতে `vite --host` চলে, আর নিচে **Network:** ঠিকানা দেখায়।
  2. সেই ঠিকানা কার্ডের ঘরে বসান। বসানো ঠিকানা মনে থাকে (localStorage `care-ui-lan-url`)।
  3. কার্ডে `<ঠিকানা>/#/tour`-এর QR তৈরি হয়। ফোনের ক্যামেরায় স্ক্যান করলেই ট্যুর খোলে।
- **ফোনে পাতাটা খোলা থাকলে** (localhost নয়) ঠিকানা নিজে থেকেই বসে যায়।
- **localhost বসালে** সতর্কতা দেখায়, কারণ ফোন থেকে localhost খোলে না।
- **কার্ডে ৩টা সাহায্যের লাইন আছে:** একই WiFi-তে থাকতে হবে; ক্যামেরা দিয়ে স্ক্যান করতে হবে; না খুললে Windows Firewall-এ Node.js-কে "Private network"-এ অনুমতি দিতে হবে।

**আসল QR encoder** (`src/lib/qr.js`, `qrMatrix(text)`):
- byte mode, ভুল শোধরানোর স্তর L, সংস্করণ ১–১০ (প্রায় ২৭০ অক্ষর পর্যন্ত)। কোনো বাইরের লাইব্রেরি লাগে না।
- `doctor/lib.js`-এর `qrCells` শুধু QR-এর মতো দেখতে একটা নকশা আঁকে, ফোনে স্ক্যান হয় না। তাই ওটা ব্যবহার করা হয়নি।
- যাচাই করা হয়েছে আলাদা লাইব্রেরি jsQR দিয়ে: ৫টা নমুনা (v2, v4 আর v7 সংস্করণের) সবগুলো ঠিকভাবে পড়েছে।

**মাঠের টেস্টের সংযোজন** (`docs/field-test-v3-additions.html`):
- **অংশ ১:** QR কার্ডের কথা, আর নতুন সরাসরি লিংক (রোগীর AI চ্যাট আর সব "শেখা" পাতা)।
- **অংশ ৮:** ১৫/১১-এ যোগ হওয়া ৬টা ব্লক (ঘ১–ঘ৬)। প্রতিটায় কাজ, কী লক্ষ্য করবেন, আর "কতটা সহজ ১–৫"। সাথে সারাংশ শিটের নতুন সারি।
- **অংশ ৯:** টেস্টের দিনের এক পাতার চেকলিস্ট:
  - আগের দিন: চার্জ, WiFi বা হটস্পট, `npm run dev`, QR পরীক্ষা, Chrome, প্রিন্ট।
  - প্রতিটা মানুষের আগে: "নতুন করে শুরু"।
  - দিনের শেষে: `/#/tour/results` → "Copy as text", প্রতিটা ফোনেও।
- মূল গাইড (সংস্করণ ২, Downloads-এ) বদলানো হয়নি।

**মালিকের সিদ্ধান্ত (১৫/১১):** মাঠের টেস্ট এখন হচ্ছে না। সব পোর্টালের UI শেষ হলে সরাসরি লাইভে তোলা হবে, তার আগে অনলাইনে প্রকাশের অনুমতি মালিক দেবেন। এই প্রস্তুতি তখনকার জন্য তৈরি রাখা হলো।
