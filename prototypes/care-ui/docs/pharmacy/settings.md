# Settings — সেটিং
**Portal:** Pharmacy · **Menu:** সেটিং · **Routes:** `/pharmacy/settings` (sections: দোকান ও লাইসেন্স · বিক্রির কাউন্টার · রসিদ ও প্রিন্টার · ভ্যাট · স্টক ও মেয়াদ · টাকা নেওয়ার উপায় · মেসেজ ও জানানো · কেয়ার ডেস্ক — সেবা ফি · প্ল্যান ও অ্যাড-অন · ব্যাকআপ ও এক্সপোর্ট · নেট ছাড়া বিক্রি) · **Who:** OWNERS (owner, co_owner) · **Plan/add-on:** all plans · **MVP phase:** 1

## 1. What it does
One place for the shop's rules. Phones show a Bangla list of sections → tap one → that section with "← সব সেটিং"; desktop shows the list left and the open section right. Every setting changes behaviour elsewhere: POS caps/rounding/negative stock, receipt layout, VAT, FEFO/expiry blocking, which payment methods the counter shows, SMS/WhatsApp notifications and owner daily summary, the Care Desk service fee, plan & add-ons (with checkout), backup/export, and offline POS info.

## 2. Screens
| Section (key) | Fields | Effect |
|---|---|---|
| দোকান ও লাইসেন্স (`profile`) | name, owner, phone, address, drug licence no + expiry, TIN, BIN | Receipt header, registers, licence-expiry reminder |
| বিক্রির কাউন্টার (`pos`) | negativeStock (danger), discountCapPct (10), cashierCapPct (5), defaultCustomer, roundTo (0/1/5/10), shortcuts, holdLimit (5) | POS rules (pos.md) |
| রসিদ ও প্রিন্টার (`invoice`) | printer 58mm/80mm, header, footer ("ওষুধ ফেরত ৭ দিনের মধ্যে, রসিদসহ"), showGeneric, qr | Receipt layout + live preview |
| ভ্যাট (`tax`) | vatEnabled, vatPct (5), inclusive, showOnInvoice | VAT view, receipt line |
| স্টক ও মেয়াদ (`inventory`) | fefo, expiryAlertDays (90), batchMandatory, blockExpiredSale, reorderAuto, shortExpiryMonths (6) | Stock/POS/purchase rules |
| টাকা নেওয়ার উপায় (`payments`) | Cash, bKash, Nagad, Card, Bank, Due on/off (+ Rocket in POS list) | POS methods; Due off → no credit sales |
| মেসেজ ও জানানো (`notify`) | sms, whatsapp, ownerDaily, ownerTime (22:00), lowStock, dueReminder | Jobs/notifications |
| কেয়ার ডেস্ক — সেবা ফি (`care`, `settings-care-fee`) | serviceFeeOn, serviceFee ৳ (30), serviceFeeWhen (`doctor` = শুধু অনলাইন ডাক্তার বুক করলে / `case` = প্রতিটা কেয়ার কেসে) + "নমুনা — চূড়ান্ত নয়" note | POS service line "পরামর্শ সেবা ফি" |
| প্ল্যান ও অ্যাড-অন (`subscription`, `ph-plan`) | Current plan + trial days, plan cards (Starter/Pro/Enterprise features; prices from Admin fees), add-ons ai_scan, ai_care, sms, learning, ai_business, accounting | Upgrade / toggle add-on |
| ব্যাকআপ ও এক্সপোর্ট (`backup`) | auto (daily 03:00), last backup, backup now, Excel export | Data safety |
| নেট ছাড়া বিক্রি (`offline`) | Info + status of offline POS | — |
| Demo reset | Reset demo data | prototype only |

## 3. User flows
1. Owner → সেটিং → বিক্রির কাউন্টার → cashier cap 5% → 3% → saved instantly (toast) → POS cashier cap now 3%.
2. Owner → টাকা নেওয়ার উপায় → Card off → Card button disappears at POS; Due off → POS blocker "Settings-এ বাকি বিক্রি বন্ধ".
3. Owner → প্ল্যান → Pro → Enterprise → checkout (bKash/card) → plan updated → Transfers menu unlocks.
4. Owner → add-on AI Scan on → "পরের বিলে যোগ হবে" → Rx scan button unlocks.
5. Owner → কেয়ার ডেস্ক — সেবা ফি → চালু ৳30, only when booking a doctor → Care Desk shows the fee to the patient before confirm.

## 4. Business rules
- Only OWNERS can change settings (prototype: page gated by menu role only; API must enforce).
- Every change is audited with before → after (prototype `stk_setSetting` does **not** audit — add).
- Validation: caps 0–100, `cashierCapPct ≤ discountCapPct` (proposed), roundTo ∈ {0, 1, 5, 10}, vatPct 0–25, expiryAlertDays 0–365, ownerTime HH:mm, serviceFee ≥ 0, holdLimit 1–20, licence expiry date.
- `negativeStock` on shows a danger hint and should require re-confirm + audit; recommended off.
- At least one payment method must stay on (Cash recommended).
- Plan change: downgrade blocked if current usage exceeds the lower plan (users, outlets); add-on billing "পরের বিলে যোগ হবে" (prorated?). Effective plan/add-ons resolved by `accessOf` (settings first, session fallback) — one source in the real build (`subscriptions`, `tenant_addons`).
- Plan & add-on **prices are not stored here**: Admin → ফি ও প্ল্যান (`adm_fees.prices`, `planPrice(s, 'pharmacy_pro')`).
- Care fee is the pharmacy's own income (not commission on medicine, not part of doctor fee); undecided business rule — keep default off ৳0 in production (prototype seed: off, ৳30, doctor).
- Licence expiry: reminders at 60/30/7 days (proposed) — DGDA licence must be valid.
- Settings are tenant-wide; per-outlet overrides (e.g. different printer) not supported yet.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `pharmacies` | id, name, owner_name, phone, address, lat/lng, licence_no, licence_expiry, tin, bin, plan (cache), setup_done | profile |
| `pharmacy_settings` | pharmacy_id, section (`pos`/`invoice`/`tax`/`inventory`/`payments`/`notify`/`backup`/`offline`), values json, updated_by, updated_at | one row per section; validated per section by FormRequest; prototype `stk_settings` |
| `care_settings` | pharmacy_id, service_fee_on, service_fee, service_fee_when (`doctor`/`case`) | `pc_careSettings` |
| `subscriptions` | id, pharmacy_id, plan (`starter`/`pro`/`enterprise`), status (`trial`/`active`/`expired`), trial_ends_at, current_period_end, payment_method | `stk_plan` + Admin `pharmacies.renewal` |
| `tenant_addons` | pharmacy_id, addon (`ai_scan`/`ai_care`/`sms`/`learning`/`ai_business`/`accounting`), active, started_at, ended_at | `stk_addons` |
| `subscription_invoices` | id, pharmacy_id, period, lines json, total, status, paid_at | billing |
| `backups` | id, pharmacy_id, kind (`auto`/`manual`), file_id, size, status, created_at | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/pharmacy/settings` | — | all sections + profile + care + plan/add-ons | OWNERS (read subsets exposed to POS via `/pos/bootstrap`) |
| PATCH | `/api/v1/pharmacy/settings/{section}` | key/value patch | section (`stk_setSetting`) | OWNERS |
| PATCH | `/api/v1/pharmacy/profile` | profile fields | profile | OWNERS |
| PUT | `/api/v1/pharmacy/care-settings` | service_fee_on, service_fee, service_fee_when | (`pcSetCareSettings`) | OWNERS (Care Desk ⚙ for MGMT in prototype) |
| GET | `/api/v1/pharmacy/subscription` | — | plan, trial, add-ons, prices (from Admin) | OWNERS |
| POST | `/api/v1/pharmacy/subscription/checkout` | plan, method bKash/card | payment intent / redirect (`stk_setPlan`, `sessionUpgrade`) | OWNERS |
| PATCH | `/api/v1/pharmacy/addons/{key}` | active | add-on (`stk_toggleAddon`, `sessionToggleAddon`) | OWNERS |
| POST | `/api/v1/pharmacy/backups` | — | backup job id | OWNERS |
| GET | `/api/v1/pharmacy/exports/full?format=xlsx` | — | queued export | OWNERS |

## 7. Backend responsibilities (not visible on screen)
- `SettingsService` with typed defaults per section (merge saved over defaults so new keys appear); cached per tenant; bust on update → POS bootstrap/caps refresh (broadcast `SettingsUpdated` to open POS tabs).
- FormRequest per section; reject unknown keys.
- Subscription: payment gateway webhook (bKash/SSLCommerz) → activate plan; scheduler daily: trial ending reminders (3 days, 1 day), expiry → read-only mode (sales still allowed? open question).
- Add-on toggles create billing lines for the next invoice; feature middleware reads `tenant_addons`.
- Backup job (queue `default`, daily 03:00 when auto): tenant export to private storage, keep last 7.
- Licence expiry scheduler → notifications.
- Audit: every setting change, plan change, add-on toggle, backup/export downloaded.

## 8. Integrations with other modules
POS (caps, round, negative stock, methods, hold limit, default customer), Receipt, Analytics (VAT), Stock/Purchase (FEFO, batch mandatory, expiry alerts, short expiry), Notifications/SMS jobs, Care Desk (service fee), menu gating (plan/add-ons), Admin (fees, pharmacy plan/status), Dashboard (plan badge, trial).

## 9. Edge cases
- Turning Due off while customers owe → existing dues remain collectable.
- Turning FEFO off → POS should allow choosing batch (with `batch_change`), not random.
- Plan expired mid-day → POS keeps selling (grace) but premium menus lock.
- Changing printer width affects reprints of old invoices (layout only).

## 10. Open questions
- Settings → নেট ছাড়া বিক্রি says "নেট ছাড়া বাকিতে বিক্রি ও ছাড়ের সীমা ভাঙা বন্ধ থাকে" but POS allows due up to ৳500 and PIN overrides offline — which is right?
- `pos.holdLimit`, `inventory.fefo`, `inventory.blockExpiredSale`, `inventory.reorderAuto` and `tax.*` are stored but not enforced by POS in the prototype.
- Rocket is a counter method (`COUNTER_METHODS`) but has no switch in `payments` and no money account.
- What happens to selling when a subscription expires?
- Per-outlet settings (receipt header per branch)?

## 11. Prototype reference
- Files: `src/portals/pharmacy/Settings.jsx` (`SECTIONS`), `care/ServiceFee.jsx` (`ServiceFeeFields`, `FEE_NOTE`).
- Actions: `stk_setSetting`, `stk_toggleAddon`, `stk_setPlan` (pharmacyStock.js); `sessionUpgrade`, `sessionToggleAddon` (session.js); `pcSetCareSettings` (pharmacyCare.js); `reset` (store.jsx).
- Constants: `PLANS`, `ADDONS` (pharmacyStock.js); prices `DEFAULT_FEES.prices` (fees.js).
- data-tour: `settings-care-fee`, `ph-plan`. Demo: Shifa Pharmacy, licence `DL-DHK-2019-04512`, Pro trial 9 days.

- **আউটলেট ও গুদাম (2026-11-14):** list of outlets; one shop → "আপনার একটাই দোকান — আর কিছু লাগবে না" + what turns on with a 2nd outlet; add branch / warehouse (`stk_addOutlet`, plan limit); with 2+ outlets the transfer rules (owner self-approve, auto-approve below ৳X, controlled always asks). See cross/tenancy-multi-outlet §13.
