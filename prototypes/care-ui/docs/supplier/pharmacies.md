# ফার্মেসি / Pharmacies (supplier's outlet book)
**Portal:** Supplier · **Menu:** ফার্মেসি · **Routes:** `/supplier/pharmacies` (tabs all, connected, on_platform, unclaimed, invited) · **Who:** owner, office, zone manager, MR (own territory) · **Plan/add-on:** free · **MVP phase:** 2

## 1. What it does
The supplier's **khata of shops** it sells to — on the platform or not. Each shop shows status (সংযুক্ত / প্ল্যাটফর্মে আছে / প্ল্যাটফর্মে নেই / দাওয়াত পাঠানো), outstanding বাকি, last order, last visit. The supplier can add a shop (unclaimed), invite it by SMS/WhatsApp or QR, ask an on-platform pharmacy to connect, and set **credit terms** per pharmacy: সর্বোচ্চ বাকি (৳), বাকি দেওয়ার সময় (দিন), বাকিতে মাল দেওয়া চালু/বন্ধ.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Tabs + search | filter by status | — |
| Shop card | name, area, phone, status, outstanding, last order/visit | invite / "যুক্ত হতে বলুন" / "হিসাব" / credit |
| "খাতায় দোকান যোগ" FormDrawer | দোকানের নাম, মোবাইল, এলাকা / বাজার, আগের বাকি | save (unclaimed row) |
| "QR দিয়ে যুক্ত করুন" | supplier QR the pharmacy scans to connect | show QR |
| Credit FormPopover | creditLimit, creditDays, creditHold (no = চালু — স্বাভাবিক / yes = বন্ধ — নতুন বাকিতে মাল নয়) | save |
| EmptyState "এই তালিকায় দোকান নেই" | — | add |

## 3. User flows
1. MR adds "Maa Pharmacy" with ৳12,500 old বাকি → unclaimed → invite SMS (`sup_invitePharmacy(outletId, 'SMS')`) → status `invited` + admin invitation row → shop registers → admin/pharmacy confirms link → `connected`.
2. On-platform Lakeside → "যুক্ত হতে বলুন" → status `requested` → pharmacy accepts in Suppliers → `connected` (shared statement and orders).
3. Office sets Shifa credit limit ৳50,000 / 15 days → pharmacy sees "খালি সীমা" (available credit) on its supplier page (BNPL-style).
4. Credit hold on → dispatch to that pharmacy on credit warns and is audited.

## 4. Business rules
- Status flow: unclaimed → invited → (registered) on_platform → requested → connected; or on_platform → requested → connected.
- Connection needs pharmacy acceptance; supplier cannot connect unilaterally.
- Opening outstanding entered by the supplier for an unclaimed shop is the supplier's own claim; after connection both sides reconcile via statement (pharmacy confirms or disputes).
- Credit terms are supplier-defined, visible to that pharmacy only.
- MR sees only shops in their territory.
- Invitations respect DNC (admin growth) — blocked numbers cannot be invited.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `supplier_pharmacy_links` (= `supplierOutletBook`) | id, supplier_org_id, pharmacy_org_id (null if unclaimed), name, phone, area/location_id, status, outstanding, credit_limit, credit_days, credit_hold, last_order_at, last_visit_at, invited_at, territory_member_id | supplier tenant; unique (supplier_org_id, phone) |
| `pharmacy_supplier_terms` (= `stk_supplierTerms`) | pharmacy_org_id, supplier_id, credit_limit, terms_days, deals | pharmacy-side mirror after connection |
| `invitations` | see network growth | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/supplier/pharmacies?status=&q=` | — | rows | supplier user (territory scope) |
| POST | `/api/v1/supplier/pharmacies` | name, phone, area, outstanding | row (unclaimed) | supplier user (`bizAdd supplierOutletBook`) |
| POST | `/api/v1/supplier/pharmacies/{id}/invite` | `{ channel }` | row invited | supplier user (`sup_invitePharmacy`) |
| POST | `/api/v1/supplier/pharmacies/{id}/connect-request` | — | requested | supplier user |
| PATCH | `/api/v1/supplier/pharmacies/{id}/credit` | creditLimit, creditDays, creditHold | row | owner/office |
| GET | `/api/v1/supplier/qr` | — | QR payload (signed) | supplier user |
| POST | `/api/v1/pharmacy/suppliers/connect` | `{ qr \| platform_supplier_id }` | connect request | PURCHASE (`stk_requestConnect`, `stk_acceptConnect`) |

## 7. Backend responsibilities (not visible on screen)
- Connection transaction: link row connected + pharmacy `suppliers` row gets `central_supplier_id` + terms mirrored; `SupplierConnected` → both notified.
- Invite: `InvitationService` (DNC check, SMS via platform, invitation row).
- Outstanding maintained by invoices/collections/credit notes (never edited directly after connection).

## 8. Integrations with other modules
Supplier finance (receivables), orders (credit check), team (visits update last visit), admin network growth (pharmacy leads), pharmacy suppliers.

## 9. Edge cases
- Same pharmacy added twice with different phone → duplicate candidate for admin.
- Pharmacy disconnects → history kept, new orders blocked.

## 10. Open questions
- Should an unclaimed shop's opening বাকি require pharmacy confirmation before appearing on their side?

## 11. Prototype reference
`src/portals/supplier/Pharmacies.jsx`, `trade.js` (`supplierOutletBook` o1–o6), `business.js` (`sup_invitePharmacy`, `adm_invitations`), `pharmacyStock.js` (`stk_supplierTerms`, `stk_platformSuppliers`, `stk_connectRequests`, `stk_requestConnect`, `stk_acceptConnect`).


## আপডেট ২০২৬-১১-১৬ — যুক্ত হতে চায় + ফার্মেসি খুঁজুন
- মেনু "ফার্মেসি" এখন দুই ভাগ: **আমার ফার্মেসি** (এই পাতা) আর **ফার্মেসি খুঁজুন** ([find-pharmacies.md](find-pharmacies.md))। এই পাতার ওপরেও "ফার্মেসি খুঁজুন" বোতাম।
- কেউ যুক্ত হতে চাইলে প্রথম ট্যাব **"যুক্ত হতে চায় (N)"** (`?tab=join`, `JoinRequests.jsx`): রাজি (নিজের বাকির সীমা আর দিন) / না (কারণ) / কয়েকটা একসাথে রাজি স্বাভাবিক শর্তে।
- খোঁজ থেকে ভিজিটের তালিকায় তোলা দোকানের কার্ডে "ভিজিটের তালিকায়: তারিখ"।

## একটা ফার্মেসির পুরো পাতা (২০২৬-১১-২৬) — `/supplier/pharmacies/:id`
মালিক: "pharmacy details page thakbe okane all details … order transactions payment, return etc a-z" — core-এর Customer Details-এর মতো। কোড: `portals/supplier/PharmacyProfile.jsx`, ছাঁচ `ui/PartyProfile.jsx` (ফার্মেসির দিকে "সাপ্লায়ারের পাতা" `/pharmacy/suppliers/:id` — ২০২৬-১১-২৬ বানানো, docs/pharmacy/suppliers.md), নামের লিংক `portals/supplier/PharmacyLink.jsx`।

**বাস্তবে একটা ফার্মেসি নিয়ে ডিস্ট্রিবিউটর যা জিজ্ঞেস করেন, সেই ক্রমে:**
1. **আজ বাকিতে মাল দেব?** → **সারাংশ ট্যাবের মাথায় সংখ্যার কার্ড** (মালিক ২০২৬-১১-২৬: প্রথমে ট্যাবের উপরে সব ট্যাবে ছিল — অন্য ট্যাবে একই সংখ্যা ওই ট্যাবেই আছে, আর ফোনে ট্যাবগুলো অনেক নিচে নামত; বাকিতে মাল দেওয়ার সময় "অর্ডার নিন" নিজেই বাকি ও সীমা দেখায়) (মালিক ২০২৬-১১-২৬: বাঁয়ের কার্ড বাদ — পাতার এক-তৃতীয়াংশ খেয়ে ট্যাবের লেখা সরু করে দিত): "এর সাথে কী কী হয়েছে" এক নজরে, শুরু থেকে (মালিক ২০২৬-১১-২৬; টাকা দেওয়ার অভ্যাস বাদ): **মোট বাকি** + পুরোনো বিল বনাম শর্ত + সীমার বার / খালি / বাকি বন্ধ · **মোট বিক্রি** (কয়টা বিল, কবে থেকে) · **টাকা পেয়েছি** (কত বার) · **ফেরত ও দাবি** (কয়টা; সিদ্ধান্ত বাকি থাকলে সেটা, নইলে বাকি থেকে কত কমেছে — সিদ্ধান্তের আগে ৳ দেখায় না) · **শেষ অর্ডার / ভিজিট**। সব কেনা-বেচার হিসাব (tradeEvents, সব সময়) থেকে; প্রতিটা ঘর চাপলে তার ট্যাব। ল্যাপটপে ৫টা ঘর এক সারিতে, ফোনে বাকি পুরো চওড়া + ২×২। এক চাপের কাজ **উপরে ডানে**: **অর্ডার নিন** (এই ফার্মেসি বাছা) · **টাকা নিন** · কল · **মেসেজ / WhatsApp** — ফোনে নামের নিচে ৪টা টাইল (আইকনের নিচে লেখা, কিছু কাটে না)। চতুর্থ বাটন: ফার্মেসি অ্যাপে থাকলে **মেসেজ** → ড্রয়ারে অ্যাপের চ্যাট (TradeChat); না থাকলে **WhatsApp** → ড্রয়ারে এক চাপের লাইন (বাকির কথা আসল টাকাসহ, মাল পৌঁছাবে, অর্ডার নিয়েছি, লিস্ট পাঠান, নতুন অফার) আর নিজে লেখার ঘর, চাপলে WhatsApp খোলে। দুটোতেই ড্রয়ারের মাথায় **"পুরো পাতা →"** (`/supplier/messages?o=<id>`) — ছোট কাজ ড্রয়ারে, পুরো কথা পাতায়। মেসেজ ড্রয়ারে চ্যাট পুরো উচ্চতা নেয়: মেসেজ স্ক্রল হয়, লেখার ঘর (ছবি · ভয়েস · লেখা · পাঠান) নিচে আটকে থাকে, খুললেই শেষ মেসেজ দেখায়। প্রতিটা ট্যাবে আলাদা সারাংশ-কার্ড রাখা হয়নি: ট্যাবগুলো নিজেই মোট দিয়ে শুরু হয় (স্টেটমেন্ট, "৩ মাস · Nটা ওষুধ", চিপে সংখ্যা) — আরেক সেট কার্ড একই সংখ্যা দুবার দেখাত।
2. **আজ কী করতে হবে?** → "সারাংশ"-এর "এখন যা করার": বাকি বন্ধ · মেয়াদ পার বাকি (টাকা নিন) · অর্ডারের কার্ডে উত্তর · পাঠানো বাকি অর্ডার · "পরে দেব" (মাল এসেছে → পাঠান / নেই → মাল তুলুন) · শর্ট লিস্ট · দাম জানতে চেয়েছে · ফেরতের সিদ্ধান্ত · নিশ্চিত না হওয়া আদায় · অর্ডার কমেছে (কল করুন)। প্রতিটার পাশে কাজের বাটন। কিছু না থাকলে "কিছু আটকে নেই"। নিচে এই মাসের বিক্রি · লাভ · আদায় · বিল, আর "আবার লাগার সময় হয়েছে" (আগের অর্ডারের অভ্যাস থেকে) → এক চাপে অর্ডারে বসে।
3. **অর্ডার** — সব অর্ডার (চলছে / পৌঁছেছে / বাতিল), পরে দেব / মেমো ব্যাজ, কে নিয়েছেন, কে নিয়ে গেছেন, চালান প্রিন্ট।
4. **কী কী নেয়** — গত ৩ মাস, প্রতি ওষুধ একটাই লাইন: কত বক্স, কয়টা বিল, শেষ কবে, সাধারণত কত দিনে, আবার লাগার সময় হলে হলুদ।
5. **টাকা** — এই মাসের স্টেটমেন্ট (WhatsApp / SMS পাঠান), খোলা বিল (প্রতিটা কত দিনের, শর্ত পার হলে লাল), টাকা পাওয়া (নিশ্চিতের অপেক্ষা / চেক ফেরত সহ)।
6. **ফেরত ও দাবি** — ফেরত / মেয়াদ / ভাঙা, সিদ্ধান্ত হয়েছে কিনা, ক্রেডিট নোট।
7. **ইতিহাস** (আগে "কথা ও ভিজিট" → "ভিজিট") — এই ফার্মেসির সাথে যা যা হয়েছে, নতুনটা আগে, দিন ধরে ভাগ করা, **প্রতিটা ঘটনা এক লাইন** (core-এর Customer Activity-র মতো, কিন্তু কার্ড নয় — মাসে ৫০+ ঘটনা): অর্ডার (দেওয়া / পাঠানো / পৌঁছেছে / বাতিল), বিল, টাকা পাওয়া (অপেক্ষায় / চেক ফেরত), ফেরত ও দাবি, ক্রেডিট নোট, MR-এর ভিজিট, শর্ট লিস্ট, শর্ত বদল। প্রতিটা লাইনে সময় · কে করেছেন · টাকা; চাপলে সেই ট্যাব। চিপ: সব · অর্ডার ও বিল · টাকা · ফেরত · ভিজিট · শর্ত বদল (সংখ্যাসহ) — কার্ডের মাথায় **ছোট চিপ**, পাতার ট্যাবের মতো বড় পিল নয় (মালিক: "2 line tab valo lagse na"); অর্ডার ট্যাবের সব/চলছে/পৌঁছেছে/বাতিলও একই ছোট চিপ; ফোনে এক লাইনে পাশে স্ক্রল, ৪০টা করে "আরও দেখুন"। নাম "ইতিহাস" — ছোট, সবার চেনা ("অর্ডারের ইতিহাস"); "খাতা" নয়, ওটা হিসাব মেনুর নাম। চ্যাট উপরের মেসেজ ড্রয়ারে। হিসাব `pharmacyHistory.js` — আগের রেকর্ড থেকেই পড়ে; নতুন শুধু **শর্ত বদলের লেখা** (`supplierOutletBook[].termsLog` — "দাম ও শর্ত"-এ সীমা / দিন / বাকি বন্ধ / ছাড় / মেমো বদলালে কে, কবে, কী)।
8. **দাম ও শর্ত** — বাকির সীমা আর দিন (সেভ), বাকি বন্ধ / চালু, সব সময়ের ছাড় (০–৫%), মেমো WhatsApp / SMS, অ্যাপে আসার দাওয়াত।

**খুঁজে পাওয়া:** যেখানে ফার্মেসির নাম দেখায়, সেখানেই চাপলে এই পাতা — আমার ফার্মেসিগুলো (সারি / নাম), হোমের "আজ কোথায় টাকা তুলবেন", অর্ডারের কার্ড, কার কাছে কত বাকি, ডেলিভারি রুট, ভিজিটের লিস্ট, কেনা-বেচার হিসাবে ফার্মেসি খুললে "পুরো পাতা"। সব ট্যাব একসাথে দেখা যায় (ফোনে লাইনে নামে, "আরও"-তে লুকানো নয়); খোলা ট্যাব লিংকে থাকে (`?tab=`)। আগের ছোট drawer (তালিকার কার্ডই আবার দেখাত) বাদ।

**কিছু আবার হিসাব হয়নি:** বিক্রি / লাভ = কেনা-বেচার হিসাব (`tradeEvents`), বাকি = `dueBuckets` / `creditOf`, স্টেটমেন্ট = Finance `ShopStatement` (এখন `fixed`), ফেরত = Orders `useReturns`, অভ্যাস / অর্ডার কমা = `habitsOf` / `orderingLess`, শর্ট লিস্ট = `openAsks`।

**যাচাই:** Shifa (অ্যাপে) — এখন যা করার ৫টা (অর্ডারের কার্ড DL-1, PO-79 পাঠানো বাকি, Ceevit চেয়েছিল, দাম চেয়েছে, ২টা ফেরত ৳১৮৯), অর্ডার PO-79 / PO-77, ৮টা ওষুধ (Seclo ১৯১ বক্স …), স্টেটমেন্ট এখন বাকি ৳১৮,৫০০ = কার্ড, ফেরত ২টা, চ্যাট, শর্ত। Popular (অ্যাপে নেই) — ফোন / WhatsApp, ভিজিট, "অর্ডার নিন" Popular বাছা। Lakeside — "Lakeside Pharma, Mirpur 2" নামের অনুরোধও মেলে। ফোন + ল্যাপটপ, console পরিষ্কার।

> ফোনে পাতার ট্যাব (২০২৬-১১-২৬): এক লাইনে পাশে স্ক্রল, কিনারায় আবছা, খোলা ট্যাব মাঝখানে — ৩ লাইনে ভাঙা দেখতে খারাপ লাগছিল। কোনো ট্যাব "আরও"-তে লুকানো নয়।

> **ট্যাবের নাম (২০২৬-১১-২৬):** ওভারভিউ · অর্ডার · ওষুধ · পেমেন্ট · রিটার্ন ও ক্লেইম · হিস্ট্রি · ক্রেডিট ও ডিসকাউন্ট — "অর্ডার"-এর মতো, ব্যবসায় যে ইংরেজি শব্দ সবাই বলে সেটাই বাংলা অক্ষরে (উপরের লেখায় পুরোনো নামগুলো এই ক্রমে: সারাংশ → ওভারভিউ (মালিক: "সামারি na overveiw"), কী কী নেয় → ওষুধ (মালিক: "প্রোডাক্ট na osud"), টাকা → পেমেন্ট, ফেরত ও দাবি → রিটার্ন ও ক্লেইম, ইতিহাস → হিস্ট্রি, দাম ও শর্ত → ক্রেডিট ও ডিসকাউন্ট)।

> **মাথার নকশা (২০২৬-১১-২৬):** core Customer Details-এর মতো — সাদা মাথার কার্ড (নামের অক্ষর, নাম, ব্যাজ, এলাকা/ফোন, ৪টা কাজ) + সাদা ট্যাব বার (আইকন + নাম, খোলাটা গাঢ়)। ট্যাবের ভেতরের ফিল্টার সবসময় নিজের কার্ডের মাথায়, ছোট চিপে।

> **অর্ডার ও হিস্ট্রির তালিকা (২০২৬-১১-২৬):** একটা ফার্মেসির অর্ডার বছরে ১০০+ হয় — তাই ছোট চিপ নয়, সাইটের একই তালিকা-নিয়ম (docs/cross/tables-filters.md): কার্ডের মাথায় `DataTableFilters` (খুঁজুন · অবস্থা/কী · কবে), `DataTable` + `mobileCard`, `DataTablePagination` (অর্ডার ২৫/৫০/১০০, হিস্ট্রি ৫০/১০০/২০০)। আসল বিল্ডে `useLocalTable`-এর জায়গায় API (`?status=&from=&to=&q=&page=`)।

> **পুরো খাতা, ভুল ঠিক করা, প্রতিটা লিস্টের বিস্তারিত (২০২৬-১১-২৭):**
> - **পেমেন্ট** = এই মাসের স্টেটমেন্ট · খোলা বিল (চাপলে বিল) · **পুরো খাতা — শুরু থেকে** (`shopLedger.js`): শুরুর বাকি → প্রতিটা বিল / টাকা / ক্রেডিট নোট, চলতি বাকি, শেষটা = এখনকার বাকি। যে টাকা এখনো গোনা হয় না (ফার্মেসির "ঠিক আছে"-র অপেক্ষায়, চেক ব্যাংকে, চেক ফেরত, ভুল — বাতিল) সেটা কাটা দাগে দেখায়, বাকি নড়ায় না — বাকির নিজের নিয়মেই। ফিল্টার: কী (বিল · টাকা · ক্রেডিট নোট · ঠিক করা / অপেক্ষায় / বাতিল) · কবে; প্রিন্ট।
> - **ভুল — ঠিক করুন** (`sup_fixEntry`, বিল বা টাকা চাপলে): ঠিক অঙ্ক + কারণ (ভুল অঙ্ক লেখা · দুবার লেখা · অন্য ফার্মেসির · অন্য কারণ) বা "পুরো বাতিল"। আগে দেখায় "বাকি ৳X → ৳Y হবে, ফার্মেসিকে SMS যাবে"। রেকর্ডে `fixes[]` থাকে, মোছা হয় না। অ্যাপে যুক্ত ফার্মেসিতে নয় (দুই খাতা এক) — বিলে ক্রেডিট নোট, টাকায় ফার্মেসির "মেলেনি"। শুধু মালিক / হিসাবের অনুমতি।
> - **এডিট** (মাথায় ফোনের পাশে): নাম · ফোন · এলাকা · ঠিকানা; বদল হিস্ট্রিতে "এডিট — ফোন: পুরোনো → নতুন"।
> - **চাপলে বিস্তারিত** (`RecordDrawer.jsx`): অর্ডার · বিল · টাকা · ক্রেডিট নোট · রিটার্ন · ওষুধ (তার প্রতিটা বিল)। অর্ডার, ওষুধ, খাতা, রিটার্ন, হিস্ট্রি — সব লিস্ট থেকে।
> - **ওষুধ** আর **রিটার্ন ও ক্লেইম** এখন সাইটের একই তালিকা-নিয়মে (ফিল্টার · টেবিল · পাতা); ওষুধে কবে = সব সময় ডিফল্ট, কোম্পানি ফিল্টার। ক্রেডিট নোট রিটার্ন ট্যাব থেকে সরে খাতায় (ওগুলো বাকি থেকে টাকা কমা)।
> - সবার জন্য আলাদা পাতা আগের মতো: অর্ডার, কার কাছে কত বাকি, টাকা আদায়, ইনভয়েস, স্টেটমেন্ট, **খাতা** (এখন দোকান বাছলে সেই দোকানের নিজের বাকি), কেনা-বেচার হিসাব।

## তিন ধাপ (২০২৬-১১-২৭)

লাইনের মূল বাটন (বাকি দিন পার → "টাকা নিন", না হলে "অর্ডার নিন") · লাইন বা যেকোনো পাতায় ফার্মেসির নাম → "এক নজরে" ড্রয়ার (`PharmacyPeek.jsx`, একটাই host — supplier shell-এ) · পুরো পাতা। ড্রয়ার আর পাতা একই হিসাব `pharmacyBook.js` (pharmacyData + pharmacyTodo)। ড্রয়ার: ৪ কাজ · ৪ সংখ্যা · ≤৩ এখন যা করার · আবার লাগার সময় → অর্ডারে বসান · শেষ ৫টা বিল ও টাকা।
