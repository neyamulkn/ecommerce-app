# Partner portal (পার্টনার / ফিল্ড এজেন্ট)
Route prefix `/partner` · shell title "Partner Portal" · brand "Care Partner" · demo partner **Mizanur Rahman** (ptn1, code PTN-RP-0142, territory Rangpur Sadar & Mithapukur) · **mobile-first field app**. Bottom nav: হোম · লিড · **নতুন** (primary, `/partner/leads?add=1`) · কমিশন + আরও.

Partners are local field agents who bring pharmacies (and doctors / পল্লী চিকিৎসক) onto the platform: find shops, demo the POS on a phone, start a Starter trial, help with setup (catalog, opening stock, staff, first sale), and earn a commission when the pharmacy pays. A partner can have assistant agents. Admin approves commissions and pays out to bKash.

## Roles
| Role | Can do |
|---|---|
| Partner | all partner pages, own leads + team's leads, payouts |
| Assistant agent (`ptn_team`) | own leads and visit notes only; no payouts |
| Admin (Finance) | approve commissions, pay payouts, verify KYC (admin Organizations → পার্টনার) |

## Menu → modules
| Menu (bn / en) | Route | Doc | Phase |
|---|---|---|---|
| ড্যাশবোর্ড | `/partner` | [dashboard.md](dashboard.md) | 2 |
| লিড / Leads | `/partner/leads` | [leads.md](leads.md) | 2 |
| আমার ফার্মেসি / My Pharmacies | `/partner/pharmacies` | [my-pharmacies.md](my-pharmacies.md) | 2 |
| কমিশন · টাকা তোলা / Commissions · Payouts | `/partner/commissions`, `/partner/payouts` | [commissions-payouts.md](commissions-payouts.md) | 2 |
| প্রচার সামগ্রী / Marketing Kit | `/partner/kit` | [marketing-kit.md](marketing-kit.md) | 2 |
| টিম ও এলাকা / Team & Territory | `/partner/team` | [team-territory.md](team-territory.md) | 2 |
| প্রোফাইল ও KYC | `/partner/profile` | [profile-kyc.md](profile-kyc.md) | 2 |
| হেলথ কমিউনিটি | `/community?as=par` | [../community/](../community/) | 3 |

## Shared backend notes
- API group `/api/v1/partner/*`; partner = `partners` row linked to a user (phone OTP). Not a tenant of business data — only leads, commissions, payouts, team, profile.
- Lead → organization link: when a lead goes `trial`/`paid`, the pharmacy organization gets `partner_id` (attribution). Attribution lasts the first 12 months (open).
- Commission rules come from `commission_rules` (admin Marketplace → কমিশনের নিয়ম). Decided 2026-11-17: 30% of the first month + 10% of each later month for 12 months + monthly target bonus (5 shops ৳500, 10 shops ৳1,500) — `src/lib/partnerEarnings.js`; details in [commissions-payouts.md](commissions-payouts.md).
