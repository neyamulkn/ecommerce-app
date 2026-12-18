# Platform Admin portal (প্ল্যাটফর্ম অ্যাডমিন)
Route prefix `/admin` · shell title "Platform Admin" · brand NKPharmix · demo user Nadia Islam (Super Admin) · desktop-first, works on phone (bottom nav: হোম · প্রতিষ্ঠান · যাচাই · ওষুধ + আরও).

Admin runs the platform: who is on it (organizations, verification), the shared master data (medicines, categories, locations), money the platform charges (plans, add-ons, fees, invoices, SMS credit, marketplace settlements), growth (unclaimed records, claims, invitations, referrals), AI safety, community moderation, support and system health. **Admin never edits a pharmacy's sales or stock** ("অ্যাডমিন কখনো ফার্মেসির বিক্রি বদলায় না") and every action is audited ("সব কাজ অডিট লগে থাকে").

## Admin roles
| Role | Can do |
|---|---|
| Super Admin | everything, admin users, gateways, modules, fees |
| Support | organizations (read), support tickets, announcements, onboarding tasks, request Support Access |
| Medicine Curator | medicine master, categories, generics, manufacturers, units/packaging, submissions, DGDA import, MRP queue, triage protocol drafts |
| Finance | billing, invoices, coupons, SaaS credits, SMS top-up, settlements, refunds, partner commissions/payouts, fees |
| Moderator (duty) | community queue, rules, alerts, fake-med reports |
| Clinician reviewer (duty) | approve triage protocol versions (not their own) |
All admin users need 2FA.

## Menu → modules
| Menu (bn / en) | Route | Doc | Phase |
|---|---|---|---|
| ড্যাশবোর্ড / Dashboard | `/admin` | [dashboard.md](dashboard.md) | 1 |
| প্রতিষ্ঠান / Organizations (ফার্মেসি, সাপ্লায়ার, ডাক্তার / সেবাদাতা, পার্টনার) | `/admin/orgs?tab=` | [organizations.md](organizations.md) | 1 |
| যাচাই / Verification | `/admin/verification` | [verification.md](verification.md) | 1 |
| ওষুধের তালিকা / Medicine Master (ওষুধ, ক্যাটাগরি, জেনেরিক, কোম্পানি, ধরন · একক · প্যাকেট, ফার্মেসির জমা, DGDA · MRP) | `/admin/master?tab=` | [medicine-master.md](medicine-master.md) | 1 |
| এলাকা / Location Master (বিভাগ → এলাকা, নতুন এলাকা/বাজার, জোন) | `/admin/locations?tab=` | [locations.md](locations.md) | 1 |
| বিলিং / Billing (প্ল্যান ও অ্যাড-অন, সাবস্ক্রিপশন, ইনভয়েস, কুপন · ক্রেডিট, SMS ক্রেডিট · গেটওয়ে) | `/admin/billing?tab=` | [billing-subscriptions.md](billing-subscriptions.md) | 1 |
| ফি ও প্ল্যান / Fees & plans | `/admin/fees` | [fees-plans.md](fees-plans.md) | 1 (prices) / 3 (booking fees) |
| নেটওয়ার্ক বৃদ্ধি / Network Growth (+ এলাকার ম্যাপ) | `/admin/growth` | [network-growth.md](network-growth.md) | 2 |
| মার্কেটপ্লেস / Marketplace | `/admin/marketplace` | [marketplace.md](marketplace.md) | 3 |
| AI (নিরাপত্তা নিয়ম, ট্রায়াজ প্রোটোকল, প্রোভাইডার · প্রম্পট, ব্যবহার ও খরচ) | `/admin/ai?tab=` | [ai-management.md](ai-management.md) | 3 |
| কমিউনিটি (মডারেশন, কমিউনিটির হালচাল) | `/admin/community`, `/admin/community/pulse` | [community-moderation.md](community-moderation.md) | 3 |
| সাপোর্ট / Support | `/admin/support` | [support.md](support.md) | 1 |
| রিপোর্ট / Reports | `/admin/reports` | [platform-reports.md](platform-reports.md) | 1 |
| সিস্টেম / System (মডিউল, অ্যাডমিন, অডিট, কাজের সারি, গেটওয়ে, ব্যাকআপ) | `/admin/system` | [system.md](system.md) | 1 |

## Shared admin backend notes
- Route group `/api/v1/admin/*` with middleware `auth:sanctum`, `admin`, `admin.2fa`, role gates per module.
- Generic prototype CRUD helpers `bizAdd / bizUpdate / bizRemove / bizSet(key, …, { audit })` map 1:1 to `POST / PATCH / DELETE / PUT` on the matching resource; every one with `audit` writes `adm_audit`.
- Platform data is not tenant-scoped; tenant data is only reachable via Support Access (time-boxed, owner-approved, read-only).
- Global search in the topbar: "ফার্মেসি, সাপ্লায়ার, ডাক্তার, ইনভয়েস খুঁজুন…".
