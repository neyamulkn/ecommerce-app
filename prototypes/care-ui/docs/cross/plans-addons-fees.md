# প্ল্যান, অ্যাড-অন ও প্ল্যাটফর্ম ফি / Plans, add-ons & fees
**Portal:** Admin (owner of the rules) + every portal (reads them) · **Menu:** Admin → বিলিং → ফি ও প্ল্যান (`/admin/fees`), প্ল্যান ও অ্যাড-অন (`/admin/billing?tab=plans`); Pharmacy → সেটিংস → সাবস্ক্রিপশন; Doctor → আয় (plan); Patient → আমি (membership) · **Who:** Admin Finance/Super Admin edit; all read · **Plan/add-on:** — · **MVP phase:** 1 (pharmacy plans + add-ons), 3 (booking fees)

## 1. What it does
One source of truth for **plan prices, add-on prices, booking fees, the free-booking quota, refund rules and the launch offer**. No price or fee is hard-coded in any portal: every screen reads `adm_fees` through helper functions (`feesOf`, `plansFor`, `bookingFeeFor`, `feeRule`). The owner's rule: **ONE platform fee per booking, never both sides.**

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Admin `/admin/fees` tab "ফি ও প্ল্যান" | Edit every field of `FEE_FIELDS` grouped: who pays, plan prices, refund rules, launch offer; live "উদাহরণ" panel computed by `feeRule` | "সেভ" (confirmAsk) |
| tab "অটোমেশন" | What `AutoRunner` did and would do now; demo "নতুন মাস" quota reset | `fee_resetQuota` |
| tab "কী কী বদলেছে" | `adm_feeLog` — who, when, from → to | view |
| Admin billing "প্ল্যান ও অ্যাড-অন" | Plan limits (outlets, staff, SKUs; 0 = unlimited), features text, add-on price/unit/active count | inline edit |
| AppShell plan sheet | Pharmacy plans with price from `planPrice`, add-on toggles | "আপগ্রেড" / add-on on-off (owner only) |
| Booking confirm (doctor/pharmacy/patient) | Shows the fee snapshot line with reason note and upsell | pay & book |

## 3. User flows
1. **Admin changes a fee:** edits `fee.patient` ৳20 → ৳15 → "সেভ" → confirm → `fee_save(next)` computes `diffFees` → one `adm_feeLog` row + one `adm_audit` row → applies to **new bookings only** (old bookings keep `appointments.bookingFee` snapshot).
2. **Pharmacy (Starter) books a Pro doctor:** `bookingFeeFor(s, { doctorId, bookerType: 'pharmacy', bookerId })` → quota left 3/5 → reason `quota`, amount ৳0, note "এই মাসের ফ্রি বুকিং — এরপর বাকি ২/৫" → booking saved → `chargeQuota` increments `fee_usage.byBooker[shifa]`.
3. **Patient (Free) books a Free doctor:** reason `doctor` → patient pays only the listed fee; doctor's payout has 10% commission (`commissionRate` 0.10 snapshot on the consult).
4. **Launch offer on:** every fee ৳0, reason `launch`, note "লঞ্চ অফার — dd/mm/yyyy পর্যন্ত সব ফি মাফ".
5. **Owner upgrades plan:** plan sheet → "আপগ্রেড" → real app: bKash/Card checkout → on success `PlanChanged` → menu unlocks; trial flag cleared.
6. **Owner turns on add-on:** toggle → "Add-on চালু — পরের বিলে যোগ হবে" (pro-rated on next invoice).

## 4. Business rules
**The fee rule (`feeRule`)** — inputs: listed fee, doctorPaid (doctor on ডাক্তার প্রো / provider on প্রোভাইডার প্লাস), bookerType (patient | pharmacy | referrer), bookerPaid, quotaLeft:
1. Launch offer active (on and today ≤ until) → nobody pays (`launch`).
2. Listed fee ≤ 0 (free follow-up) → `free`.
3. Doctor on Free → **only the doctor pays**: commission = round(fee × commissionPct%) from the payout; booker pays exactly the listed fee (`doctor`).
4. Doctor subscribed and booker subscribed → nobody pays (`plan`).
5. Doctor subscribed, booker = pharmacy Starter with quota left → ৳0 (`quota`), counts one.
6. Otherwise booker pays the convenience fee: patient `fee.patient` (label "সুবিধা ফি"), pharmacy `fee.pharmacy`, referring doctor/provider `fee.referrer` (label "প্ল্যাটফর্ম বুকিং ফি") (`charged`) + upsell line.
- Gateway charges are absorbed by the platform. Fee snapshot stored on the booking: `{ amount, label, note, reason, plan, payer, bookerId, commissionRate, commission, quota?, upsell, refunded? }`.
- **Quota:** `pharmacyFreeQuota` (5) per Starter pharmacy per calendar month; `fee_usage = { month 'YYYY-MM', byBooker }` — a new month reads as 0 (no job needed); refunded/no-show quota bookings give the count back (`chargeQuota(…, -1)`).
- **Refund rules:** `refund.creditMonths` (6) credit validity; `refund.refundDays` ("৩–৭ কর্মদিবস") text; `refund.autoCancelMin` (15) nobody joined → auto-cancel + full refund; `refund.noShowWarn` (2 per 30 days) doctor no-shows → admin warning.
- Doctor no-show → full refund to source or patient credit (patient's choice); patient no-show → 50% charged (current code; brief says "doctor's policy"); auto-cancel → full refund to source. Patient credit only from refunds — **no wallet top-up**.
- **Booker cancel / time change (2026-11-14):** Admin → ফি ও প্ল্যান → "বুকিং বাতিল ও সময় বদল" = default + limit (`adm_fees.change`: freeHours 2 / max 6, lateCutPct 0% / max 50%, maxMoves 2); each doctor chooses inside the limits (Doctor → সময় ও ফি). Inside the free window = full refund; later = doctor keeps the cut %; moving is always free; nothing after the start time. Helpers `changePolicyOf`, `changeRules`; actions `appt_cancel`, `appt_move`.
- Plan prices (demo): doctor_pro ৳999, provider_plus ৳299, patient_plus ৳99, patient_care ৳299, pharmacy_starter ৳500, pharmacy_pro ৳1000, pharmacy_enterprise ৳1500 per month.
- Pharmacy plan limits (`adm_plans`): Starter 1 outlet / 3 staff / 2,000 SKUs; Pro 3 / 10 / 10,000; Enterprise unlimited (0). Feature gates in menus: Pro → Quotations, Prescriptions & AI Care group, Network & Orders group, Rx bottom-nav; Enterprise → Transfers.
- Add-ons (pharmacy): `ai_scan` ৳300/mo, `ai_care` ৳500/mo, `sms` ৳350 per 1000 SMS (admin: ৳0.35/SMS), `learning` ৳200/mo, `ai_business` ৳400/mo, `accounting` ৳600/mo (admin list says ৳400 — see open questions); admin-only `whatsapp` ৳0.9/message, `sup_insights` ৳1500/mo (supplier).
- Pharmacy "পরামর্শ সেবা ফি" (`pc_careSettings`) is the pharmacy's own income, default off, ৳30 — the platform takes nothing.
- Only the owner changes the plan; other roles send an upgrade request.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `fee_settings` (single row, versioned) | id, version, commission_pct, fee_patient, fee_pharmacy, fee_referrer, pharmacy_free_quota, prices (json), refund_credit_months, refund_days_text, auto_cancel_min, no_show_warn, launch_on, launch_until, effective_from, created_by | keep every version; bookings store `fee_settings_version` |
| `fee_setting_changes` (= `adm_feeLog`) | id, at, actor_id, changes json [{label, from, to}] | append only |
| `plans` | id, audience (pharmacy/doctor/provider/patient), key, name, price, limits json (outlets, staff, skus), features json, active | price mirrors fee_settings.prices |
| `addons` | key, name, price, unit (month/SMS/message), active | |
| `subscriptions` | id, subscriber_type (organization/doctor/patient), subscriber_id, plan_key, status (trial/active/expired/suspended), trial_ends_at, renews_at, cancelled_at | one active per subscriber |
| `subscription_addons` | subscription_id, addon_key, on, since | |
| `booking_fee_usages` (= `fee_usage`) | organization_id, month, used | unique (organization_id, month) |
| `appointment_fee_snapshots` | appointment_id, amount, label, note, reason, plan, payer, booker_type, booker_id, commission_rate, commission, refunded | or json column `booking_fee` on appointments |
| `automation_logs` (= `adm_autoLog`) | id, at, kind (cancel/credit/overdue/noshow/quota), text, ref | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/fees` | — | current settings (public subset) | auth |
| GET | `/api/v1/fees/quote` | `doctor_id, booker_type, booker_id, fee` | fee snapshot (`bookingFeeFor`) | auth |
| GET | `/api/v1/plans?audience=pharmacy` | — | plans with price + line | public |
| PUT | `/api/v1/admin/fees` | full settings | `{ version, changes[] }` | admin Finance/Super |
| GET | `/api/v1/admin/fees/log` | — | change rows | admin |
| GET | `/api/v1/admin/automation` | — | pending (findAutomation) + log | admin |
| POST | `/api/v1/admin/automation/quota-reset` | — | 204 (demo/support) | Super Admin |
| PATCH | `/api/v1/admin/plans/{id}` / `/admin/addons/{key}` | limits, features, price | row | admin Finance |
| POST | `/api/v1/pharmacy/subscription/upgrade` | `{ plan, method }` | checkout url / status | owner |
| POST | `/api/v1/pharmacy/subscription/addons/{key}` | `{ on }` | subscription | owner |

## 7. Backend responsibilities (not visible on screen)
- `FeeService::quote()` is a pure function of (settings version, doctor plan, booker plan, quota) — identical to `feeRule`; unit-test every branch with the admin "উদাহরণ" table.
- Booking transaction: lock `booking_fee_usages` row (`SELECT … FOR UPDATE`) → quote → store snapshot → increment quota → commit. Refund decrements in the same transaction as the refund.
- Fee changes are versioned; never mutate an old version.
- Plan limits enforced in Services (adding a 4th staff on Starter → 422 "প্ল্যানের সীমা শেষ — আপগ্রেড করুন").
- Jobs: `SubscriptionInvoiceJob` (daily), `TrialEndingReminderJob`, `AutoCancelUnjoinedConsultJob` (every minute), `CreditExpiryReminderJob` (daily), `DoctorNoShowWarningJob` (daily) — see `backend/jobs-scheduler.md`.
- Events: `FeeSettingsChanged` → audit + cache bust; `PlanChanged`, `AddonToggled` → access cache bust + invoice line.
- Audit: every save (`adm_audit` "ফি ও প্ল্যান: …").

## 8. Integrations with other modules
Doctor booking (`doc_bookSpecialist`, `bookAppointment`), patient booking, Care Desk "ডাক্তারে পাঠান", doctor earnings (`feeSplit`, `platformRateOf`), patient credits/refunds, AppShell plan sheet, landing role pages (prices), admin billing/marketplace/reports.

## 9. Edge cases
- Launch offer ends mid-day → compare against Asia/Dhaka date.
- Doctor upgrades after a booking → old booking keeps commission snapshot (`doc_setPlan`: "applies to NEW bookings").
- Quota booking cancelled → quota returned only if `bookingFee.reason = quota` and not already refunded.
- Admin sets commission to 0 and fee to 0 → valid (free platform).

## 10. Open questions
- Final fee amounts and commission % — all labelled "নমুনা — চূড়ান্ত নয়".
- Patient no-show policy: fixed 50% (code) vs per-doctor policy (CARE_BRIEF_2).
- `accounting` add-on price ৳600 (pharmacy settings) vs ৳400 (admin add-ons); plan limits differ between `PLANS` (Starter 2 users, Pro 1 outlet/8 users) and `adm_plans` (Starter 3 staff, Pro 3 outlets/10 staff) — pick one source.
- Partner commission: fixed ৳240 per paid Starter (code) vs rule "30% of first month" (`adm_commissionRules.cm4` → ৳150).
- Pro-rating on mid-month upgrades/downgrades.

## 11. Prototype reference
`src/mock/slices/fees.js` (`DEFAULT_FEES`, `feesOf`, `plansFor`, `currentPlan`, `quotaOf`, `feeRule`, `bookingFeeFor`, `chargeQuota`, `refundRules`, `creditExpiry`, `FEE_FIELDS`, `diffFees`, actions `fee_save`, `fee_logAuto`, `fee_resetQuota`, `fee_markAuto`), `src/portals/admin/FeesPlans.jsx`, `src/ui/AutoRunner.jsx`, `src/mock/slices/pharmacyStock.js` (`PLANS`, `ADDONS`, `stk_plan`, `stk_addons`), `src/mock/slices/business.js` (`adm_plans`, `adm_addons`), `session.js` (`sessionUpgrade`, `sessionToggleAddon`).

## 12. পরিকল্পনার নিয়ম আর ব্যবহারের মিটার (২০২৬-১১-১৭, মালিক)
**নিয়ম (সব পোর্টালে একই):**
- প্রতিটা পোর্টালের নিজের প্ল্যান। সব ফ্রি নয় — SMS, AI আর বড় অটোমেশনে আসল খরচ আছে।
- প্ল্যান শুধু বাড়তি জিনিস খোলে / বন্ধ করে; রোজের কাজ সব প্ল্যানে চলে; প্ল্যান যেকোনো সময় বদলানো যায়, হিসাব মোছে না।
- অন্য পক্ষ যা ব্যবহার করে (ফার্মেসি ↔ সাপ্লায়ার ↔ ডাক্তার), তা এক পক্ষের ছোট প্ল্যানে আটকায় না — যে প্রো নেয়, সে পুরো সুবিধা পায়।
- প্ল্যান সাজানো হবে মেনু / ফিচার ধরে, Admin থেকে (সাপ্লায়ারে আগেই আছে: Admin → ফি ও প্ল্যান → সাপ্লায়ারের প্ল্যান)।

**ক্রম:** ১) এখন — সব ফিচার তৈরি, নমুনা ডেটা আর ব্যবহারের মিটার ✅ · ২) পোর্টাল ধরে ফিচার শেষ করা · ৩) খরচ দেখে প্রতিটা পোর্টালের প্ল্যান Admin-এ বসানো (শুধু সংখ্যা আর টিক)।

**ব্যবহারের মিটার (`lib/usage.js`, `mock/slices/usage.js`):**
- শুধু গোনে, কিছু আটকায় না। কেউ দেখে না — শুধু Admin।
- নিজে থেকে গোনা হয় (store-এ এক জায়গায়): যে SMS সত্যিই গেল (SMS wallet যা পাঠাল), আর প্রতিটা অটোমেশন চলা (`adm_autoLog`)।
- AI-এর জায়গায় এক লাইন `meter(account, 'ai:…')`: প্রেসক্রিপশন পড়া (POS), সাপ্লায়ারের বিল পড়া, বাকির খাতা পড়া, ব্যবসার AI সহকারী, সাপ্লায়ার খোঁজার AI, চ্যাট থেকে অর্ডার (সাপ্লায়ার / মাঠের খাতা), ডাক্তারের AI Rx খসড়া। **এখনো যোগ বাকি:** কাউন্টারে রোগী সেবা (Care Desk AI), রোগীর "ওষুধ জানুন" — নমুনা ডেটায় আছে, আসল কাজে গোনা পরে।
- **নতুন খরচের ফিচার বানালে নিয়ম:** যেখানে খরচ হয় সেখানে `meter()` — আর কিছু নয়।
- নমুনা: ১৫টা অ্যাকাউন্ট (ছোট / মাঝারি / বড় ফার্মেসি, ডাক্তার, সাপ্লায়ার, মাঠের খাতা, পল্লী চিকিৎসক, সব রোগী), ৩ মাস, এই মাস অর্ধেক চলা।
- **Admin → ফি ও প্ল্যান → ব্যবহার ও খরচ:** (১) প্ল্যান ধরে — গড় খরচ বনাম দাম, কত থাকে / লোকসান; (২) কে কত — অ্যাকাউন্ট ধরে খরচ আর বড় ব্যবহার; (৩) প্রতি ইউনিটের খরচ (নমুনা, বদলানো যায়)।
- নমুনা থেকেই দেখা যাচ্ছে: এন্টারপ্রাইজ ফার্মেসিতে খরচ প্রায় দামের সমান (৳৪৯ থাকে) — AI-এর সীমা বা দাম ঠিক করতে হবে; রোগীদের "ওষুধ জানুন" AI সবচেয়ে বড় ফ্রি খরচ।

## 13. ফ্রি প্ল্যানে অল্প করে AI — দিনে / সপ্তাহে (২০২৬-১১-১৭, মালিক)
- ফ্রি / ছোট প্ল্যানেও AI থাকে, কিন্তু সীমা আছে — যেমন দিনে ৩টা রোগী যাচাই। মানুষ চেখে দেখে আগ্রহী হয়। শেষ হলে সেই দিন (বা সপ্তাহ) আর পায় না, পরের দিন আবার পায়। প্রো প্ল্যান বা অ্যাড-অন নিলে সীমা নেই। **জরুরি লক্ষণ যাচাই সবসময় ফ্রি।**
- নিয়ম এক জায়গায় (`lib/allowance.js`), পর্দায় একই দুই জিনিস (`ui/FreeAllowance.jsx`): "আজ ফ্রি বাকি ২/৩" লাইন, আর শেষ হলে "আজকের ৩টা ফ্রি … শেষ — কাল সকালে আবার পাবেন। … নিলে সীমা নেই।"
- গোনা হয় ব্যবহারের মিটার থেকেই (দিন ধরে `use_day`) — আলাদা হিসাব নেই। সপ্তাহ = শনিবার থেকে।
- নমুনা সীমা (Admin → ফি ও প্ল্যান → ব্যবহার ও খরচ → "ফ্রি প্ল্যানে কতটুকু AI" থেকে বদলায়):
  - রোগী (ফ্রি): AI যাচাই দিনে ৩ (আগে মাসে ৩ ছিল), ওষুধ জানুন দিনে ৫।
  - ফার্মেসি (অ্যাড-অন ছাড়া, যেকোনো প্ল্যান): প্রেসক্রিপশন পড়া দিনে ৩, রোগী সেবা AI দিনে ৩, সাপ্লায়ার খোঁজার AI দিনে ১০ মেসেজ, ব্যবসার সহকারী দিনে ৩, সাপ্লায়ারের বিল পড়া সপ্তাহে ২, বাকির খাতা পড়া সপ্তাহে ১।
  - ডাক্তার (ফ্রি): AI Rx খসড়া দিনে ৩। পল্লী চিকিৎসক (ফ্রি): ওষুধ জানুন দিনে ৫।
  - সাপ্লায়ার (স্টার্টার): চ্যাট থেকে AI অর্ডার দিনে ৩। মাঠের খাতা: দিনে ২।
- যেখানে চালু: রোগীর AI (চ্যাট আর ধাপে ধাপে দুটোই), POS-এর প্রেসক্রিপশন স্ক্যান আর "রোগীর সমস্যা? (AI)" (আগে অ্যাড-অন ছাড়া 🔒 দেখাত কিন্তু খুলত — এখন সত্যিই দিনে ৩টা), কাউন্টারের Care Desk, সাপ্লায়ার খোঁজার AI, ডাক্তারের AI খসড়া, সাপ্লায়ার / মাঠের খাতার চ্যাট-অর্ডার। **বাকি:** বিল / খাতা পড়া আর ব্যবসার সহকারীর পর্দায় এখনো অ্যাড-অন তালা (গোনা চলছে) — পোর্টাল ধরে কাজের সময় একই লাইন বসবে।
- SMS-এর মাসিক ফ্রি আগে থেকেই আছে (প্ল্যানের SMS, §SMS wallet)।

## 14. প্ল্যান ও মেনু — প্রতিটা পোর্টাল আলাদা, Admin থেকে (২০২৬-১১-১৭)
- **Admin → ফি ও প্ল্যান → "প্ল্যান ও মেনু":** পোর্টাল চিপ — ফার্মেসি · ডাক্তার · পল্লী চিকিৎসক · সাপ্লায়ার। প্রতিটায় প্ল্যানের নাম আর দাম, আর প্রতিটা মেনুর পাশে:
  - বাড়তি জিনিস → "সব প্ল্যানে / প্রো থেকে / …" — চাপলেই বদল, সাথে সাথে চালু, কারো হিসাব মোছে না।
  - রোজের কাজ / অন্য পক্ষ যা ব্যবহার করে → 🔒 সব প্ল্যানে (বদলানো যায় না)।
  - AI → "অ্যাড-অন · দিনে অল্প ফ্রি" (§13)।
- নিয়ম এক ফাইলে: `lib/planMenus.js` (`PORTAL_PLANS` — প্রতিটা পোর্টালের প্ল্যান, কোনগুলো বাড়তি `extras`, কোনগুলো অন্য পক্ষের `crossSide`; `applyPlanMenu` মেনুতে বসায়)। Admin-এর পছন্দ: `plan_menus`। সাপ্লায়ার নিজের টেবিলেই (`sup_planFeatures`) — একই নিয়ম।
- **একটা বদল (নিয়ম মেনে):** ফার্মেসির "প্রেসক্রিপশন ইনবক্স" আগে প্রো-তে ছিল; ডাক্তার এখানে Rx পাঠান, তাই এখন সব প্ল্যানে। কোটেশন, নেটওয়ার্ক ও অর্ডার আগের মতোই প্রো থেকে।
- ডাক্তার / পল্লী চিকিৎসক: নিজের প্ল্যান (`doc_plans`) দেখে বাড়তি মেনু বন্ধ; লিংক খুললে "প্রো প্ল্যানে আছে — প্ল্যান দেখুন" → আয় পাতায় প্ল্যান। প্ল্যান পাতা (আয়) কখনো বন্ধ হয় না।

## 15. বাস্তবে প্ল্যান যেভাবে চলে (বিশ্লেষণ, সহজ রাখা)
বড় SaaS-গুলোতে (দোকান, ক্লিনিক, হিসাবের সফটওয়্যার) যা কাজ করে, আর আমরা কী নিচ্ছি:
1. **৩টা প্ল্যান, পাশাপাশি টিক দেওয়া তুলনা** — মানুষ মাঝেরটা বেশি নেয়। ✅ (ডাক্তার / পল্লী: ২টা)
2. **ফ্রি / ছোট প্ল্যানেও আসল জিনিসের স্বাদ, সীমা দিয়ে** — দিনে কয়েকটা AI। ✅ §13
3. **শুরুতে ট্রায়াল** (১৪–৩০ দিন বড় প্ল্যান) — শেষে নিজে থেকে ছোট প্ল্যানে, কিছু মোছে না। ✅ (ফার্মেসি প্রো ট্রায়াল, সাপ্লায়ার বিজনেস ট্রায়াল আছে)
4. **উপরে গেলে সাথে সাথে খোলে; নিচে নামলে বাড়তি বন্ধ, ডেটা থাকে** — কেউ ডেটা হারানোর ভয়ে আটকে থাকে না। ✅
5. **ব্যবহার-ভিত্তিক খরচ (SMS, AI) আলাদা প্যাক / অ্যাড-অন** — প্ল্যানের দাম স্থির থাকে, বেশি যে ব্যবহার করে সে বেশি দেয়। ✅ (SMS প্যাক, AI অ্যাড-অন)
6. **টাকা না দিলে:** কয়েক দিন সময় (grace), তারপর শুধু দেখা যায় — নতুন কাজ বন্ধ, পুরোনো সব দেখা ও বের করে নেওয়া যায়; কখনো মুছে ফেলা নয়। ⏳ এখনো বানানো হয়নি (পেমেন্টের সাথে, backend-এর সময়)।
7. **বার্ষিক দামে ছাড়** (যেমন ১২ মাসের দামে ১০ মাস)। ⏳ দাম ঠিক হলে Admin-এ একটা সংখ্যা।
8. **যা করি না (জটিল, বাস্তবে কম কাজের):** প্রতিটা ফিচার আলাদা কিনে প্ল্যান বানানো, দিনে দিনে দাম বদল, একই পোর্টালে ৫–৬টা প্ল্যান।

## 16. প্ল্যানের কার্ড — সব পোর্টালে একই ছাঁদ (২০২৬-১১-১৭)
- `ui/PlanCards.jsx` + `ui/planCardData.js`: প্ল্যান পাশাপাশি (ফোনে নিচে নিচে, "সবচেয়ে জনপ্রিয়" আগে), বড় দাম, ছোট ✓ তালিকা (৬টার বেশি হলে "আরও দেখুন"), একটা বোতাম; উপরে **মাসে মাসে / বছরে একবার · ২ মাস ফ্রি** (বছর = ১০ মাসের দাম); নিচে "সব প্ল্যানে: … · যেকোনো সময় বদলান — কোনো হিসাব মোছে না"।
- লেখা হাতে নয় — Admin-এ যা আছে তা থেকে নিজে আসে: দাম (ফি ও প্ল্যান), প্রথম প্ল্যানে রোজের কাজের এক লাইন, পরের প্ল্যানে "আগেরটার সব, সাথে:" + সেই প্ল্যানের বাড়তি মেনু (প্ল্যান ও মেনু), মাসের SMS, দিনে কতটা ফ্রি AI।
- Admin → ফি ও প্ল্যান → প্ল্যান ও মেনু → **"কার্ডে যা লেখা থাকবে"**: প্রতিটা প্ল্যানের এক লাইন (কার জন্য), সীমা (যেমন "১ আউটলেট · ২ জন"), "সবচেয়ে জনপ্রিয়" — আর নিচে ব্যবহারকারী ঠিক যা দেখবেন তার লাইভ নমুনা। পোর্টাল চিপে রোগীও আছে।
- কোথায়: ফার্মেসি সেটিংস → প্ল্যান ও অ্যাড-অন (অ্যাড-অন নিচে আগের মতো), ডাক্তার / পল্লী চিকিৎসক → আয় (হোমে ছোট "আপনার প্ল্যান" কার্ড থাকে), সাপ্লায়ার সেটিংস (বেছে নিলে আগের মতো নিশ্চিত করার ধাপ), রোগী → আমি → সব প্ল্যান (পেমেন্ট শিট আগের মতো)।

## 17. ফ্রি শেষ হলে — পুরোনো সব থাকে, শুধু নতুন কাজ থামে
- **নিয়ম:** সীমা শুধু নতুন AI কাজ শুরু করা আটকায়। যা আগে হয়েছে (চেক, ফলাফল, স্ক্যান, চ্যাট, কেস, হিসাব) সব দেখা যায়; চলতি কাজের ফলাফল সীমা শেষ হলেও পর্দায় থাকে।
- যাচাই: সপ্তাহের শেষ ফ্রি বিল পড়ার ফলাফল পর্দাতেই থাকল; আবার খুললে "এ সপ্তাহের ২টা ফ্রি বিল পড়া শেষ — শনিবার আবার"। ব্যবসার সহকারী: পুরোনো প্রশ্ন-উত্তর থাকে, শুধু প্রশ্নের ঘরের ওপরে নোট। রোগীর চ্যাট: নতুন চেক বন্ধ, কিন্তু বিপদচিহ্ন লিখলে পুরো চেক চলে (সবসময় ফ্রি)।
- ফার্মেসির সব AI এখন একই নিয়মে: প্রেসক্রিপশন পড়া, রোগী সেবা, সাপ্লায়ার খোঁজা, বিল পড়া, খাতা পড়া, ব্যবসার সহকারী।

## 18. যত খুশি প্ল্যান — Admin থেকে যোগ, এডিট, ক্রম, বাদ (২০২৬-১১-১৭)
- **Admin → ফি ও প্ল্যান → প্ল্যান ও মেনু → পোর্টাল চিপ (ফার্মেসি · ডাক্তার · পল্লী চিকিৎসক · সাপ্লায়ার · রোগী):**
  - **প্ল্যান তালিকা:** প্রতিটা সারিতে ↑↓ (ক্রম), নাম, দাম, "এখন কত জন", ✏️ এডিট; নিচে "+ নতুন প্ল্যান" (সর্বোচ্চ ৫টা); তার নিচে ব্যবহারকারী যা দেখবেন তার লাইভ কার্ড।
  - **এডিট / নতুন (পাশের ড্রয়ার):** নাম, দাম / মাস, দাম / বছর (ফাঁকা = ১০ মাসের), মাসে ফ্রি SMS, কার জন্য, সীমা, নিজে লেখা সুবিধা (এক লাইনে একটা), "নিজে থেকে আসা লাইন" চালু / বন্ধ, সবচেয়ে জনপ্রিয় (একটাই), বোতামের লেখা; সাপ্লায়ারে আরও — কত জন, বাড়তি জনপ্রতি দাম, মাসে নতুন দোকানে অনুরোধ।
  - **বাদ দেওয়া:** শুরুর প্ল্যান বাদ যায় না। অন্যটা বাদ দিলে আগে বাছতে হয় "এই প্ল্যানের মানুষ / মেনু কোথায় যাবে" (আগে থেকে বাছা = ঠিক ছোট প্ল্যানটা) → নিশ্চিত → সবাই সেখানে, মেনুও সেখান থেকে খোলে; কারো হিসাব মোছে না।
- **ক্রমই আকার:** তালিকায় পরের প্ল্যান আগেরটার সব পায়; তালা এখন নাম দিয়ে নয়, ক্রম দিয়ে (AppShell `tierRank` / `planRank`)। নতুন প্ল্যান শুরুতে তার নিচের প্ল্যানের ফ্রি AI পায়।
- **এক জায়গায় দাম:** "ফি ও প্ল্যান" ট্যাবের প্ল্যানের দাম আর SMS বাক্স সরিয়ে লিংক — দাম আর SMS এখন শুধু প্ল্যান এডিটে। সব বদল "কী কী বদলেছে"-তে থাকে।
- কোড: `lib/planList.js` (`DEFAULT_PLAN_LIST`, `planListOf`, `planRankOf`, `usersOnPlan`), store `plan_list` + `plan_upsert` / `plan_move` / `plan_remove` (mock/slices/usage.js), `portals/admin/PortalPlans.jsx` (`PlanList`, `PlanForm`, `MenuPlans`)। যাচাই: ফার্মেসিতে "Pro Plus" যোগ (৳১,২০০, ৬০০ SMS) → Pro আর Enterprise-এর মাঝে → "ডাক্তার নেটওয়ার্ক" তাতে → Pro দোকানে "Pro Plus প্ল্যানে আছে", কার্ডে ৪টা প্ল্যান → বাদ দিলে মেনু Enterprise-এ, লগে লেখা।

## 19. প্ল্যান এক জায়গায়, কার্ডেই এডিট (২০২৬-১১-১৭, মালিকের স্ক্রিনশট দেখে)
- আগে প্ল্যান তিন জায়গায় ছিল (বিলিং-এর পুরোনো Starter/Pro/Enterprise কার্ড, "ফি ও প্ল্যান"-এর একটা ট্যাব, আর তার ভেতরের তালিকা) — এখন **একটাই**: সাইডবার → বিলিং → **প্ল্যান ও অ্যাড-অন**।
- সাইডবারে বিলিং: প্ল্যান ও অ্যাড-অন · ব্যবহার ও খরচ · ফি ও নিয়ম (আগের "ফি ও প্ল্যান" — এখন শুধু বুকিং ফি, অফার, ফেরতের নিয়ম, অটোমেশন, কী কী বদলেছে) · সাবস্ক্রিপশন · ইনভয়েস · কুপন · SMS। ওপরে একটাই ট্যাবের সারি, সব দেখা যায় ("আরও" নেই)।
- **কার্ডই এডিটর:** পোর্টাল চিপের নিচে ব্যবহারকারী যেমন দেখবেন ঠিক তেমন কার্ড; কার্ডে চাপলে / ✏️ = এডিট, ← → = ছোট / বড়, প্রতিটায় "এখন কত জন"; শেষে ড্যাশ-দেওয়া "+ নতুন প্ল্যান" কার্ড। আলাদা তালিকা নেই।
- **নতুন প্ল্যান সহজ:** ড্রয়ারের ওপরে লাইভ নমুনা কার্ড; ধাপ ১ "কোনটার মতো শুরু করবেন?" (দাম, লেখা, SMS কপি) আর "কোথায় বসবে? — X-এর পরে"; ধাপ ২ নাম ও দাম; ধাপ ৩ কার্ডে যা লেখা; বোতাম "প্ল্যান যোগ করুন"। বাদ দিলে আগে থেকে বাছা থাকে ঠিক ছোট প্ল্যানটা (কেউ বিনা টাকায় বড় প্ল্যানে যায় না)।
- "কোন মেনু কোন প্ল্যান থেকে" ভাঁজ করা থাকে — দরকার হলে খুলুন; পাতা ছোট থাকে।

## 20. "এই প্ল্যানে কী কী" — প্ল্যানের ড্রয়ারেই মেনু আর AI (২০২৬-১১-১৭)
- একটা প্ল্যান = একটা ড্রয়ার: নাম, দাম, কার্ডের লেখা, **কোন বাড়তি মেনু / সুবিধা**, **AI-এর সীমা** — সব একসাথে, একবার "সেভ"।
- তালিকায় শুধু বাড়তি জিনিস (রোজের কাজ নয়):
  - ☑ টিক = এই প্ল্যান থেকে খোলে (আর বড়গুলোতেও)। টিক তুললে চলে যায় ঠিক পরের বড় প্ল্যানে; সবচেয়ে বড় প্ল্যানে তোলা যায় না (জানিয়ে দেয়)।
  - ☐ = বড় প্ল্যান থেকে খোলে ("Enterprise থেকে") — টিক দিলে এই প্ল্যান থেকেই।
  - নিচে ধূসর "ছোট প্ল্যান থেকেই আছে" — ট্যাপ করলে শুধু এই প্ল্যান থেকে খুলবে (ছোট প্ল্যানে আর থাকবে না)।
  - 🔒 লাইন: রোজের কাজ আর অন্য পক্ষ যা ব্যবহার করে সব প্ল্যানে — এগুলো তালিকায় আসেই না।
- **AI — এই প্ল্যানে কতটা:** প্রতিটা AI-তে "সীমাহীন / সীমা আছে" + কত বার + প্রতিদিন / সপ্তাহে / মাসে (ডাক্তার: Rx খসড়া, ওষুধ জানুন; পল্লী চিকিৎসক: ওষুধ জানুন; সাপ্লায়ার: চ্যাট থেকে অর্ডার; রোগী: স্বাস্থ্য যাচাই, ওষুধ জানুন)। ফার্মেসিতে AI অ্যাড-অন — ড্রয়ারে শুধু সেই কথা।
- নতুন প্ল্যানেও একই তালিকা — "কোথায় বসবে" অনুযায়ী ছোট / বড় হিসাব হয়; সেভে প্ল্যান তৈরি হয়ে তারপর টিকগুলো বসে।
- বড় তুলনার ছক ("কোন মেনু কোন প্ল্যান থেকে") আগের মতো ভাঁজ করা থাকে — একসাথে সব দেখতে।
- যাচাই (ড্রয়ার): ফার্মেসি Pro-তে লাভ-লোকসান Pro-তে আনা, কোটেশন Enterprise-এ পাঠানো; ডাক্তারে নতুন প্ল্যান + বিশেষজ্ঞ সেখানে + AI Rx সপ্তাহে ৫; সাপ্লায়ার ড্রয়ার; ফোনে ৩৭৫px ঠিক।
- যাচাই: "Pro-এর মতো" শুরু করে "Pro-এর পরে" Pro Plus → Starter → Pro → Pro Plus → Enterprise; কার্ড থেকে বাদ (চলে যাবে Pro-তে); ← → দিয়ে ক্রম বদল আর ফেরানো; ফোনে পাশে সরে না।

## 21. ফার্মেসির প্ল্যানে কী কী — মালিকের অনুমোদিত ভাগ (২০২৬-১১-১৭)
মূল ভাবনা: Starter-এই দোকানের রোজের সব কাজ চলে; Pro নেওয়ার কারণ লাভের হিসাব আর স্টাফ; Enterprise = পরিকল্পনা আর কয়েকটা আউটলেট।

| প্ল্যান | দাম | মানুষ / আউটলেট | SMS / মাস | বাড়তি মেনু |
|---|---|---|---|---|
| Starter | ৫০০৳ | ১ আউটলেট · ২ জন | ১৫০ | সাপ্লায়ার খুঁজুন, বারকোড / লেবেল, রিপোর্ট (দিনের), শিফট বদল |
| Pro (জনপ্রিয়) | ১০০০৳ | ১ আউটলেট · ৮ জন | ৪০০ | + লাভ-লোকসান, হাজিরা-শিফট-বেতন, কোটেশন, বিক্রির গতি ও মৌসুম, মাসিক প্যাকেট, স্বাস্থ্য মাপা, ল্যাব বুকিং, রোগী সেবা রিপোর্ট, নেটওয়ার্ক ও অর্ডার, স্টক নেটওয়ার্ক, ডাক্তার নেটওয়ার্ক |
| Enterprise | ১৫০০৳ | একাধিক আউটলেট · গুদাম | ১০০০ (প্রতি আউটলেট) | + ব্যবসার পরিকল্পনা |

- **সব প্ল্যানে (অন্য পক্ষ নির্ভর করে):** আজকের চেম্বার, ডাক্তার বুকিং (ডাক্তার এই দোকানে বসেন), অনলাইন অর্ডার (রোগী অ্যাপ থেকে পাঠান) — আগের প্রেসক্রিপশন, দাবি-ফেরত, কেনার তালিকা, মেসেজ ইত্যাদির সাথে।
- AI আগের মতো অ্যাড-অন, না কিনলে দিনে অল্প ফ্রি।
- এটা কোডের default (`lib/planMenus.js` → `PORTAL_PLANS.pharmacy.defaults`); Admin ড্রয়ারে যা বদলান সেটাই আগে।
- যাচাই: Starter-এ লাভ-লোকসান তালা ("Pro প্ল্যানে আছে"), আজকের চেম্বার খোলা; Admin কার্ড ও Pro ড্রয়ারে ভাগ ঠিক।

## 22. ডাক্তার আর পল্লী চিকিৎসকের প্ল্যান — মালিকের অনুমোদিত ভাগ (২০২৬-১১-১৭)
ভাবনা: ডাক্তার যত বেশি অ্যাপে, তত বেশি রোগী আর Rx ফার্মেসিতে — তাই ফ্রি উদার, পুরো প্র্যাকটিস চলে। পেইড নেওয়ার কারণ: টাকা বাঁচে (প্ল্যাটফর্ম ফি / রেফার ফি নেই), AI সীমাহীন, বেশি SMS। নতুন কোনো সুবিধা বানানো হয়নি।

| | ডাক্তার ফ্রি | ডাক্তার প্রো ৯৯৯৳ | পল্লী চিকিৎসক ফ্রি | প্রোভাইডার প্লাস ২৯৯৳ |
|---|---|---|---|---|
| রোজের কাজ (সিরিয়াল, রোগী, Rx, ফলো-আপ, সময়, আয়; পল্লী: বাড়িতে দেখা) | ✓ | ✓ | ✓ | ✓ |
| পরামর্শ (কল) | ✓ (১০% প্ল্যাটফর্ম ফি) | ✓ (০%) | ✓ | ✓ |
| বিশেষজ্ঞ / রেফার — সব প্ল্যানে (অন্য ডাক্তার নির্ভর করেন) | ✓ | ✓ | ✓ (প্রো ডাক্তারে প্রতি বুকিং ২০৳) | ✓ (ফি নেই) |
| সহকারী ও অনুমতি | ✓ (চেম্বারে সহকারীই সিরিয়াল চালান) | ✓ | — | ✓ |
| পার্টনার ও বাকি / ডাক্তার হিসাব | — | ✓ | — | ✓ |
| AI | Rx খসড়া দিনে ৩, ওষুধ জানুন দিনে ৫ | সীমাহীন | ওষুধ জানুন দিনে ৫ | সীমাহীন |
| SMS / মাস | ২০ | ১৫০ | ২০ | ৫০ |

- কোড: `lib/planMenus.js` → `PORTAL_PLANS.doctor.defaults = { partners: 'pro' }`, `provider.defaults = { partners: 'plus', staff: 'plus' }`; `specialists` এখন দুটোরই `crossSide`। Admin ড্রয়ারে বদলালে সেটাই আগে।
- যাচাই: Admin কার্ডে ভাগ ঠিক; ফ্রি ডাক্তারে পার্টনার ও বাকি তালা ("ডাক্তার প্রো প্ল্যানে আছে"), সহকারী আর বিশেষজ্ঞ খোলা।

## 23. সাপ্লায়ার আর রোগীর প্ল্যান — মালিকের অনুমোদিত ভাগ (২০২৬-১১-১৭)
**সাপ্লায়ার** (দাম, কত জন, বাড়তি জনপ্রতি দাম আগের মতো):

| | স্টার্টার ৪৯৯৳ · ১ জন | বিজনেস ১৪৯৯৳ · ৫ জন | প্রো ৩৪৯৯৳ · ২০ জন |
|---|---|---|---|
| রোজের কাজ (অর্ডার, মেমো, বাকি, আদায়, স্টক, ফার্মেসি) | ✓ | ✓ | ✓ |
| অফার / কোটেশন, কোম্পানির হিসাব (আগে বিজনেসে ছিল) | ✓ | ✓ | ✓ |
| হট ডিল ও MRP বদলের খবর, ফার্মেসি খুঁজুন — সব প্ল্যানে, তালা নেই | ✓ | ✓ | ✓ |
| নতুন দোকানে অনুরোধ / মাস | ২০ | ১০০ | সীমা নেই |
| স্টাফ ও অনুমতি, টিম, এলাকা, ডেলিভারি রুট, খোলা সুযোগ | — | ✓ | ✓ |
| চাহিদার বিশ্লেষণ | — | — | ✓ |
| AI চ্যাট থেকে অর্ডার | দিনে ৩ | সীমাহীন | সীমাহীন |

- একই রকম দেখানো দুটো লাইন আলাদা করা হয়েছে: মেনুর "অফার ও দাম" এখন **"হট ডিল ও MRP"**, তাই "অফার" (কোটেশন) থেকে আলাদা বোঝা যায়।

**রোগী:** Free = Rx, অ্যাপে রিমাইন্ডার, ওষুধ খোঁজা ও অর্ডার, রিপোর্ট, ফলো-আপ, বিপদের লক্ষণ যাচাই সবসময়; AI দিনে ৩ / ৫; কিছু ডাক্তারে ২০৳ সুবিধা ফি। Plus ৯৯৳ = সুবিধা ফি নেই, AI সীমাহীন (রিপোর্টের ব্যাখ্যাসহ), SMS / WhatsApp রিমাইন্ডার। Care ২৯৯৳ = Plus + পরিবারের ৫ জন + Caregiver alert।
- **বাদ:** "মাসে ১টা ফ্রি GP ভিডিও কনসাল্ট" আর "ডেলিভারি চার্জে ছাড়" — কোনো আয় নেই, কে টাকা দেবে ঠিক নেই।
- যাচাই: Admin কার্ডে ভাগ ঠিক; স্টার্টার সাপ্লায়ারে অফার, কোম্পানির হিসাব, MRP খোলা, ডেলিভারি রুট আর স্টাফ তালা।

## 24. প্ল্যান বদলের পুরো যাত্রা — চালিয়ে দেখা আর ঠিক করা (২০২৬-১১-১৭)
চালানো হয়েছে: ফার্মেসি Starter → Pro → Starter · ফ্রি AI শেষ · ডাক্তার ফ্রি → প্রো → ফ্রি · সাপ্লায়ার বিজনেস → স্টার্টার · রোগী Free → Care · ফার্মেসি Starter + ডাক্তার প্রো + রোগী একসাথে · ফোন ৩৭৫px।

**ঠিক করা হয়েছে:**
- **ফার্মেসিতে প্ল্যান বদল এক ক্লিকে হয়ে যেত** (১০০০৳-এর প্ল্যান কোনো প্রশ্ন ছাড়া)। এখন সাপ্লায়ারের মতো নিশ্চিত করার ধাপ: ওঠার সময় দাম + "সাথে সাথে খুলবে: …"; নামার সময় "বন্ধ হবে: …। রোজের কাজ চলবে, কোনো হিসাব মুছবে না …"। ডাক্তারের নামার ধাপেও একই লেখা (আগে নামার সময়ও "নেবেন?" বলত)। তালিকা আসে `lib/planMenus.js` `planDiff()` থেকে — Admin যা বসান তাই।
- **তালা দেওয়া পাতা → "প্ল্যান দেখুন" → প্ল্যান নিলে আগের পাতায় ফেরে** (ফার্মেসি, ডাক্তার, সাপ্লায়ার)। লিংকে `?back=` যায়; `ui/planBack.js`।
- **অ্যাড-অন ছাড়া AI পাতা পুরো তালা ছিল** — AI সহকারী, কেয়ার ডেস্ক, প্রেসক্রিপশন স্ক্যান। ফলে "দিনে অল্প ফ্রি" পাওয়াই যেত না। এখন যে অ্যাড-অনের AI-তে ফ্রি সীমা আছে (`tasteAddons()` in `lib/allowance.js`), তার পাতা খোলে; কাজ শুরু করার সময় সীমা গোনা হয়, শেষ হলে "আজকের ৩টা ফ্রি শেষ — কাল সকালে আবার; অ্যাড-অন নিলে সীমা নেই", আগের সব দেখা যায়। প্রেসক্রিপশন স্ক্যান পাতায় সীমা আর গোনা (`meter`) যোগ হয়েছে। Admin কোনো AI-র ফ্রি ০ করলে পাতা আবার তালা।
- **রোগীর মেম্বারশিপের পেমেন্টে** বুকিংয়ের লেখা আসত ("টাকা নিশ্চিত না হলে ডাক্তার দেখানো শুরু হয় না", "দরকষাকষি নেই") — এখন "মাসে মাসে — যেকোনো সময় বন্ধ করা যায়, কোনো হিসাব মোছে না"।

**ঠিক আছে দেখা গেছে:** সাপ্লায়ারের নামার ধাপ (কী বন্ধ, কত স্টাফের লগইন থামবে, হিসাব থাকে); ডাক্তার প্রো নিলে প্ল্যাটফর্ম ফি ০% আর পার্টনার পাতা খোলে; Starter ফার্মেসিতে Rx, অনলাইন অর্ডার, ডাক্তার বুকিং, চেম্বার, কেনার তালিকা, দাবি, সাপ্লায়ার খোঁজা — সব খোলা; ফোনে তালার পাতা ঠিক।

**মালিকের সিদ্ধান্ত লাগবে (বানানো হয়নি):**
1. **ফার্মেসির স্টাফ সীমা** — কার্ডে "Starter ২ জন / Pro ৮ জন" লেখা, কিন্তু কোথাও গোনা হয় না; ৫ জন স্টাফ নিয়ে Starter-এ নামলেও কিছু হয় না। প্রস্তাব: সাপ্লায়ারের মতো — সীমার বেশি স্টাফ যোগ করা যায় না, নামার সময় মালিক বাছেন কোন ক'জন চালু থাকবেন, বাকিদের লগইন থামে (হিসাব থাকে)।
2. **রোগীর Plus / Care-এ যা লেখা তা ফ্রিতেও পাওয়া যায়** — পরিবারের সদস্য যোগ, Caregiver alert, SMS রিমাইন্ডার কোনোটাই প্ল্যান দেখে না। প্রস্তাব: SMS রিমাইন্ডার Plus থেকে (SMS-এ খরচ আছে; অ্যাপের নোটিফিকেশন সবার ফ্রি); পরিবার — Free-তে ১ জন যোগ, Care-এ ৫ জন; Caregiver alert সবার (নিরাপত্তার জিনিস) অথবা Care-এ — মালিক বলবেন।

## 25. ফার্মেসির স্টাফ সীমা আর রোগীর প্ল্যানের সুবিধা — মালিকের অনুমোদিত (২০২৬-১১-১৭)
**ফার্মেসি — কত জন ঢুকতে পারবেন (মালিকসহ):** Starter ২ · Pro ৮ · Enterprise সীমা নেই। Admin → প্ল্যানের ড্রয়ার → "কত জন ঢুকতে পারবেন" (ফাঁকা = সীমা নেই)।
- গোনা হয় চালু + আমন্ত্রণ পাঠানো স্টাফ। স্টাফ পাতায় "Pro প্ল্যানে ৮ জন (মালিকসহ) — এখন ৮ জন · আরও লাগলে Enterprise"।
- ভরা থাকলে "স্টাফ যোগ" বা কাউকে "আবার চালু" করা যায় না — বলে দেয় কোন প্ল্যানে জায়গা আছে, বা কাউকে বন্ধ করতে।
- **নামার সময় সীমার বেশি মানুষ থাকলে** মালিক টিক দিয়ে বাছেন কারা থাকবেন (মালিক সবসময়)। বাকিরা "প্ল্যানের কারণে বন্ধ" — লগইন করলে দেখেন "আপনার লগইন আপাতত বন্ধ … আপনার বিক্রি, হাজিরা আর বেতনের হিসাব সব আছে"; বিক্রির পাতা (POS)-তেও ঢোকা যায় না।
- বড় প্ল্যান নিলে তাঁরা নিজে থেকে ফিরে আসেন ("Enterprise প্ল্যান চালু — ৭ জন স্টাফ আবার ঢুকতে পারবেন"); মালিক চাইলে একজন একজন করেও "আবার চালু" করতে পারেন (জায়গা থাকলে)।
- ডেমো দোকান (৩ আউটলেট + গুদাম, ~১৫ স্টাফ) এখন **Enterprise ট্রায়ালে** — বাস্তবে এত বড় দোকান Enterprise-এরই। ট্রায়ালের লাইনে প্ল্যানের নাম আসে।

**রোগী:**
- **SMS / WhatsApp রিমাইন্ডার** Plus আর Care-এ (খরচ আছে)। Free-তে ওই দুই লাইনে "Plus (৳৯৯/মাস) থেকে — অ্যাপের নোটিফিকেশন ফ্রি" + "Plus দেখুন"। অ্যাপের নোটিফিকেশন সবার।
- **পরিবার:** Free ও Plus-এ ১ জন যোগ, Care-এ ৫ জন (Admin → রোগীর প্ল্যান → "পরিবারের কত জন যোগ")। ভরা থাকলে পরিবার পাতায় যোগের বোতামের জায়গায় "এই প্ল্যানে পরিবারের ১ জন যোগ করা যায় — আগে যোগ করা সবাই থাকবেন। Care নিলে ৫ জন" + "প্ল্যান দেখুন"।
- **পরিবারকে জানানো (Caregiver alert)** সবার — নিরাপত্তার জিনিস।
- কোড: `lib/seats.js`, `stk_setPlan(plan, { keep })`, `stk_inviteStaff` (সীমা দেখে), `lib/auth.js` (বন্ধ স্টাফ), `portals/pharmacy/Settings.jsx` `SeatPicker`, `pat_saveMember` (পরিবারের সীমা), `Reminders.jsx`। Store KEY v68।

## 26. আউটলেটের সীমা Admin থেকে, কার্ডের লেখা সংখ্যা থেকে, ট্রায়াল শেষ (২০২৬-১১-১৭)
- **আউটলেটের সীমা:** Admin → ফার্মেসির প্ল্যান → "কয়টা আউটলেট / গুদাম" (Starter ১, Pro ১, Enterprise ফাঁকা = সীমা নেই)। আগে কোডে বাঁধা ছিল (`OUTLET_LIMIT`) — এখন শুধু state না থাকলে পেছনের মান।
- **নামার সময়** মানুষ আর আউটলেট — যেটা সীমার বেশি, একই বাছাইয়ে (`PlanDownPicker`) মালিক বাছেন কী থাকবে। প্রথম দোকান আগে থেকে বাছা।
  - বন্ধ আউটলেট: সব হিসাব আর স্টক দেখা যায় (রিপোর্ট খোলে), শুধু নতুন বিক্রি / কেনা / গণনা হয় না — ওখানে গেলে "Mirpur 1 Branch — প্ল্যানের কারণে বন্ধ … চালু আউটলেট বাছুন"। বড় প্ল্যান নিলে নিজে থেকে ফেরে।
- **কার্ডের লেখা সংখ্যা থেকে:** "১ আউটলেট · ২ জন" এখন "কত জন" আর "কয়টা আউটলেট" থেকে নিজে আসে (সীমা নেই হলে "যত খুশি আউটলেট / স্টাফ"); Admin-এর "সীমার পাশে বাড়তি লেখা" শুধু বাড়তি কথা (যেমন "গুদামও")।
- **ট্রায়াল শেষ:** দোকান প্রথম প্ল্যানে নামে, কিন্তু **৭ দিন কেউ বা কোনো আউটলেট বন্ধ হয় না** — মালিক হোমে (আর সেটিং → প্ল্যানে) কার্ড পান: "Enterprise ট্রায়াল শেষ — এখন Starter। আপনার দোকানে ১৫ জন, ৩টা আউটলেট; Starter-এ ২ জন, ১টা আউটলেট। ৭ দিনের মধ্যে বাছুন …" + "Enterprise নিন · ৳১,৫০০/মাস" / "Starter-এই থাকুন — কী থাকবে বাছুন"। বাড়তি মেনু (লাভ-লোকসান ইত্যাদি) ট্রায়াল শেষেই বন্ধ, রোজের কাজ চলে। শেষের ৩ দিন আগে থেকে হোমে "ট্রায়াল আর ৩ দিন" আগের মতো।
- ডেমো: সেটিং → প্ল্যান → ট্রায়ালের লাইনে "ডেমো: ট্রায়াল শেষ করে দেখুন"। Store KEY v69।
- কোড: `lib/seats.js` (`outletLimitOf`), `lib/outlets.js` (`outletLimit(plan, st)`, `isPausedOutlet`), `stk_setPlan(plan, { keep, keepOutlets })`, `stk_endTrial`, `portals/pharmacy/PlanDownPicker.jsx`, `TrialEndCard.jsx`, `OutletGate.jsx`, `ui/planCardData.js`।
