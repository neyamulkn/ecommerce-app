# প্রতিষ্ঠান / Organizations
**Portal:** Admin · **Menu:** প্রতিষ্ঠান → ফার্মেসি · সাপ্লায়ার · ডাক্তার / সেবাদাতা · পার্টনার · **Routes:** `/admin/orgs?tab=pharmacies|suppliers|doctors|partners` · **Who:** Super Admin, Support (read + support access), Finance (plan/billing fields, partner commissions) · **Plan/add-on:** — · **MVP phase:** 1 (pharmacies, suppliers, doctors), 2 (partners)

## 1. What it does
"সব ফার্মেসি, সাপ্লায়ার, ডাক্তার ও পার্টনার" in one place: list, filter, open a detail drawer, change plan/status, suspend/reactivate, and — for support — ask the owner for **time-boxed read-only Support Access** to see their data. Doctors can be listed/unlisted on the marketplace. Partners are created here (territory, KYC) and their commissions/payouts approved.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Tab ফার্মেসি | table/cards: ফার্মেসি, জেলা / এলাকা, প্ল্যান, শাখা, ব্যবহার (মাস: invoices, SKUs, AI scans), রিনিউ, অবস্থা; filter chips সব / চালু / ট্রায়াল / মেয়াদ শেষ | row → DetailDrawer |
| Pharmacy drawer | owner, phone, licence, plan, outlets, staff, usage, partner, joined, renewal; actions: change plan, extend trial, suspend, "দেখার অনুমতি চান" | actions |
| Support access FormPopover | hours (১ / ২ / ২৪ ঘণ্টা) + reason | request (`adm_requestSupportAccess`) |
| Tab সাপ্লায়ার | সাপ্লায়ার, কোম্পানি, যুক্ত ফার্মেসি (links), অবস্থা (claimed / central / unclaimed) incl. supplier profile + relationship links + unclaimed suppliers | drawer |
| Tab ডাক্তার / সেবাদাতা | নাম, ধরন (physician/specialist/provider), BMDC, বিভাগ, মার্কেটপ্লেস listed toggle | `bizUpdate('doctors', …)` |
| Tab পার্টনার | পার্টনার, এলাকা, পেইড ফার্মেসি, KYC, status; "নতুন পার্টনার" FormDrawer; commissions & payouts to approve | approve / pay |

## 3. User flows
1. **Support access:** Support opens Popular Medicine Corner → "দেখার অনুমতি চান" → 2 ঘণ্টা + reason "Opening stock import-এ ভুল" → owner gets in-app + SMS "Allow / Deny" → owner allows (`adm_setSupportAccess(granted)`) → `until = now + hours` → support sees read-only tenant screens → expiry auto-revokes ("Support Access মেয়াদ শেষ" audit).
2. **Suspend:** Finance marks overdue Sylhet Drug House → confirmAsk "স্থগিত করবেন?" → status `suspended` → tenant users see a banner with pay link; selling blocked after grace (open question).
3. **List a doctor:** verified doctor → toggle "মার্কেটপ্লেস" on → appears in patient/pharmacy doctor lists.
4. **Partner:** add partner (name, phone, territory) → KYC pending → when verified, leads they bring that pay create commissions (pending → approved → paid) → Finance approves payout (bKash).

## 4. Business rules
- Organization status: `trial` · `active` · `expired` · `suspended` (`ORG_STATUS` labels চালু / ট্রায়াল / মেয়াদ শেষ / স্থগিত).
- Plan change by admin is allowed (support case) and must create an invoice adjustment + audit; normal changes come from the owner's checkout.
- Support Access: max 24 h, read-only, needs owner approval each time, all requests and grants audited; no access to patient health data beyond what the pharmacy itself can see.
- Doctor listing requires verified BMDC (`verified = true`); providers (no BMDC) list only in "পল্লী চিকিৎসক" sections, never as BMDC doctors.
- Partner commission statuses: pending → approved → paid; payout requests: requested → paid / rejected.
- Usage counters (invoices, SKUs, AI scans) are monthly aggregates — never row data.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `organizations` | id, type, name, owner_user_id, phone, division/district/area or location_id, licence, status, joined_at, partner_id, verified_at, suspended_reason | platform |
| `subscriptions` | plan, status, trial_ends_at, renews_at | |
| `organization_usage_monthly` | organization_id, month, invoices, skus, ai_scans, outlets, staff | job-filled |
| `support_access_grants` | id, organization_id, admin_user_id, hours, reason, status (requested/granted/denied/expired/revoked), requested_at, granted_at, until | audit |
| `doctors` | id, user_id, type, bmdc, verified, listed, specialty… | global |
| `partners` (= `adm_partners`, `ptn_profile`) | id, user_id, code, name, phone, territory, kyc_status, status, bkash | |
| `partner_commissions`, `partner_payouts` | see partner docs | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/admin/organizations?type=pharmacy&status=` | filters, q | paginated | admin |
| GET | `/api/v1/admin/organizations/{id}` | — | detail + usage + subscription | admin |
| PATCH | `/api/v1/admin/organizations/{id}` | `{ status, plan, trial_ends_at, note }` | org | Super/Finance (`bizUpdate adm_pharmacies`) |
| POST | `/api/v1/admin/organizations/{id}/support-access` | `{ hours, reason }` | grant (requested) | Support (`adm_requestSupportAccess`) |
| POST | `/api/v1/pharmacy/support-access/{grant}/decide` | `{ allow }` | grant | tenant owner (`adm_setSupportAccess`) |
| DELETE | `/api/v1/admin/support-access/{grant}` | — | revoked | admin / owner |
| GET | `/api/v1/admin/suppliers` | q, status | suppliers + links | admin |
| GET/PATCH | `/api/v1/admin/doctors/{id}` | `{ listed }` | doctor | Super Admin |
| GET/POST/PATCH | `/api/v1/admin/partners` | name, phone, territory, kyc | partner | Super/Finance (`bizAdd/bizUpdate adm_partners`) |
| PATCH | `/api/v1/admin/partner-commissions/{id}` | `{ status: approved }` | row | Finance |
| PATCH | `/api/v1/admin/partner-payouts/{id}` | `{ status: paid, txn_ref }` | row | Finance |

## 7. Backend responsibilities (not visible on screen)
- `SupportAccessMiddleware` lets an admin token read a tenant only while a granted, unexpired row exists; writes blocked (405).
- `ExpireSupportAccessJob` every 5 min → status `expired` + audit.
- Suspension: `OrganizationSuspended` event → notify owner (SMS) → tenant API returns 402 for write endpoints after grace.
- Monthly usage job fills `organization_usage_monthly`.
- Audit: plan/status changes, support access request/grant/expire, doctor listing, partner create/KYC, commission approval, payouts.

## 8. Integrations with other modules
Billing (plans/invoices), Verification (verified badge), Network Growth (unclaimed/claimed suppliers), Partner portal (leads → organizations on trial/paid, `ptn_setLeadStatus` creates/updates `adm_pharmacies`), doctor marketplace listing (patient & pharmacy booking), Support tickets.

## 9. Edge cases
- Owner denies access → support works from screenshots; ticket note.
- Partner lead becomes a pharmacy with the same phone as an existing org → update, not duplicate (prototype matches by phone).
- Organization changes owner → transfer ownership flow with OTP from both.

## 10. Open questions
- Grace period and what is blocked when suspended/expired (sell? view only?).
- Who may change a plan manually (Finance only?).

## 11. Prototype reference
`src/portals/admin/Organizations.jsx`, `selectors.js` (`ORG_STATUS`), `business.js` (`adm_pharmacies`, `adm_partners`, `adm_plans`, `adm_unclaimedSuppliers`, `sup_profile`, `sup_relationships`, `ptn_commissions`, `ptn_payouts`, `adm_requestSupportAccess`, `adm_setSupportAccess`), shared `doctors` (`bizUpdate('doctors', …)`).
