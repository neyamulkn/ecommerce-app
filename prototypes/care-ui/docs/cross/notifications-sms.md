# নোটিফিকেশন ও SMS / Notifications & SMS
**Portal:** all · **Menu:** topbar bell (every AppShell portal), Pharmacy → সেটিংস → নোটিফিকেশন, Admin → বিলিং → SMS ক্রেডিট · গেটওয়ে, Admin → সিস্টেম → গেটওয়ে · **Who:** everyone receives; owner configures; admin manages gateways and credit · **Plan/add-on:** `sms` add-on (credit packs), `whatsapp` credit (admin add-on) · **MVP phase:** 1

## 1. What it does
Tells people what needs them, through the cheapest channel that works: **in-app bell** (always), **SMS** (Bangla, tenant credit), **WhatsApp** (optional), **push** (installed PWA). Every SMS is logged with its kind so pharmacies see what was sent and admins see credit use per tenant. Sending never blocks the work: a sale finishes first, the receipt SMS is queued.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Bell drawer (AppShell) | Live list built from data (pharmacy: new online order, Rx এসেছে, Rx access, care follow-up, offline oversell "স্টক মেলান", low/out stock, expiring ≤30 days, supplier dispatched, supplier offers, follow-ups due, বাকি > 30 days) | tap → page; mark read |
| Customers → due SMS | Template preview, single / "সব বাকিদারকে SMS" | send |
| POS after sale | SMS receipt, "রিফিল রিমাইন্ডার চালু করবেন?" | send / schedule |
| Dashboard owner summary | "SMS/WhatsApp-এ পাঠান" preview, scheduled time (22:00) | send now |
| Settings → notify | sms, whatsapp, ownerDaily + ownerTime, lowStock, dueReminder | toggles |
| Admin SMS credit | balance, purchased, used, failed, gateway, masking sender, low-balance level, by kind | "SMS ক্রেডিট যোগ" (`adm_topupSms`) |
| Admin gateways | SMS (SSL Wireless masking, BulkSMSBD fallback), Email (SES), Payment, Security | on/off |
| Supplier settings | newRequest, urgent, orderAccepted, payment, whatsapp, dailySummary | toggles |
| Patient Me | reminder prefs: app, sms, whatsapp, caregiver, refillDaysBefore | toggles |

## 3. User flows
1. Sale with SMS receipt → `SaleCompleted` → listener queues `SendSmsJob(kind=receipt)` → gateway → `sms_messages` status delivered/failed → tenant credit −1 per segment.
2. Owner daily summary at 22:00 → scheduler builds the numbers (sales, collected, due, profit) → SMS/WhatsApp to the owner (`sessionSendSummary`, kind `owner_summary`).
3. Credit low (balance ≤ `lowAt`) → bell + SMS to owner "SMS ক্রেডিট কম" → owner buys pack → admin/billing invoice.
4. No internet at the counter → SMS goes into the offline queue and is sent on sync (`sales_sendSms` offline branch).

## 4. Business rules
- SMS kinds: `otp`, `receipt`, `due`, `refill`, `owner_summary`, `quote`, `invite`, `rx_code`, `appointment`, `followup`, `refund`, `credit_expiry`, `partner_overdue`, `deal`, `mrp_change`, `alert`.
- Tenant SMS (receipt, due, refill, quote, owner summary, customer greetings) consume the tenant's credit; platform SMS (OTP, Rx code to patient, refund/credit notices, verification results) are paid by the platform.
- Balance 0 → tenant SMS are not sent; in-app still shown; a clear message "SMS ক্রেডিট শেষ".
- Masking sender ID (e.g. `SHIFAPHARM`) only after gateway approval; else non-masking.
- Templates are Bangla, short, ≤ 2 segments; numbers through Bangla digits; no medicine dose in marketing SMS; patient medical details never in SMS beyond the Rx code.
- Quiet hours for non-urgent SMS: 22:30–08:00 (except OTP, emergency, owner summary at the owner's chosen time).
- Bulk due SMS: one per customer per 3 days.
- Each notification has an idempotency key (`kind:ref:recipient:date`) so jobs never send twice (prototype uses `done` Set / `remindedAt` / `prepayNoticeAt`).
- Gateway failure → retry 3× with backoff, then fallback gateway, then mark failed (admin "আটকে গেছে" count).

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `notifications` (Laravel) | id, notifiable (user/membership), organization_id, type, data json (title, sub, to, tone), read_at | bell; tenant scoped |
| `sms_messages` (= `sales_smsLog`) | id, organization_id (null = platform), outlet_id, to_name, phone, kind, text, ref_type, ref_id, gateway_id, segments, status (queued/sent/delivered/failed), queued_at, sent_at, error | index (organization_id, kind, created_at) |
| `sms_wallets` (= `adm_smsUsage`) | organization_id, balance, purchased, used, failed, gateway_id, masking, sender_id, low_at | lock row on debit |
| `sms_topups` | organization_id, qty, rate, amount, invoice_id, by | |
| `notification_prefs` | owner (organization/user/patient), channel flags json, owner_time | |
| `gateways` (= `adm_gateways`) | id, kind (SMS/Email/Payment/Security), name, detail, on, priority, credentials (encrypted) | platform |
| `scheduled_messages` (= `sales_refills`, refill subs, reminders) | id, organization_id, kind, recipient, remind_on, status (scheduled/sent/off), ref | consumed by jobs |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/notifications` | `?unread=1` | list | auth |
| POST | `/api/v1/notifications/read` | `{ ids[] }` | 204 | auth (`sessionMarkRead`) |
| POST | `/api/v1/pharmacy/sms` | `{ to, phone, kind, text, ref }` | message | SELLERS (`sales_sendSms`) |
| POST | `/api/v1/pharmacy/sms/bulk` | `{ rows[] }` | `{ queued }` | MGMT/accountant (`sales_sendBulkSms`) |
| GET | `/api/v1/pharmacy/sms` | filters | log | MGMT |
| POST | `/api/v1/pharmacy/owner-summary/send` | `{ channel, to }` | 204 | owner (`sessionSendSummary`) |
| GET/PATCH | `/api/v1/pharmacy/settings/notify` | toggles | settings | owner |
| GET | `/api/v1/admin/sms-usage` | — | per tenant | admin |
| POST | `/api/v1/admin/sms-usage/{org}/topup` | `{ qty, rate }` | wallet + invoice | admin Finance (`adm_topupSms`) |
| PATCH | `/api/v1/admin/gateways/{id}` | `{ on }` | row | Super Admin |

## 7. Backend responsibilities (not visible on screen)
- Queues: `sms-otp` (high), `sms` (normal, 40/min per gateway rate as admin shows), `notifications` (bell/push), `whatsapp`.
- `SmsService::send()` = template render → credit check & debit in a transaction (`sms_wallets` FOR UPDATE) → dispatch job → delivery-report webhook updates status and refunds credit on hard failure.
- Bell items that are "state" (low stock, expiring, overdue dues) are computed by a scheduled job into `notifications` with dedupe keys, not on every request.
- Delivery-report webhooks: `/webhooks/sms/{gateway}` (signed).
- Audit: bulk SMS sends, top-ups, gateway toggles.

## 8. Integrations with other modules
POS, customers (due), refill reminders, owner summary, care follow-up (`pcFollowupDueNow`), appointments, doctor Rx issue (Rx Code SMS), refunds/credits (AutoRunner), partner overdue, supplier deals & MRP feed, supplier invites (`sup_invitePharmacy`, `inviteSupplier`), community alerts, verification decisions, OTP (`cross/auth-otp.md`), offline queue.

## 9. Edge cases
- Patient phone shared by family (Nasrin, Ayaan, Abul Kashem share 01644-112299) → SMS addressed to the guardian name.
- Customer without phone → skip SMS, keep in-app/print.
- Credit runs out mid bulk send → send until 0, rest marked `skipped_no_credit`.
- Duplicate trigger (StrictMode / retries) → idempotency key prevents a second SMS.

## 10. Open questions
- WhatsApp Business API provider and per-message price (admin shows ৳0.9 demo).
- Push notifications for patients (PWA) — needs web-push keys; iOS limits.
- Should OTP SMS ever be charged to the tenant (staff logins)? Assumed no.

## 11. Prototype reference
`src/portals/pharmacy/menu.js` (`notifications()`), `src/mock/slices/pharmacySales.js` (`sales_smsLog`, `sales_sendSms`, `sales_sendBulkSms`, `sales_refills`, `sales_addRefills`), `session.js` (`ses_notifRead`, `sessionMarkRead`, `sessionSendSummary`, `ses_summaryLog`), `pharmacyStock.js` (`stk_settings.notify`), `business.js` (`adm_smsUsage`, `adm_topupSms`, `adm_gateways`, `adm_jobs` sms-send), `src/portals/admin/Billing.jsx` (tab sms), `src/ui/AutoRunner.jsx` (credit / overdue SMS texts).
