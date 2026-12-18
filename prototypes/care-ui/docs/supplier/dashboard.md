# ড্যাশবোর্ড / Supplier dashboard (+ profile claim)
**Portal:** Supplier · **Menu:** ড্যাশবোর্ড · **Routes:** `/supplier` · **Who:** all supplier roles · **Plan/add-on:** free · **MVP phase:** 2

## 1. What it does
Today at a glance for a distributor: new demand (urgent first), open offers waiting, orders to dispatch, deliveries waiting for the pharmacy to "মাল বুঝে নিন", total receivable (ফার্মেসির বাকি) and collections today, team visits today. If the supplier profile is not yet claimed, a banner **"আপনার সাপ্লায়ার প্রোফাইল দাবি করুন"** walks them through an OTP claim that links the records pharmacies already keep about them.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Claim banner (unclaimed) | "১২টি ফার্মেসি আপনাকে তাদের খাতায় রেখেছে" | "দাবি করুন" |
| Claim Modal steps | 1 phone → 2 OTP ("আবার পাঠান") → 3 pick relationships (saved-as name, pharmacy, area, purchases, phone match) → 4 done | "OTP পাঠান", "N টি সম্পর্ক যুক্ত করুন" |
| KPIs | আজ বিক্রি (ইনভয়েস) · আজ আদায় (+ নিশ্চিতের অপেক্ষায়) · বাজারে বাকি (+ সীমা পার দোকান) · আজকের ডেলিভারি | tap → page |
| আজকের কাজ (`SupplierTasks`) | the distributor's day in order, auto-done from data, progress %: চাহিদায় দাম দিন (নতুন + জমা চাহিদা) → অর্ডার প্যাক করে পাঠান (count + ৳) → ডেলিভারি রুট (stops left + who) → আজ টাকা তুলুন (shops + ৳) → কম স্টক — কোম্পানিতে অর্ডার দিন → কোম্পানিতে ফেরত/মেয়াদের দাবি পাঠান → রাতে MR-এর টাকা জমা নিন → ফার্মেসির নিশ্চিতের অপেক্ষায়; open items first. Header button "অর্ডার নিন" | tap → page |
| আজ কোথায় টাকা তুলবেন (`CollectRound`) | shops with dues: over credit limit first, then older than credit days, then biggest; "✓ অ্যাপে" for shared-book shops | কল · টাকা নিন (inline amount + নগদ/bKash/ব্যাংক → `sup_recordCollection`; app shops confirm first) |
| আজকের হিসাব (`DaySummary`) | today's invoices; confirmed collections by method; by person ("কার হাতে কত — রাতে জমা দেবে"); amount still waiting for pharmacy confirmation | — |
| Demand list / Orders card | newest requests; recent POs | → Demand feed / Orders |

## 3. User flows
1. Unclaimed supplier opens portal (from invite SMS) → banner → phone 01712-345678 → OTP → sees 12 relationships (Rahman Medicine @ Shifa 46 purchases, Rahman Enterprise @ Lakeside 12, …; one without phone match unticked) → picks → `sup_claim(linkIds)` → profile `claimed`, links marked, admin claim CL-21 approved, audit "Supplier claimed via OTP — N relationship linked" → toast "পুরোনো হিসাব অক্ষত".
2. Claimed supplier, a normal day: morning → আজকের কাজ "চাহিদায় দাম দিন ৪" → Demand feed → offers · "অর্ডার প্যাক করে পাঠান ১" → Orders → dispatch · MR on the round → "আজ কোথায় টাকা তুলবেন" (Maa Pharmacy ১৩ দিন পুরোনো first) → কল / টাকা নিন ৳5,000 নগদ → evening "আজকের হিসাব": নগদ ৳…, "MR ৳…" to hand in. Shops on the app: invoices appear when they receive goods and collections when they pay — nothing typed twice.

## 4. Business rules
- Claim needs OTP to the phone pharmacies saved; relationships without phone match need manual confirmation (or admin review).
- Linking changes no amounts; pharmacies are notified that their supplier is now on the platform and may connect.
- KPI "বাজারে বাকি" = Σ outstanding of book rows; "আজ আদায়" = today's collections that are confirmed (or from shops not on the app); pending ones are shown separately and never counted until the pharmacy says "ঠিক আছে".
- Collection order: over credit limit (`creditOf`) → older than credit days (since last order) → largest due.
- Urgent = request `urgent = true` and visibility includes this supplier.

## 5. Data (tables & key columns)
`supplier_profiles` (= `sup_profile`: organization_id, code, owner, phone, address, licence, trade_licence, licence_expiry, companies json, min_order, credit (bool), delivery_days, notify json, claimed_at), `supplier_relationship_candidates` (= `sup_relationships`: id, saved_as, pharmacy_org_id, area, purchases, phone_match, linked), `org_claims`, plus read models of requests/POs/collections.

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/supplier/dashboard` | — | KPIs, urgent demand, orders, team today | supplier user |
| GET | `/api/v1/supplier/claim/candidates` | — | relationships | owner (unclaimed) |
| POST | `/api/v1/supplier/claim/otp` | `{ phone }` | sent | public/owner |
| POST | `/api/v1/supplier/claim` | `{ code, link_ids[] }` | profile + linked count | owner (`sup_claim`) |

## 7. Backend responsibilities (not visible on screen)
- Candidate list built from tenant supplier rows matching phone/name (growth leads job).
- Claim transaction: profile claimed + candidate links + `org_claims` approved + `suppliers.central_supplier_id` on each pharmacy's row; after commit `SupplierClaimed` → notify those pharmacies.
- Audit actor "System" for OTP claims.
- Dashboard counts cached 60 s per tenant.

## 8. Integrations with other modules
Admin Network Growth (claims, leads), pharmacy suppliers (connect request), demand feed, orders, finance, team.

## 9. Edge cases
- Wrong OTP 5× → lock 15 min.
- A relationship belongs to a different "Rahman" → leave unticked; pharmacy can later connect manually.

## 10. Open questions
- Should a claim without any phone match require admin approval always?

## 11. Prototype reference
`src/portals/supplier/Dashboard.jsx` (`dayNumbers`, `SupplierTasks`, `CollectRound`, `DaySummary`), `src/mock/supplierSync.js` (`OUR_OUTLET`), `business.js` (`sup_profile`, `sup_relationships`, `sup_claim`, `adm_claims` CL-21), `src/portals/supplier/util.js`.


## আপডেট ২০২৬-১১-১৬ — হোম ছোট (ফার্মেসির হোমের নিয়মে)
নিয়ম: প্রতিটা কাজের একটাই দরজা — [../cross/ui-by-permission.md](../cross/ui-by-permission.md)।
- সাপ্লায়ারের হোমে বোতামের সারি নেই, আর লাগবেও না: "অর্ডার নিন" ওপরে (অনুমতি থাকলে), বাকি সব কাজ "আজকের কাজ"-এর লাইনে, টাকা তোলা "আজ কোথায় টাকা তুলবেন"-এ।
- **এখন হোম:** শুভেচ্ছা + "অর্ডার নিন" → (MR) নিজের টার্গেট → (হিসাবের অনুমতি) আজকের টাকা · বাজারে বাকি → আজকের কাজ + আজ কোথায় টাকা তুলবেন → (মালিক / টিম) টিমের গতি → (মাঠের লোক) "আজ তোলা টাকা অফিসে জমা দিন"।
- **সরানো:**
  - "N ফার্মেসি আপনাকে সাপ্লায়ার হিসেবে…" ব্যানার — এখন শুধু প্রোফাইল দাবি না হওয়া পর্যন্ত (তখন এটা একটা কাজ)।
  - "আজকের ডেলিভারি" টাইল — "আজকের কাজ"-এর "ডেলিভারি রুট" লাইন একই কথা বলে।
  - "আজকের হিসাব" (মাধ্যম অনুযায়ী আদায়, কার হাতে কত, রাতে MR-এর টাকা জমা নেওয়া) → **"আজ" পাতার নিচে** (`SupplierToday.jsx` → `DaySummary`, Dashboard.jsx থেকে export)। আজকের বিক্রি আর আদায় হোমের প্রথম টাইলেই আছে। "রাতে MR-এর টাকা জমা নিন" কাজ এখন `/supplier/today#handover`-এ নিয়ে যায়।
- **যাচাই:** হোমে ব্যানার (প্রোফাইল দাবি হয়নি বলে এখনো দেখায় — ঠিক), ডেলিভারি টাইল আর আজকের হিসাব নেই; নমুনা নগদ আদায় দিলে "আজ" পাতায় "আজকের হিসাব" আর "জমা নিন ৳৫,০০০" আসে, `#handover` আছে (নমুনা সরিয়ে ফেলা হয়েছে); ফোনে পাশে বেরোয় না; build পাস।
