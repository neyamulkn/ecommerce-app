# নেটওয়ার্ক বৃদ্ধি ও কভারেজ / Network Growth & coverage
**Portal:** Admin · **Menu:** নেটওয়ার্ক বৃদ্ধি · **Routes:** `/admin/growth` (tabs suppliers, pharmacies, claims, duplicates, coverage, invitations, referrals) · **Who:** Super Admin, Support / growth team · **Plan/add-on:** — · **MVP phase:** 2

## 1. What it does
Turns the data pharmacies and suppliers already type into **growth leads**: suppliers that pharmacies added but who are not on the platform ("দাবি না-করা সাপ্লায়ার" — mentioned by 27 pharmacies in 4 areas, 138 purchases), pharmacies that suppliers added, OTP-verified **claims** that link those local records to one central identity, possible **duplicates** (same phone / similar name) to link or keep apart, an **area coverage map** (areas with network pharmacies vs leads, gaps), **invitations** sent by users, and **referral rewards** (৳200 SaaS credit + supplier 30-day Pro trial). Respects consent and "যোগাযোগ করবেন না" (DNC).

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Tab দাবি না-করা সাপ্লায়ার | name, phone, area, mentions, areas, purchases, last activity, সম্ভাবনা (High/Medium/Low), source, status pipeline (`LEAD_STATUS`) | lead drawer: কল, দাওয়াত দিন, প্রচারের অনুমতি, যোগাযোগ করবেন না |
| Tab দাবি না-করা ফার্মেসি | same for pharmacies added by suppliers/admin | same |
| Tab দাবি | কে দাবি করেছে, মিল পাওয়া রেকর্ড, OTP, তারিখ | approve / reject (`adm_decideClaim`) |
| Tab একই হতে পারে | A vs B (name, phone, record count), reason (একই phone / নাম কাছাকাছি) | "একই — link করুন" / "আলাদা" (`adm_resolveDuplicate`) |
| Tab এলাকার ম্যাপ | per area: network pharmacies count, leads, gap (0 = no coverage) | "লিড দেখুন" |
| Tab দাওয়াত | কাকে, কে পাঠিয়েছে, কীভাবে (SMS/WhatsApp), status (sent/opened/registered) | add |
| Tab রেফারেল | কে দাওয়াত দিয়েছে, কাকে, ধাপ, পুরস্কার, granted | "পুরস্কার দিন" (`adm_grantReferral`) |

## 3. User flows
1. **Unclaimed supplier → claim:** 27 pharmacies saved "ABC Distributor / 01711-552233" → lead High → growth agent calls (status contacted) → invite SMS → supplier opens supplier portal → "আপনার সাপ্লায়ার প্রোফাইল দাবি করুন" → OTP to that phone → picks matching relationships → `sup_claim(linkIds)` → claim CL-21 approved → each pharmacy's local supplier row links to the central supplier id; "পুরোনো হিসাব অক্ষত" (old ledgers unchanged).
2. **Duplicate:** "Rahman Medicine" and "Rahman Enterprise" share a phone → link to central identity → both pharmacies now see one connected supplier; or mark "not same".
3. **Referral:** Shifa invited Rahman Medicine → registered → verified → first transaction → qualified → Finance "পুরস্কার দিন" → ৳200 SaaS credit to Shifa + supplier 30-day Pro trial.

## 4. Business rules
- Lead score from mentions × areas × purchases × recency (High/Medium/Low); recompute nightly.
- Pipeline: discovered → not_contacted → contacted → interested → invitation_sent → registered → verified → activated.
- DNC on → no call, no invite (buttons disabled, server rejects). Promotional SMS only with `consent`.
- Claim requires OTP to the phone pharmacies saved; admin review when matched records > N or name differs.
- Linking never rewrites a tenant's history; it adds `central_supplier_id` / `central_org_id`.
- Referral reward only once per referred organization after the qualifying event (first transaction), granted manually (Finance) or automatically (open).
- Unclaimed data is aggregated metadata (counts), never another tenant's prices or amounts per pharmacy shown to the supplier before claim.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `growth_leads` (= `adm_unclaimedSuppliers`, `adm_unclaimedPharmacies`) | id, kind (supplier/pharmacy), name, phone, area, mentions, areas, purchases, added_by_count, last_activity_at, score, status, source, consent, dnc | platform; built by job from tenant supplier/customer books |
| `org_claims` (= `adm_claims`) | id, kind, organization_id, phone, matched, otp_verified, status, at, decided_by | |
| `claim_links` | claim_id, tenant_record_type, tenant_record_id (e.g. pharmacy's supplier row) | |
| `duplicate_candidates` | id, kind, a_ref, b_ref, reason, status (open/linked/not_same) | |
| `invitations` (= `adm_invitations`) | id, from_org_id, to_name, to_phone, to_kind, channel, status (sent/opened/registered), at | |
| `referrals` | id, referrer_org_id, referred_org_id, stage, qualified, reward, granted, granted_at | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/admin/growth/leads?kind=&score=` | — | leads | growth/Super |
| PATCH | `/api/v1/admin/growth/leads/{id}` | `{ status, consent, dnc, note }` | lead | growth |
| POST | `/api/v1/admin/growth/leads/{id}/invite` | `{ channel }` | invitation | growth (blocked if dnc) |
| GET | `/api/v1/admin/claims` / POST `{id}/decide` | `{ decision }` | claim | Super/Support (`adm_decideClaim`) |
| GET | `/api/v1/admin/duplicates` / POST `{id}/resolve` | `{ decision: linked\|not_same }` | row | Super (`adm_resolveDuplicate`) |
| GET | `/api/v1/admin/coverage` | — | area rows | admin |
| GET/POST | `/api/v1/admin/invitations` | — | rows | admin (`bizAdd adm_invitations`) |
| GET | `/api/v1/admin/referrals` / POST `{id}/grant` | — | referral + credit | Finance (`adm_grantReferral`) |
| POST | `/api/v1/supplier/claim/otp` → `/supplier/claim` | `{ phone }` → `{ code, link_ids[] }` | profile | supplier (`sup_claim`) |
| POST | `/api/v1/pharmacy/suppliers/{id}/invite` | `{ channel }` | invitation | PURCHASE (`inviteSupplier`) |

## 7. Backend responsibilities (not visible on screen)
- `BuildGrowthLeadsJob` nightly: aggregate tenant supplier rows (normalised phone) not linked to a central supplier → upsert leads with counts; same for supplier outlet books → pharmacy leads.
- `DuplicateDetectionJob` nightly: same phone / trigram name similarity + same area.
- Claim apply in a transaction; `SupplierClaimed` event → notify linked pharmacies ("আপনার সাপ্লায়ার এখন প্ল্যাটফর্মে").
- Referral qualification listener on `FirstTransactionCompleted`.
- DNC enforced in `InvitationService`.
- Audit: claim decisions, duplicate links, invitations sent by admin, rewards.

## 8. Integrations with other modules
Pharmacy suppliers (local supplier rows, invite), supplier portal (claim, pharmacies book, `sup_invitePharmacy`), Billing (credits), Organizations, Locations (coverage), Partner portal (leads in partner territory).

## 9. Edge cases
- Supplier's phone changed → claim by owner with admin review.
- Lead flagged DNC by one pharmacy's complaint → platform-wide DNC.
- Two claims on the same records → second blocked until first decided.

## 10. Open questions
- Automatic referral rewards vs manual approval.
- Can a claimed supplier see which pharmacies mentioned them before they connect? (prototype shows saved-as names, area and purchase counts).

## 11. Prototype reference
`src/portals/admin/NetworkGrowth.jsx` (`coverageRows`, lead drawer with consent/DNC), `selectors.js` (`LEAD_STATUS`), `business.js` (`adm_unclaimedSuppliers`, `adm_unclaimedPharmacies`, `adm_claims`, `adm_duplicates`, `adm_invitations`, `adm_referrals`, `adm_decideClaim`, `adm_resolveDuplicate`, `adm_grantReferral`, `sup_claim`, `sup_relationships`), store `inviteSupplier`.
