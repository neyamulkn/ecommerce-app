# Core project-এর জিনিস আবার ব্যবহার — অনুমতি, ভাষা, টাকা, তারিখ

> **অবস্থা:** মালিকের নিয়ম (২০২৬-১১-১৬): "multi lang-ও core-এর একই system … `/admin/languages` … AuthContext, currencyFormat, adminDateTimeFormat, frontendDateTimeFormat — এখনই ব্যবহার করো, copy করো, পুরো project reuse করো"। প্রোটোটাইপে শুরু করা হয়েছে (নিচে)।
> **লক্ষ্য:** আসল বিল্ডে পাতা নতুন করে লিখতে না হয় — শুধু কয়েকটা "stand-in" ফাইল মুছে core-এর আসলটা বসবে।
> সাথের doc: [ui-by-permission.md](ui-by-permission.md) (অনুমতি — `useCan`)।

## ১. কী কপি হয়েছে, কী "stand-in"
**হুবহু কপি** (`src/core/` — core-এর `resources/js/`-এর একই ফোল্ডার, একটা অক্ষরও বদলানো নয়; vite-এ `@` → `src/core`, তাই তাদের নিজের import চলে):
| core ফাইল | প্রোটোটাইপে |
|---|---|
| `shared/utils/currencyFormat.js` (+ `backend/utils/currencyFormat.js`) | `src/core/shared/utils/…`, `src/core/backend/utils/…` |
| `shared/utils/dateTimeFormat.js`, `backend/utils/adminDateTimeFormat.js`, `frontend/utils/frontendDateTimeFormat.js` | `src/core/…` |
| `shared/utils/translationHelpers.js` (key-র নিয়ম) | `src/core/shared/utils/…` |

**Stand-in** (core-এর জিনিসগুলোর সার্ভার / API লাগে — প্রোটোটাইপে সার্ভার নেই, তাই একই আকারের ছোট ফাইল; আসল বিল্ডে **মুছে core-এরটা**):
| core | stand-in | কী দেয় |
|---|---|---|
| `contexts/AuthContext.jsx` (`GET /user`) | `src/lib/auth.js` | `useAuth().user` — `is_super_admin`, `permission_keys` |
| `hooks/useCan.js`, `components/auth/Can.jsx` | `src/lib/useCan.js`, `src/ui/Can.jsx` (core-এর হুবহু, শুধু `useAuth`-এর import আলাদা) | `can('key')`, `<Can permission>` |
| `contexts/SettingsContext` → localStorage `siteSettings` | `src/lib/siteSettings.js` | NKPharmix-এর সেটিং: ৳ BDT (সামনে, দশমিক ০), `d/m/Y`, `h:i A`, Asia/Dhaka, ডিফল্ট ভাষা `bn` |
| `contexts/BackendTranslationContext.jsx` → `useTranslate()` | `src/core/backend/contexts/BackendTranslationContext.jsx` (একই নাম, একই import লাইন) + `src/lang/<group>/<locale>.json` | `t('Collect due')` → "বাকি আদায়"; shared + চালু পোর্টালের group (§৭) |

**যা এখন core দিয়ে চলে:**
- টাকার চিহ্ন আর কোন দিকে বসবে → core-এর `resolveCurrencyFormat()` (সেটিং বদলালে সব পাতা বদলায়)। `lib/format.js`-এর `taka()` / `fmtMoney()` ভেতরে এটা ব্যবহার করে — **পাতার কোড একটুও বদলায়নি**, দেখতেও একই ("৳২,২৫৭" / "৳2,257")।
- ভাষা: হোমের বোতামের সারি (বিক্রি, বাকি আদায়, খরচ, আয়, নেই — লিখে রাখি) এখন `t('Sell')` … — বাংলায় বাংলা, ইংরেজিতে ইংরেজি, দেখা হয়েছে।

## ২. নতুন কোডের নিয়ম (এখন থেকে)
- **লেখা:** `import { useTranslate } from '@backend/contexts/BackendTranslationContext'; const t = useTranslate(); t('Collect due')` — core-এর হুবহু import লাইন। key = ইংরেজি বাক্য (core-এর নিয়মে `collect_due`)। লেখা যায় `src/lang/<পোর্টাল>/bn.json` **আর** `en.json`-এ (দুটোই — নইলে ইংরেজিতে core "Collect Due" দেখায়)। ২+ পোর্টালে লাগলে `src/lang/shared/`-এ। `t()`-এর ভেতরে কখনো বাংলা নয় (`t('বিক্রি')` → key খালি)। পুরোনো `L('বাংলা', 'English')` চলতে থাকবে; পাতা ধরে ধরে `t()`-তে যাবে। (পুরোনো `lib/translate.js` import-ও চলে — শুধু re-export।)
- **টাকা / সংখ্যা / তারিখ:** সবসময় `lib/format.js` (`taka`, `fmtNum`, `fmtDate`, `fmtTime`) — কখনো নিজে "৳" বা তারিখ জোড়া নয়। এটা একটা দরজা, ভেতরে core।
- **অনুমতি:** `useCan()` / `<Can>` — কখনো রোলের নাম নয় ([ui-by-permission.md](ui-by-permission.md))।

## ৩. আসল বিল্ডে যা করতে হবে
1. stand-in চারটা (`lib/auth.js`, `lib/siteSettings.js`, `core/backend/contexts/BackendTranslationContext.jsx` + `lib/translate.js`, `lib/useCan.js`-এর import) মুছে core-এর `@backend/...` import। `t()`-এর পাতাগুলোর import লাইন বদলাতে হবে না।
2. `src/core/` ফোল্ডার মুছে core-এর আসল ফাইল (একই path, একই কোড)।
3. `node scripts/extract-translations.mjs` → `lang-export/`-এর ফোল্ডারগুলো হুবহু NKPharmix module-এর `Resources/lang/`-এ কপি → module-এর `TranslationSeeder` (core-এর `TranslationFileSeeder`) DB-তে তোলে। Admin → Languages-এ বাংলা (`bn`) চালু থাকলেই হলো; তারপর সব edit Admin থেকে। (core-এর Excel import শুধু **আগে থেকে থাকা** key ভরে — নতুন key বানায় না, তাই প্রথমবার seeder-ই পথ।)
4. `lib/permissions.js` → NKPharmix মডিউলের `Config/menus.php`; রোলের ডিফল্ট → seeder।
5. পাতা, বোতাম, হিসাব — কিছুই নতুন করে লিখতে হবে না।

## ৪. Core-এ যা নেই, NKPharmix-এর লাগবে (core-এ ছোট যোগ — সবার কাজে লাগবে)
| দরকার | এখন প্রোটোটাইপে | core-এ প্রস্তাব |
|---|---|---|
| বাংলা অঙ্ক (৳১,২৪০) | `lib/format.js` `digits()` | `currencyFormat` / `dateTimeFormat`-এ `number_locale: 'bn'` সেটিং — অঙ্ক বাংলায় |
| লাখের ঘর (১২,৫০,০০০) | `toLocaleString('en-IN')` | `thousand_grouping: 'indian'` সেটিং (core এখন শুধু ৩ অঙ্কে ভাগ করে) |
| সময় "সকাল ৯:৩০", "বিকাল ৪টা" | `fmtTime` | `time_format`-এ বাংলা দিনের ভাগ (`bn` ভাষায়) |
এগুলো core-এ গেলে `lib/format.js` পুরোটাই core-এর ফাংশন ডাকবে। (core-এর কোড বদলানো — মালিকের অনুমতি নিয়ে, আলাদা কাজ।)

## ৫. ভাষা যেন ধীর না হয় — core কেমন, কী আরও ভালো করা যায়
**core এখন যা করে (ভালো):** শুধু চালু ভাষার পুরো তালিকা একবার আনে; localStorage-এ ৭ দিন, version-সহ রাখে (version বদলালে নতুন করে); ভাগ ধরে আনার ব্যবস্থাও আছে (`loadTranslations(prefix)`)।

**কোথায় ধীর লাগতে পারে:**
1. **প্রথমবার (cache নেই):** পুরো তালিকা API থেকে আসা পর্যন্ত লেখাগুলো fallback-এ (ইংরেজিতে) দেখায় — বাংলা ব্যবহারকারী এক ঝলক ইংরেজি দেখবেন।
2. **একটাই বড় তালিকা:** সব মডিউলের (ট্রাভেল, হোটেল, ফার্মেসি…) লেখা এক সাথে — বড় হতে থাকবে; প্রতিবার খোলায় localStorage থেকে বড় JSON পড়া (ফোনে ধীর)।
3. **ইংরেজিতে অজানা key** প্রতিটার জন্য সার্ভারে একটা করে request (অটো-তৈরি)।

**ভালো পথ (আসল বিল্ডে — core-এ ছোট বদল):**
1. **ভাগ করে আনা:** পোর্টাল ধরে group (`pharmacy`, `supplier` …) + `shared` — শুধু যে পোর্টাল খোলা তার লেখা। core-এর `group` ব্যবস্থাই (prefix নয়) — §৭। **প্রোটোটাইপে হয়ে গেছে।**
2. **ফাইল হিসেবে, API নয়:** অনুবাদ সেভ হলে সার্ভার `bn.pharmacy.<hash>.json` ফাইল বানাবে → ব্রাউজার / CDN লম্বা সময় রাখবে; পাতা bootstrap-এ শুধু নতুন hash জানাবে। PHP-তে প্রতিবার request লাগবে না।
3. **প্রথম পর্দার ভাষা পাতার সাথেই:** ডিফল্ট ভাষার (বাংলা) সাধারণ লেখা পাতার bootstrap-এ বা `<link rel="preload">` — কোনো ইংরেজি ঝলক নয়।
4. **অজানা key অটো-তৈরি শুধু dev / অ্যাডমিনে**, সাধারণ ব্যবহারকারীর জন্য নয়।
5. **অঙ্ক আর তারিখ অনুবাদে নয়** — formatter (§৪) বাংলা অঙ্ক দেয়, তাই অনুবাদের তালিকা ছোট থাকে।

**কখন করব:** প্রোটোটাইপে এখনই ধীর নয় — বাংলা তালিকা app-এর সাথেই আসে। ওপরের ৫টা **backend বানানোর সময়** (core-এ), কিন্তু **এখন থেকে কোড সেইভাবে লেখা হচ্ছে** (ইংরেজি বাক্য = key, পোর্টাল ধরে ভাগ করা যায়) — তাই পরে কিছুই আবার লিখতে হবে না।

## ৬. অনুবাদের তালিকা বের করা (২০২৬-১১-১৭)
- `node scripts/extract-translations.mjs` → `lang-export/<group>/<locale>.json` (bn **আর** en) — core-এর module layout। সব `L('বাংলা','English')` থেকে নেয়, core-এর key-র নিয়মে (`composeTranslationKey`), পোর্টাল ধরে আলাদা করে; সাথে `src/lang/`-এর `t()` ফাইল (ওগুলোই জেতে)। একাধিক পোর্টালে একই লেখা হলে যায় `shared`-এ; আলাদা হলে প্রতিটা পোর্টাল নিজেরটা রাখে।
- ২০২৬-১১-২৪-এর হিসাব: pharmacy ২,১২১ · shared ৪৭৮ · admin ৪২ · patient ৮ · supplier ২ · doctor ১ key (প্রতিটা bn + en); `dynamic.txt` ৪৪৭, `clashes.txt` ৪৪২।
- এখন: common ৪১২, ফার্মেসি ১,৭৯৬, অ্যাডমিন ৩৭, রোগী ৮, সাপ্লায়ার ২, ডাক্তার ১ (বাকি পোর্টালের লেখা সরাসরি বাংলায়, `L()` ছাড়া)।
- আসল বিল্ডে Admin → Languages → বাংলা → Manage Translations-এ import — ২,৯০০+ `L()` হাতে বদলাতে হবে না। অ্যাপের সাথে কিছু যায় না, তাই লোড ধীর হয় না।
- `dynamic.txt` — `${…}` থাকা বাক্য (৩১২), পরে `t('… :name …')`।
- `clashes.txt` — একই ইংরেজি, একটু আলাদা বাংলা (৩১৭)। প্রথমটা রাখা হয়েছে; Admin-এ একবার দেখে নিলেই হবে।
- নতুন কোড আগের মতোই `t('English')`। পুরোনো `L()` থাকলেও ক্ষতি নেই — স্ক্রিপ্ট আবার চালালেই তালিকা নতুন হয়।


## ৭. পোর্টাল ধরে অনুবাদ + একই শব্দ share (২০২৬-১১-২৪)
মালিক: "portal wise alada … same word gula share … backend korar somoy abar korte na hoy"।

**core-এ যা আগে থেকেই আছে:** `translations` টেবিলের `group` কলাম। লিস্ট আনার সময় server **`shared` + চাওয়া group** মিলিয়ে দেয়, একই key দুই জায়গায় থাকলে group-এরটা জেতে (`TranslationController::getCachedTranslationMap`)। module-এর ফাইল থাকে `Resources/lang/<group>/<locale>.json`, `TranslationFileSeeder` সেখান থেকে তোলে।

**নিয়ম:**
| group | কী থাকে |
|---|---|
| `shared` | ২+ পোর্টালে একই লেখা (Save, Search, বিক্রি …) — core-এর নিজের shared শব্দও এখানে |
| `pharmacy`, `supplier`, `doctor`, `patient`, `admin`, `partner`, `community`, `facility`, `field` | শুধু সেই পোর্টালের লেখা; একই key-র আলাদা মানে লাগলে এখানে দিলেই সেটা জেতে |
| `frontend` (core-এর) | পাবলিক পেজ (ল্যান্ডিং, লগইন, লিংক) |

URL → group: `src/lib/translationGroups.js` (`/pharmacy/…` → `pharmacy`)। `main.jsx` group দেয় `<BackendTranslationProvider group=…>`-এ।

**গতি:** `shared` app-এর সাথে আসে; প্রতিটা পোর্টালের লিস্ট আলাদা ছোট chunk, একবার এসে মেমোরিতে থাকে। ফার্মেসি খুললে ডাক্তারের লেখা আসে না (browser-এ দেখা হয়েছে)। প্রতিটা `t()` = একটা object lookup।

**dev-এ অজানা key:** console-এ একবার `[translation] missing bn "…" (group pharmacy) → src/lang/pharmacy/bn.json` — core সেখানে server-এ অটো-তৈরি করে।

**আসল বিল্ডে core-এ ৩টা ছোট বদল (মালিকের OK নিয়ে; ট্রাভেলের `backend`/`frontend` group যেমন আছে থাকবে):**
1. group-এর লিস্ট এক জায়গায় (config, module নিজের group যোগ করতে পারবে) — `TranslationController::supportedTranslationGroups()` আর `TranslationFileSeeder::GROUPS` দুটোই সেখান থেকে পড়বে।
2. `BackendTranslationProvider`-এ `group` prop (এখন `"backend"` বাঁধা); browser cache-এর key-তেও group। প্রতিটা পোর্টালের layout নিজের group দেয়।
3. Admin → Languages → Translations পেজের group filter আর Auto-translate-এ নতুন group-গুলো।
এরপর পেজ, `t()`, ফাইল — কিছুই আবার লিখতে হবে না।

**এখনো বাকি (core-এ নেই):** `:name`-এর মতো জায়গা-বদল (`dynamic.txt`-এর ৪৪৭টা) — ছোট helper লাগবে, core-এ যোগ = মালিকের OK।

## Tables, filters, pagination (2026-11-23)
Stand-ins with core props under `src/core/backend/components/table/` (alias `@backend`). Rule and reasons: [tables-filters.md](tables-filters.md).
