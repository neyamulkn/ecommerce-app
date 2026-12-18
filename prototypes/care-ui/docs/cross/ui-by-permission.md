# UI — কম মেনু, দরকারি কার্ড, অনুমতি দেখে দেখানো / লুকানো

> **অবস্থা:** মালিকের নিয়ম (২০২৬-১১-১৬)। প্রোটোটাইপে core-এর মতো **`useCan` helper বানানো হয়েছে** (§৭) আর ফার্মেসি + সাপ্লায়ারের হোম এখন রোলের নাম নয়, **অনুমতির key** দিয়ে চলে। আসল বিল্ডে শুধু একটা ফাইল বদলাবে।
> **মালিকের কথা:** "user friendly UI — অদরকারি মেনু না রেখে দরকারি ডেটা, কার্ড আর লিংক; মানুষ সহজে বুঝবে; রোল-অনুমতি দেখে দেখাবে / লুকাবে; dynamic হলে core project-এর মতো `resources/js/backend/hooks/useCan.js` দিয়ে চেক।"
> সাথের doc: [roles-permissions.md](roles-permissions.md) (রোল আর অনুমতির পুরো ছক), [../pharmacy/dashboard.md](../pharmacy/dashboard.md), [../pharmacy/quick-actions.md](../pharmacy/quick-actions.md)।

## ১. UI-এর নিয়ম (সব পোর্টাল)
1. **প্রতিটা কাজের একটাই দরজা।** একই কাজের বোতাম হোমে দুবার নয়; যা সাইডবার / ওপরের বার / "আজকের কাজ"-এ আছে, হোমে আলাদা বোতাম নয়।
2. **হোম = তিনটা জিনিস:** এখনই কী করব (একটা বোতামের সারি) → দিন কেমন যাচ্ছে (কয়েকটা সংখ্যা) → সবচেয়ে জরুরি কাজ ("আজকের কাজ", প্রথম কয়েকটা)। পুরো দিনের বিস্তারিত "আজ" পাতায়, সব পাতা সাইডবারে।
3. **খালি কার্ড দেখায় না।** কিছু না থাকলে কার্ড নেই (যেমন "আজ রোগী সেবা", "আজকের হিসাব", "নিয়ন্ত্রিত ওষুধ")।
4. **লেবেল শুধু দরকার হলে।** রোল / প্ল্যানের ব্যাজ হোমে নয়; সিদ্ধান্ত লাগলে তবেই (যেমন ট্রায়াল ≤৩ দিন)।
5. **মাসের হিসাব হোমে নয়** — রিপোর্ট / লাভ-লোকসানে (যেমন "ওষুধের বাইরে আয়")।
6. **যার কাজ নয়, সে দেখে না** — লুকানো, তালা নয় (তালা শুধু প্ল্যান / অ্যাড-অনের জন্য, যাতে মালিক জানেন কিনলে কী পাবেন)।
7. **কিছু মোছা হয় না** — শুধু ঠিক জায়গায় সরানো।

## ২. দেখানো / লুকানোর তিন রকম শর্ত — আলাদা রাখুন
| শর্ত | প্রশ্ন | না হলে | আসল বিল্ডে কোথা থেকে |
|---|---|---|---|
| **অনুমতি (permission)** | এই মানুষ কি এই কাজ করতে পারেন? | **লুকানো** | core `useCan('key')` / `<Can permission="key">` — `user.permission_keys` (রোল থেকে, প্রতিষ্ঠান বদলাতে পারে) |
| **প্ল্যান / অ্যাড-অন** | এই দোকান কি এটা কিনেছে? | **তালা** (মালিক দেখেন, চাপলে প্ল্যান) — কর্মী দেখেন না | `GET /me/access` → `plan`, `addons` (প্রোটোটাইপ: `accessOf().plan / addons`, মেনুর `tier` / `addon`) |
| **দোকানের সুইচ / ডেটা** | দোকান কি এটা চালু করেছে? আজ কিছু আছে? | **লুকানো** | `features` (চেম্বার, প্যাকেট…), আর ডেটা খালি কিনা |

**নিয়ম:** UI-তে কখনো **রোলের নাম** দিয়ে চেক নয় (`role === 'cashier'`)। সবসময় **অনুমতির key** দিয়ে। রোল শুধু ঠিক করে কোন key-গুলো ডিফল্টে পাবে — প্রতিষ্ঠান নিজের রোল বানালে বা বদলালে UI নিজে থেকেই মিলে যায়।

## ৩. Core project-এর পদ্ধতি (আসল বিল্ডে এটাই)
```js
// resources/js/backend/hooks/useCan.js — already in the core project
const can = useCan();
can('pharmacy-dues-collect');           // true / false
// super admin or permission_keys ['*'] → সব true; permission খালি → true
```
```jsx
import Can from '@backend/components/auth/Can';
<Can permission="pharmacy-expenses-create"><QuickButton … /></Can>
```
- `user.permission_keys` আসে লগইনের সময় (`AdminAuthController` → `getPermissionKeys()`); core-এ key-র ধরন **kebab, মডিউল-কাজ** (যেমন `invoices-collect-payment`, `expenses`, `supplier.update`)। NKPharmix-এর key একই ধরনে, আগে মডিউলের নাম।
- **বোতামের সারি, কার্ড, "আজকের কাজ"-এর লাইন** — প্রতিটার পাশে একটা `permission` (নিচের ছক)। সারি বানানো হয় তালিকা থেকে: `items.filter((it) => can(it.permission))` — যার অনুমতি নেই তার বোতাম নিজে থেকে বাদ, সারির ঘর কমে যায়।
- সার্ভারও একই key দিয়ে আটকায় (Policy / middleware) — UI লুকানো শুধু সুবিধার জন্য, নিরাপত্তা সার্ভারে।

## ৪. ছক — প্রোটোটাইপের এখনকার চেক → আসল বিল্ডের key (প্রস্তাব)

### ফার্মেসি — হোম
| জিনিস | প্রোটোটাইপে এখন | আসল বিল্ডের key |
|---|---|---|
| বোতাম: বিক্রি | রোল (ক্যাশিয়ারে বড় বোতাম, স্টোরে নেই) | `pharmacy-sales-create` |
| বোতাম: বাকি আদায় | রোল | `pharmacy-dues-collect` |
| বোতাম: খরচ | রোল | `pharmacy-expenses-create` |
| বোতাম: আয় | রোল (মালিক / ম্যানেজার) | `pharmacy-income-create` |
| বোতাম: নেই — লিখে রাখি | রোল | `pharmacy-requests-create` |
| বোতাম: ফেরত (না থাকলে "বিল") | `acc.can('return')` | `pharmacy-returns` / `pharmacy-invoices` |
| বোতাম: প্রেসক্রিপশন / স্ক্যান | প্ল্যান + অ্যাড-অন `ai_scan` | `pharmacy-prescriptions` + প্ল্যান / অ্যাড-অন |
| বোতাম: কেয়ার ডেস্ক / রেজিস্টার | অ্যাড-অন `ai_care` | `pharmacy-care-desk` + অ্যাড-অন · `pharmacy-registers` |
| বোতাম: মাল বুঝে নিন · মাল কেনা · কেনার তালিকা · স্টক গণনা | রোল (স্টোর) | `pharmacy-purchase-receive` · `pharmacy-purchase-create` · `pharmacy-buy-list` · `pharmacy-stock-count` |
| সংখ্যা: লাভ, সাপ্লায়ারকে দিতে হবে | `acc.can('view_cost')` | `pharmacy-profit-view` |
| সংখ্যা: আমার বিক্রি / আমার ক্যাশ | রোল (ক্যাশিয়ার) | `pharmacy-sales-own` (নিজের) বনাম `pharmacy-sales-view` (সবার) |
| আজকের কাজ — প্রতিটা লাইন | `TASK_ROLES` (রোল → লাইন) | লাইন ধরে key: ড্রয়ার খোলা `pharmacy-register-open`, অনলাইন অর্ডার `pharmacy-orders`, প্রেসক্রিপশন `pharmacy-prescriptions`, মেয়াদ `pharmacy-stock-view`, বাকি আদায় `pharmacy-dues-collect`, চাওয়া ওষুধ `pharmacy-requests`, কম স্টক `pharmacy-buy-list`, মাল বুঝে নেওয়া `pharmacy-purchase-receive`, সাপ্লায়ারের টাকা `pharmacy-supplier-payments`, মেসেজ `pharmacy-messages`, দিনশেষ `pharmacy-register-close` |
| আজ রোগী সেবা | ডেটা আছে কিনা | `pharmacy-care-desk` বা `pharmacy-doctor-booking` + ডেটা |
| আগে বিক্রি করুন (মেয়াদ) | রোল (ফার্মাসিস্ট) | `pharmacy-stock-view` |
| নিয়ন্ত্রিত ওষুধ | রোল + ডেটা | `pharmacy-registers` + ডেটা |
| স্টকের অবস্থা | রোল (স্টোর) | `pharmacy-stock-view` |
| ট্রায়াল শেষের লাইন | মালিক / প্ল্যান | `pharmacy-subscription` + প্ল্যান |
| ⚡ শীট (ওপরের বার) | সবার | প্রতিটা টাইল নিজের key দিয়ে (ওপরের মতো) |

### ফার্মেসি — কাস্টমার পেজ (২০২৬-১১-২৫, core `crm-leads`-এর মতো: পেজের দরজা + প্রতিটা কাজের key — **বানানো, `useCan` দিয়ে চেক**)
পেজ খোলা = মেনুর `pharmacy-patients`। পেজের ভেতরে প্রতিটা বাটন / ঘর নিজের key ছাড়া দেখায় না।

| জিনিস | key | ডিফল্ট কারা পায় |
|---|---|---|
| "নতুন কাস্টমার" (পেজ + POS-এর কাস্টমার বাছাই) | `pharmacy-customers-create` | বিক্রি করে এমন সবাই (ম্যানেজার, ফার্মাসিস্ট, ক্যাশিয়ার, সেলস) |
| এডিট — নাম, নম্বর, ঠিকানা, ছবি | `pharmacy-customers-edit` | বিক্রি করে এমন সবাই |
| এডিট ফর্মে বাকির সীমা + ছাড় % | `pharmacy-customers-credit` | ম্যানেজাররা |
| ফর্মে আগের বাকি; "খাতার ছবি থেকে বাকি" | `pharmacy-customers-opening-due` | ম্যানেজাররা |
| লিস্ট থেকে সরান / ফেরান; "একসাথে বাছুন" | `pharmacy-customers-delete` | ম্যানেজাররা |
| টাকা জমা নিন; ⋮ "বাকি আদায়" | `pharmacy-dues-collect` (আগের) | বিক্রি করে এমন সবাই + হিসাবরক্ষক |

- "এডিট" বাটন দেখায় যদি ওপরের তিনটা এডিট-key-এর একটাও থাকে; ফর্মে শুধু অনুমতি থাকা ঘরগুলো আসে (নাম-নম্বর অনুমতি না থাকলে সেগুলো ধূসর)। সেভে শুধু সেই ঘরগুলোই যায়।
- key ছাড়া নতুন কাস্টমার পায় দোকানের ডিফল্ট: সীমা ৳২,০০০, ছাড় ০। মালিক / সহ-মালিক = `*` = সব।
- **সাপ্লায়ার পেজ (একই ধাঁচ):** নতুন সাপ্লায়ার `pharmacy-suppliers-create`, এডিট (নাম, নম্বর, ঠিকানা, কোম্পানি) `pharmacy-suppliers-edit` — ম্যানেজার, স্টোর, পারচেজ ম্যানেজার; আগের হিসাব `pharmacy-suppliers-opening`, ডিলিট `pharmacy-suppliers-delete` — ম্যানেজার।
- কোড: `lib/permissions.js` (`pharmacy-customers` মডিউল + `MENU_SEED`), `Customers.jsx` (`canCreate/canEdit/canDelete`, `canEditCustomer`), `P1_CustomerPicker.jsx` (`canBase/canCredit/canOld`, `canAdd`)।

### সাপ্লায়ার — হোম
| জিনিস | প্রোটোটাইপে এখন | আসল বিল্ডের key |
|---|---|---|
| "অর্ডার নিন" (ওপরে) | `acc.can('take_order')` | `supplier-orders-take` |
| প্রোফাইল দাবি ব্যানার | মালিক + এখনো দাবি হয়নি | `supplier-profile-claim` + ডেটা |
| আজকের টাকা · বাজারে বাকি | `acc.can('finance')` | `supplier-finance-view` |
| আজকের কাজ — প্রতিটা লাইন | `TASKS_BY_ROLE` | লাইন ধরে: ভিজিট `supplier-visits`, রিস্টক `supplier-restock`, দোকানের অর্ডার `supplier-deals-reply`, চাহিদায় দাম `supplier-demand`, মেসেজ `supplier-messages`, প্যাক `supplier-dispatch`, রুট `supplier-route`, টাকা তোলা `supplier-collections`, স্টক `supplier-stock`, দাবি `supplier-claims`, টাকা জমা `supplier-cash-handin`, নিশ্চিতের অপেক্ষা `supplier-finance-view` |
| আজ কোথায় টাকা তুলবেন | `can('collect')` আর ডেলিভারি নয় | `supplier-collections` |
| MR-এর টার্গেট (নিজের) | রোল MR | `supplier-targets-own` |
| টিমের গতি | মালিক বা `can('team')` | `supplier-team` |
| "আজ" পাতার আজকের হিসাব + রাতে টাকা জমা | `can('finance')` | `supplier-finance-view` · জমা নেওয়া `supplier-cash-handin-approve` |
| দোকান (MR শুধু নিজের এলাকা) | `scope: 'territory'` | data scope সার্ভারে (key নয়) |

## ৫. প্রোটোটাইপে যা এখনো রোলের নাম দিয়ে চলে (আসল বিল্ডে বদলাতে হবে)
- `Dashboard.jsx` (ফার্মেসি): কোন ভিউ (`CashierView` / `PharmacistView` / `StoreView` / `BusinessView`) আর ওপরের সারি — রোলের নাম দিয়ে। আসল বিল্ডে **একটাই হোম**, প্রতিটা অংশ `can(key)` দিয়ে; ক্যাশিয়ার-ধরনের মানুষ স্বাভাবিকভাবেই কম অংশ দেখবেন।
- `TASK_ROLES` (ফার্মেসি) আর `TASKS_BY_ROLE` (সাপ্লায়ার): রোল → কাজের লাইন। আসল বিল্ডে প্রতিটা লাইনে `permission`।
- মেনু (`menu.js`, সাপ্লায়ার `routes.jsx`): `roles: [...]` আর `perm`। আসল বিল্ডে `permission` (+ `tier` / `addon` / `feature` আলাদা)।
- প্রোটোটাইপের নিজের key (`return`, `view_cost`, `finance`, `take_order` …) — ছকে আসল key পাশাপাশি লেখা আছে।

## ৬. Backend
- `permissions` টেবিলে ওপরের key-গুলো (মডিউল ধরে, বাংলা লেবেল আর "ঝুঁকির" চিহ্নসহ); রোলের ডিফল্ট আর প্রতিষ্ঠানের বদল `role_permissions`-এ ([roles-permissions.md](roles-permissions.md))।
- লগইন / `GET /me/access` → `permission_keys` (core-এর মতো), সাথে `plan`, `addons`, `features`, `scope`, `outlets`।
- প্রতিটা API endpoint একই key দিয়ে Policy-তে আটকায়; data scope (নিজের আউটলেট, MR-এর এলাকা) query-তে।


## ৭. প্রোটোটাইপের helper — core-এর মতো, পরে শুধু একটা ফাইল বদলাবে (২০২৬-১১-১৬)
**core কীভাবে চলে (কোড আর `/admin/roles` দেখে):**
- লগইনের পর `AuthContext` → `GET /user` → `user` (সাথে `is_super_admin`, `permission_keys`) → localStorage-এ cache।
- `User::getPermissionKeys()` = `user_roles` → `role_permissions` → `permissions.permission_key` (শুধু চালু রোল আর চালু অনুমতি), ১ ঘণ্টা cache।
- **রোল প্রতিষ্ঠানের হতে পারে:** `roles.role_for` (admin / vendor) আর `seller_id` — যেমন MultiVendor-এর "seller-owner" রোল `seller-%` key পায়।
  - NKPharmix-এ প্রতিটা ফার্মেসি / সাপ্লায়ার = একটা seller; তার কর্মীর রোল = `role_for: 'vendor'` + নিজের `seller_id`।
- **অনুমতির তালিকা আসে মডিউল থেকে:** প্রতিটা মডিউলের `Config/menus.php`-এ মেনু আর `permissions: [[key, নাম, action], …]` → `ModuleSeeder` → `permissions` টেবিল।
- **রোলের পাতা (`/admin/roles` → Add Role):** গ্রুপ → মেনু → অনুমতি (৪১৬টা) — টিক দিয়ে রোল বানানো যায়। প্রতিটা মেনুর একটা "View" আর create / edit / delete / approve; "নিজের দেখা" আর "সবার দেখা" আলাদা অনুমতি।
- **API:** রুটে `role.permission:<key>` middleware (`CheckRolePermission`)। **UI:** `useCan()` / `<Can permission>`।

**প্রোটোটাইপে এখন একই আকার:**
| ফাইল | কী | আসল বিল্ডে |
|---|---|---|
| `src/lib/permissions.js` | মডিউল ধরে key-র তালিকা (`PERMISSION_MODULES` — core-এর `Config/menus.php`-এর আকার `[key, নাম, action]`), রোলের ডিফল্ট key, দোকানের "ঝুঁকির" সুইচ (`view_cost`, `return` …) → key | মডিউলের `Config/menus.php` + রোল seeder (`role_for: 'vendor'`) |
| `src/lib/auth.js` | `useAuth()` → `{ user: { is_super_admin, permission_keys } }` — এখনকার পোর্টালের ডেমো লগইন থেকে | **এই ফাইল মুছে** `@backend/contexts/AuthContext`-এর `useAuth` |
| `src/lib/useCan.js` | core-এর `useCan.js` হুবহু (শুধু `useAuth` import আলাদা) | core-এর `@backend/hooks/useCan` |
| `src/ui/Can.jsx` | core-এর `Can.jsx` হুবহু | core-এর `@backend/components/auth/Can` |

**যা এখন key দিয়ে চলে:**
- **ফার্মেসির হোম:** বোতামের সারি (সব ভিউয়ে — যার key নেই তার বোতাম বাদ, সারির ঘর কমে) আর "আজকের কাজ"-এর প্রতিটা লাইন (`TASK_KEY`; আগের `TASK_ROLES` মুছে ফেলা হয়েছে)। এটা "আজ" পাতাতেও একই।
- **সাপ্লায়ারের হোম:** "আজকের কাজ"-এর প্রতিটা লাইন (`TASK_KEY`; আগের রোলের তালিকা শুধু রেফারেন্স হিসেবে রাখা)।

**যাচাই (প্রতিটা রোলে লগইন করে):**
| রোল | আগের মতোই | তফাত |
|---|---|---|
| মালিক | ৫ বোতাম, ১৫টা কাজ | — |
| ক্যাশিয়ার | ৪ বোতাম, ৫টা কাজ | — |
| ফার্মাসিস্ট | ৪ বোতাম, ৫টা কাজ | — |
| স্টোর | ৪ বোতাম, ৫টা কাজ | — |
| সেলস স্টাফ | — | ৪ বোতাম ("আয়" নেই — মালিকের কাজ); "দিনশেষ করুন" আর দেখায় না, কারণ দোকানের সেটিংসে সেলস স্টাফের দিনশেষের অনুমতি বন্ধ — আগের রোলের তালিকা ভুল করে দেখাত |
| সাপ্লায়ার মালিক | সব কাজ | — |
| MR | ভিজিট, রিস্টক, দোকানের অর্ডার, চাহিদা, মেসেজ, টাকা তোলা, জমা — প্যাক, রুট, গুদাম, দাবি, টাকার হিসাব নেই | — |

Build পাস।

**আসল বিল্ডে যা করতে হবে না:** পাতা বা বোতাম নতুন করে লেখা — শুধু `lib/auth.js` বদলে core-এর `AuthContext`, আর key-গুলো মডিউলের `Config/menus.php`-এ। প্রোটোটাইপের ডেমো রোল-ডিফল্ট হয়ে যাবে seeder।

**মেনুও এখন key দিয়ে (২০২৬-১১-১৭):**
- ফার্মেসি আর সাপ্লায়ারের সাইডবারের প্রতিটা আইটেমে `permission: '<key>'` (আগের `roles: [...]` / `perm` মুছে)। AppShell core-এর নিয়মে দেখে (`'*'` = সব); পাতার পাহারাও একই key দিয়ে।
- নতুন মেনু-key আর কোন রোল ডিফল্টে পায় (seeder): `lib/permissions.js` → `MENU_SEED`, `SUPPLIER_MENU_SEED`। কাস্টম রোল তার মূল রোলের মতো পায়।
- যাচাই: ফার্মেসির ১২টা আর সাপ্লায়ারের ৬টা রোলে মেনু আগের মতোই। শুধু হিসাবরক্ষক এখন "ওষুধ চাওয়া" শর্টকাট দেখেন — তাঁর আগে থেকেই "নেই — লিখে রাখা"-র অনুমতি ছিল। ক্যাশিয়ার স্টক পাতা খুললে "অনুমতি নেই"; বিক্রি আর চাহিদা খোলে।
- `hideIf` = যার পুরো মেনু আছে তার জন্য শর্টকাট লুকানো।
- নিচের বার (৫টা বোতাম) এখনো রোল দেখে বাছে — এটা জায়গার হিসাব, অনুমতি নয়; পাতা খুলতে key-ই লাগে।
- Backend: [changes-2026-11-17 §1](../backend/changes-2026-11-17.md)।

**এখনো রোলের নাম দিয়ে (পরের ধাপ):** কোন হোম-ভিউ (`CashierView` / `PharmacistView` / `StoreView`), নিচের বারের বোতাম বাছাই, আর পাতার ভেতরের `acc.can('…')` — ধাপে ধাপে।
