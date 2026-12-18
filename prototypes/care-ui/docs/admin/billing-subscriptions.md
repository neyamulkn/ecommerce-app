# বিলিং ও সাবস্ক্রিপশন / Billing & subscriptions
**Portal:** Admin · **Menu:** বিলিং → প্ল্যান ও অ্যাড-অন · সাবস্ক্রিপশন · ইনভয়েস · কুপন · ক্রেডিট · SMS ক্রেডিট · গেটওয়ে · **Routes:** `/admin/billing?tab=plans|subscriptions|invoices|coupons|sms` · **Who:** Finance, Super Admin · **Plan/add-on:** — · **MVP phase:** 1

## 1. What it does
The platform's own SaaS billing: plan limits/features and add-on prices, every organization's subscription (plan, monthly amount, renewal, status), invoices (paid / due / overdue, reminder, mark paid), coupons and SaaS credits (referral rewards, downtime compensation), and SMS credit balance per pharmacy with top-up. Payment is bKash / Nagad / card (SSLCommerz) — "টাকা নেওয়া হয় bKash / Nagad / কার্ডে — কোনো ওয়ালেট নেই".

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Tab প্ল্যান ও অ্যাড-অন | plans: শাখার সীমা, কর্মীর সীমা, ওষুধের ধরনের সীমা (0 = সীমাহীন), ফিচার; price shown from Fees (read-only here); add-ons: দাম (৳), প্রতি (মাস/SMS/মেসেজ), ব্যবহার করছে, on/off | inline edit (`bizUpdate adm_plans / adm_addons`) |
| Tab সাবস্ক্রিপশন | ফার্মেসি, প্ল্যান, মাসিক, রিনিউ, অবস্থা | drawer → change plan / extend |
| Tab ইনভয়েস | ইনভয়েস (SINV-2611-014), বিবরণ, টাকা, তারিখ, method, status | "রিমাইন্ডার পাঠান" / "পেইড করুন" (method + ref) |
| Tab কুপন · ক্রেডিট | coupons: কোড, ছাড়, used/limit, expiry, active; credits: org, amount, reason | "নতুন কুপন", "ক্রেডিট দিন" |
| Tab SMS ক্রেডিট | ফার্মেসি, ব্যালান্স, এই মাসে used, failed, gateway, masking sender, low level, by kind | "SMS ক্রেডিট যোগ" (`adm_topupSms`) |

## 3. User flows
1. **Monthly invoice:** job on renewal date creates `SINV-YYMM-nnn` for plan + add-ons − coupon − credits → SMS/bell with pay link → owner pays bKash → webhook → paid → subscription `renews_at += 1 month`.
2. **Overdue:** invoice due + 7 days → overdue → reminder SMS → + 14 days → organization `expired`/`suspended` (rule open).
3. **Manual paid:** Finance receives bank transfer → "পেইড করুন" (method, reference) → audit.
4. **Coupon:** create `RANGPUR30` "৩০% — ৩ মাস (Partner)" limit 50, expiry → partner shares it → applied at checkout → uses++.
5. **Referral credit:** Network Growth "reward" → ৳200 SaaS credit row → deducted on next invoice.
6. **SMS top-up:** pharmacy buys 1000 SMS → invoice (৳0.35 × qty) paid → wallet balance += qty.

## 4. Business rules
- Prices come only from `adm_fees.prices` (Fees page); this page edits limits/features and add-on prices.
- Invoice amount = plan price + active add-ons (monthly) + usage add-ons (SMS packs, WhatsApp) − coupon − SaaS credit (never below 0); VAT handling open.
- Credits are platform money (SaaS credit), not patient credit, not a wallet; they can only reduce invoices.
- Coupon validity: active, not expired, uses < limit, audience (all / partner territory), one coupon per invoice.
- Trial: Pro trial (e.g. 14 days) → trial-ending reminders at 3 days and 1 day.
- Methods: bKash Tokenized, SSLCommerz (card/Nagad/Rocket), Nagad Direct (sandbox off), bank (manual).

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `plans`, `addons` | see plans-addons-fees | |
| `subscriptions`, `subscription_addons` | | |
| `saas_invoices` (= `adm_invoices`) | id (SINV-…), organization_id, period, lines json, amount, coupon_id, credit_applied, status (draft/due/paid/overdue/void), method, txn_ref, due_on, paid_at | platform |
| `coupons` | id, code (unique), discount_type (pct/amount), value, months, audience, uses, limit, expires_on, active | |
| `coupon_redemptions` | coupon_id, organization_id, invoice_id, at | |
| `saas_credits` (= `adm_credits`) | id, organization_id, amount, reason, source (referral/compensation/manual), applied_invoice_id, at, by | |
| `payments` | id, payable (invoice/appointment/order), gateway, amount, status, gateway_ref, payload, at | shared payment log |
| `sms_wallets`, `sms_topups` | see notifications-sms | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET/PATCH | `/api/v1/admin/plans/{id}` | outlets, staff, skus, features | plan | Finance |
| GET/PATCH | `/api/v1/admin/addons/{key}` | price, per, on | addon | Finance |
| GET | `/api/v1/admin/subscriptions` | status, renews_before | list | Finance |
| PATCH | `/api/v1/admin/subscriptions/{id}` | plan, trial_ends_at, renews_at | sub | Finance |
| GET | `/api/v1/admin/invoices?status=` | — | list | Finance |
| POST | `/api/v1/admin/invoices/{id}/remind` | — | 204 | Finance |
| POST | `/api/v1/admin/invoices/{id}/mark-paid` | `{ method, txn_ref }` | invoice | Finance (`bizUpdate adm_invoices`) |
| CRUD | `/api/v1/admin/coupons` | code, discount, limit, expires | coupon | Finance |
| POST | `/api/v1/admin/credits` | `{ organization_id, amount, reason }` | credit | Finance (`bizAdd adm_credits`) |
| POST | `/api/v1/admin/sms-usage/{org}/topup` | qty, rate | wallet | Finance (`adm_topupSms`) |
| GET | `/api/v1/pharmacy/billing/invoices` | — | own invoices | owner |
| POST | `/api/v1/pharmacy/billing/invoices/{id}/pay` | `{ method }` | gateway redirect | owner |
| POST | `/webhooks/payments/{gateway}` | signed | 200 | gateway |

## 7. Backend responsibilities (not visible on screen)
- `SubscriptionInvoiceJob` daily 01:00 (admin Jobs "subscription-invoice দৈনিক"): create invoices for subscriptions renewing today; idempotent per (subscription, period).
- `InvoiceOverdueJob` daily: due → overdue after due date; reminders; expire/suspend per policy.
- Payment webhooks verify signature, update `payments` + invoice in a transaction, fire `SaasInvoicePaid` → renew subscription, unlock features.
- Coupon/credit application inside invoice creation transaction (row lock on coupon uses).
- Audit: plan/add-on edits, mark paid, coupon create/disable, credits, top-ups.

## 8. Integrations with other modules
Fees & plans (prices), Organizations (status), Network Growth (referral credits), Partner (coupons in marketing kit, paid conversions → commissions), Notifications/SMS (wallet), pharmacy Settings → subscription (owner pays), Reports (MRR, churn).

## 9. Edge cases
- Payment success webhook after invoice was marked paid manually → second payment flagged for refund.
- Plan downgrade with more outlets/staff than the new limit → block until reduced.
- Gateway down → manual bKash with reference, Finance confirms.

## 10. Open questions
- VAT on SaaS invoices (15%?) and Mushak format.
- Annual plans / discounts.
- Grace period and suspension rules.

## 11. Prototype reference
`src/portals/admin/Billing.jsx`, `business.js` (`adm_plans`, `adm_addons`, `adm_invoices`, `adm_coupons`, `adm_credits`, `adm_smsUsage`, `adm_gateways`, `adm_topupSms`), `selectors.js` (`PLAN_PRICE`, `mrr`), `fees.js` (`planPrice`).
