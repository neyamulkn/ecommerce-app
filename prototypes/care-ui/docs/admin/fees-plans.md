# ফি ও প্ল্যান / Fees & plans (admin control)
**Portal:** Admin · **Menu:** বিলিং → ফি ও প্ল্যান · **Routes:** `/admin/fees` (tabs `settings`, `auto`, `log`) · **Who:** Finance, Super Admin · **Plan/add-on:** — · **MVP phase:** 1 (plan prices), 3 (booking fees, refunds, automation)

## 1. What it does
The control panel for the **single source of truth** of money rules (`adm_fees`): who pays the platform booking fee, the free-doctor commission %, the Starter pharmacy's free bookings per month, all plan prices (doctor, provider, patient, pharmacy), refund rules (credit months, refund days text, auto-cancel minutes, doctor no-show warning threshold) and the launch offer. It shows a live worked example, what the automation did, and a change log. Full rule logic: `cross/plans-addons-fees.md`.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Tab ফি ও প্ল্যান | grouped form from `FEE_FIELDS`: "কে কত দেবেন" (commission %, patient/pharmacy/referrer fee, free quota), "প্ল্যানের দাম" (7 prices ৳/মাস), "টাকা ফেরত" (credit months, refund days, auto-cancel minutes, no-show warn), "লঞ্চ অফার" (on, until) | "সেভ" → confirmAsk listing changes |
| "উদাহরণ" panel | for a ৳700 doctor: patient Free × doctor Free / Pro, pharmacy Starter with/without quota, both subscribed, launch on — computed by `feeRule` | — |
| Tab অটোমেশন | pending now (`findAutomation`): consults to auto-cancel, credits expiring ≤ 7 days, partners overdue, doctors over no-show threshold; history from `adm_autoLog`; "নতুন মাস" demo | `fee_resetQuota` |
| Tab কী কী বদলেছে | `adm_feeLog`: who, when, label from → to | — |

## 3. User flows
1. Finance changes the Starter free quota from ৩ to ৫ → save → confirm shows "Starter ফার্মেসির ফ্রি বুকিং (প্রতি মাসে) ৩ টি → ৫ টি" → `fee_save` → log + audit → toast "সেভ হয়েছে — সব পোর্টালে নতুন বুকিং থেকে কার্যকর".
2. Launch offer: turn on until 30 days → every booking quote shows ৳0 with "লঞ্চ অফার — dd/mm/yyyy পর্যন্ত সব ফি মাফ".
3. Automation check: tab shows "AP-… — ১৫ মিনিটে কেউ যোগ দেননি → বাতিল, পুরো টাকা ফেরত" rows done by the scheduler.

## 4. Business rules
- One fee per booking (booker convenience fee OR doctor commission), never both; launch → all ৳0; gateway fees absorbed.
- Changes apply to **new** bookings; existing bookings keep their snapshot; subscriptions renew at the new price from the next period (notify subscribers 7 days ahead — open question).
- Validation: commission 0–50 %, fees ৳0–৳500, quota 0–100, credit months 1–24, auto-cancel 5–60 min, no-show warn 1–10, launch `until` ≥ today when on.
- Save with no change → nothing written.
- Every save → one log row with all changes + one platform audit row.

## 5. Data (tables & key columns)
`fee_settings` (versioned), `fee_setting_changes`, `automation_logs`, `booking_fee_usages` — see `cross/plans-addons-fees.md` §5. Doctor no-show warnings: `doctor_no_show_warnings` (doctor_id, count_30d, warned_at).

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/admin/fees` | — | settings + version | Finance/Super |
| PUT | `/api/v1/admin/fees` | full settings object | `{ version, changes[] }` | Finance/Super (`fee_save`) |
| GET | `/api/v1/admin/fees/example` | `fee` | example matrix | admin |
| GET | `/api/v1/admin/fees/log` | — | rows | admin |
| GET | `/api/v1/admin/automation` | — | `{ pending: findAutomation, log }` | admin |
| POST | `/api/v1/admin/automation/run` | — | handled count (support/testing) | Super |
| POST | `/api/v1/admin/automation/quota-reset` | — | 204 | Super (`fee_resetQuota`) |

## 7. Backend responsibilities (not visible on screen)
- `FeeSettingsService::save()` → validate → new version row → diff → `fee_setting_changes` → audit → cache bust (`fees:current`) → `FeeSettingsChanged` event (no notifications to users; plan price change → `PlanPriceChanged` → notify affected subscribers).
- Automation jobs (each idempotent, each writes `automation_logs` with kind): `AutoCancelUnjoinedConsultJob` (every minute), `CreditExpiryReminderJob` (daily 10:00), `PartnerOverdueNoticeJob` (daily, once per 7 days per partner), `DoctorNoShowWarningJob` (daily, once per 30 days per doctor). Quota needs no job (month key).
- Example panel computed server-side by the same `FeeService` to guarantee UI = billing.

## 8. Integrations with other modules
All booking flows (doctor, patient, pharmacy Care Desk, provider referrals), doctor earnings & payouts, patient credits/refunds, AppShell plan sheet & landing plan cards (prices), admin billing/marketplace/reports.

## 9. Edge cases
- Two admins edit at once → optimistic lock on `version` (409 "অন্য কেউ এইমাত্র বদলেছেন — আবার খুলুন").
- Launch offer `until` passes → automatically inactive (date compare), no job required.

## 10. Open questions
- Notice period before plan price changes hit existing subscribers.
- Should fees vary by area/specialty later? (single global set now.)

## 11. Prototype reference
`src/portals/admin/FeesPlans.jsx`, `src/mock/slices/fees.js` (all helpers and `fee_*` actions), `src/ui/AutoRunner.jsx` (`findAutomation`, `runAutomation`), `doctor.js` (`doctorNoShows`, `noShowWarnOf`, `partnerAccount`), `patient.js` (`creditLive`).
