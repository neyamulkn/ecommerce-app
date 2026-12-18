# Growth, partnerships & care-helper services — plan
**Portal:** pharmacy, doctor, patient, partner, admin (+ future NK Point Services) · **MVP phase:** 1 (referral/profile) · 2 (agreements, chat, pharmacy services) · 3 (care-helper marketplace)

Sources: owner discussion (Nov 2026), NK Point architecture chat (`Downloads/fermecy_analysis/nkpoint_community_chat.txt`), CARE_BRIEF_2.md, plans-addons-fees.

## 0. Where things live (ecosystem decision)
- **NKHealth** (this product: pharmacy, doctor, patient, supplier, partner, admin) keeps its own DB.
- **NK Point Community** is central and shared by all products (one community DB; products read/write via API; feed/recommendations from a local *directory projection*, booking/stock/payment via the source product API).
- **NK Point Services Marketplace** (`services.nkpoint.com`, own DB) owns *generic gig jobs*: parcel, trip share, electrician, baby care, day-wise elder care, **hospital escort/attendant**. One helper profile, one rating, one payout for all job types — so an unemployed youth can do parcel today and hospital escort tomorrow.
- NKHealth only **surfaces** health-related helper services (escort to hospital, home nurse, physio, injection/dressing, sample collection, ambulance) inside the patient/pharmacy UI and creates the request in Services via API, linked to the Care Case/appointment (`source_app=health, linked_type=care_case`). Medical-skill jobs need Healthcare verification (BMDC/BNMC/pharmacist/lab) — Services stores the badge, Healthcare is the authority.
- **Identity:** one NK account. `users.id` (BIGINT, internal), `uid` (ULID, API/events), `member_code` (e.g. NK58294173 — human ID, used for **referral/invite codes**).

## 1. Doctor ↔ pharmacy / doctor agreements (phase 2)
Doctor portal → "পার্টনার ও বাকি" → per partner **agreement card** (proposed by either side, accepted by the other, versioned, both see it):
| Field | Values |
|---|---|
| বাকির ধরন | আগে টাকা · সীমা পর্যন্ত (৳) · সীমা ছাড়া (বিশ্বস্ত) |
| শোধের সময় | সাপ্তাহিক · মাসিক |
| পার্টনার রেট | per consult type: e.g. ভিডিও ৳৫০০ → ৳৪০০ (discount goes to the **patient's** price) |
| মেয়াদ | start date, optional end date |
| স্ট্যাটাস | প্রস্তাব · চালু · বন্ধ · মেয়াদ শেষ |
Rules: "সীমা ছাড়া" still alerts both sides when anything is overdue > 30 days and the doctor can pause in one tap; agreement history is immutable (dispute evidence). Platform fee rule unchanged (fees slice).

## 2. Chat (phase 2)
| | Case chat | Partner chat |
|---|---|---|
| Who | pharmacist / rural provider ↔ doctor | doctor ↔ pharmacy ↔ supplier |
| Bound to | one Care Case (consent required) | a partner relationship |
| Content | text, photos/reports, quick video, paid written review | text, agreement proposals (card with accept), schedule/chamber slots |
| Rules | full audit; only the doctor issues Rx | patient data blocked (phone/name/Rx detector + warning) |
Implement as a Messaging module (`conversations`, `participants`, `messages`, `attachments`, `message_reads`), event `MessageSent` → push/SMS fallback.

## 3. Legal income for pharmacies & doctors (no referral kickbacks)
**Never:** payment for sending patients ("রোগী দিলে কমিশন") — fee-splitting/kickback; ethically barred and risky under BMDC code (confirm with a lawyer). **Instead — transparent, service-based:**
| Who | Income | Notes |
|---|---|---|
| Pharmacy | consult service fee | pharmacy's choice; shown before confirm (exists) |
| Pharmacy | chamber rent | doctor sits in pharmacy chamber; slots + rent ledger |
| Pharmacy | delivery fee | own rider or platform rider |
| Pharmacy | small health services | BP/sugar check, injection, nebuliser, dressing — service catalogue + receipt line |
| Pharmacy | lab sample collection point | fixed collection fee from the lab per sample (not a referral %) |
| Pharmacy | refill subscriptions | monthly prepared/delivered chronic meds |
| Doctor | online consults, written case review, partner-rate consults, chamber | |
| Both | coupons | discount goes to the patient (e.g. ৳১০০ off first online visit) |

## 4. Referral / agent / partner programme (phase 1 — early market)
Rewards are for **bringing users to the platform**, never per doctor visit.
| Brought | Reward |
|---|---|
| Pharmacy that subscribes | agent/partner: % of first 3–6 months subscription (partner portal) |
| Doctor that takes Pro | same |
| Supplier that joins | one-time bonus |
| Patient invites a friend | both get credit (৳৫০ or 1 month Plus) — credit, not cash |
| Pharmacy invites a pharmacy/doctor | subscription discount (e.g. 1 month free) |
Mechanics: invite link/QR = `member_code`; attribution on signup; reward released only after the referred account pays (anti-fraud: same device/phone/NID checks, cap per month, admin review queue). "Health Ambassador" badge + monthly leaderboard in community.

## 5. Care-helper services (phase 3 — NK Point Services, surfaced in NKHealth)
Real problem: sick parents at home while children are at work; nobody to take them to hospital; hospital touts (দালাল); no trusted home nurse.
| Service | Provider | Verification |
|---|---|---|
| হাসপাতালে সাথে যাওয়া / ফিরিয়ে আনা (escort) | verified helper, rural provider, volunteer | NID + police clearance (optional) + training badge |
| হাসপাতাল গাইড (info + accompany; **no bribes/queue jumping**) | trained helper | same |
| অ্যাম্বুলেন্স | registered ambulance | licence |
| বাসায় নার্স / ইনজেকশন / ড্রেসিং / ফিজিও | registered nurse / physio | BNMC/certificate |
| বাসা থেকে নমুনা সংগ্রহ | lab staff / pharmacy | lab partnership |
Flow (same engine as parcel/trip): post request (from, to, date/time, patient needs, budget e.g. ৳৫০০) → helpers apply / or instant match → requester accepts → pay into platform (held) → OTP at start and end → payout → mutual rating; SOS button; live location during the job; cancellation rules.
**Forbidden:** deals with on-duty public hospital staff for "better service"; off-duty work only where the employer permits.

## 6. "Profile = customers" pitch for pharmacies & doctors (phase 1)
Free public profile (address, map, hours, phone, rating, verified badge), appears in nearby medicine search (per sharing level), online orders/bookings arrive directly; delivery own or platform. "আপনার কাস্টমার আপনারই — আমরা ওষুধ বিক্রি করি না।"

## 7. Data (new tables)
`partner_agreements` (id, doctor_id, partner_type, partner_id, credit_mode, credit_limit, settle_cycle, rates_json, status, version, starts_at, ends_at, accepted_by, accepted_at) · `agreement_events` · `conversations/participants/messages/attachments/message_reads` · `referral_codes` (owner user_id, member_code) · `referrals` (referrer_id, referred_id, type, status, reward, released_at) · `reward_ledger` · `coupons` (owner, code, discount, applies_to, limits, valid_from/to) · `coupon_redemptions` · `pharmacy_services` (catalogue) · `chamber_slots`, `chamber_rent_ledger` · Services DB: `service_requests`, `service_applications`, `service_jobs`, `helper_profiles`, `helper_verifications`, `job_payments`, `job_ratings`.

## 8. API (examples)
`POST /api/v1/agreements` · `POST /api/v1/agreements/{id}/accept|pause` · `GET /api/v1/conversations` · `POST /api/v1/conversations/{id}/messages` · `GET /api/v1/referrals/me` · `POST /api/v1/referrals/attribute` · `POST /api/v1/coupons` · `POST /api/v1/coupons/{code}/redeem` · Services: `POST /services/requests`, `POST /services/requests/{id}/apply`, `POST /services/applications/{id}/accept`, `POST /services/jobs/{id}/start|complete` (OTP).

## 9. Backend responsibilities
Agreement-aware pricing in the booking fee calculator (partner rate before platform fee) · credit checks against agreement mode · overdue alerts job (daily) · referral attribution + reward release job (after first paid invoice) + fraud rules · coupon validation server-side · message moderation (patient-data detector in partner chat) · Services escrow + OTP + payout job + SOS escalation · audit for agreements, rewards, payouts.

## 10. Open questions
Lawyer review: partner rates, sample-collection fee, nurse off-duty work, helper liability/insurance. Agent % and duration. Credit amount for patient referrals. Who funds coupons (owner vs platform). Services marketplace launch city/area.

## 11. Prototype reference
What the prototype shows now (store key `care-ui-demo-v16`; slice `src/mock/slices/growth.js`, keys `gr_*`):
| Area | Where / click path | Code |
|---|---|---|
| Agreement card (§1) | Doctor → পার্টনার ও বাকি → each partner card "চুক্তি" block; Pharmacy → ডাক্তার নেটওয়ার্ক → "ডাক্তারের হিসাব" → each doctor card (also doctor "আমি যাদের দেব") | `src/ui/PartnerAgreement.jsx` (`AgreementCard`, `AgreementDrawer` DetailDrawer, `AgreementForm` FormDrawer) |
| Propose / accept | "চুক্তির প্রস্তাব" / "চুক্তি দেখুন" → "বদলের প্রস্তাব দিন" (বাকির ধরন আগে টাকা · সীমা পর্যন্ত · সীমা ছাড়া, সীমা, শোধের সময়, পার্টনার রেট per ভিডিও/অডিও · কেস রিভিউ · চেম্বার (only if the doctor sits in that pharmacy), শুরু/শেষ, নোট) → the other side "গ্রহণ করুন" / "না" in one tap (card, drawer or chat). Own proposal → "ফিরিয়ে নিন". Unverified partner → only "আগে টাকা". | `gr_proposeAgreement`, `gr_acceptAgreement`, `gr_declineAgreement`, `gr_closeAgreement` |
| Versioned history | DetailDrawer "ইতিহাস (সব ভার্সন)": every version with status (প্রস্তাব/চালু/বন্ধ/মেয়াদ শেষ) and an append-only log (who, when, what). Accepting vN closes the previous active version. | `agreementsOf`, `agreementStatus`, `AG_STATUS` (doctor.js) |
| Credit terms → booking rule | Accept/pause/close writes `credit`, `unlimited`, `limit`, `cycle`, `paused` into `doc_partners`; `partnerAccount` adds `unlimited` + `old30`; `bookingTerms`: paused → prepay; সীমা ছাড়া → on account with no limit and no auto-block. Partners with an agreement in force hide the old "বাকি সেটিং" popover. | `syncPartner` (growth.js), doctor.js |
| 30-day alert + pause | সীমা ছাড়া with anything unpaid > 30 days → red alert on both sides; doctor "বাকি থামান" (one tap) / "আবার চালু". Demo: Dr. Nusrat ↔ Shifa ৳800 > 30 days. | `OldDueAlert`, `gr_pauseAgreement` |
| Partner rate in fees | `partnerFee(s, { doctorId, bookerId, mode })` → used by pharmacy Care Desk booking (doctor list, mode chips, step 3 "পার্টনার রেট (চুক্তি vN)" ৳৭০০ → ৳৪০০, FeeBreakdown) and doctor → doctor booking (Specialists). Statement "পরের বুকিং" uses it too. | doctor.js |
| Partner chat (§2, basic) | "কথা বলুন" on every partner row → Drawer thread; agreement proposals appear as cards with inline accept; detector blocks send and warns "রোগীর তথ্য এখানে নয় — কেস চ্যাটে দিন" for an 11-digit phone, "রোগী: নাম" / "রোগী Name", a known patient first name, or an RX-/CC- id. Case chat not in scope (Care Case timeline). | `PartnerChat`, `patientDataIn`, `gr_sendMessage` |
| Patient referral (§4) | Patient → আমি → "বন্ধুকে আনুন" → drawer: member_code (NK58300421), link `nkhealth.app/i/<code>`, demo QR, লিংক কপি / WhatsApp, SMS to a mobile, rule text (দুজনেই ৳৫০ ক্রেডিট after the friend's first booking, credit not cash), history with status | `src/portals/patient/InviteFriend.jsx`, `gr_referrals`, `gr_inviteFriend` |
| Pharmacy invite (§4) | Pharmacy → সেটিং → "অন্য দোকান বা ডাক্তার আনুন": code/link, "আমন্ত্রণ পাঠান" FormPopover (ফার্মেসি/ডাক্তার, নাম, মোবাইল, এলাকা), list with status আমন্ত্রণ পাঠানো · ট্রায়ালে · টাকা দিয়েছে (১ মাস ফ্রি) | `src/portals/pharmacy/InviteBusiness.jsx`, `gr_invites` |
| Partner portal wording | কমিশন page note + dashboard footer: rewards only for platform signups/subscriptions, never per patient visit / booking / medicine sale | `portals/partner/Earnings.jsx`, `Dashboard.jsx` |
| Care helper interest (§5) | Landing → "কেয়ার হেল্পার — শীঘ্রই" card → "আগ্রহী হলে নম্বর দিন" FormPopover (services escort/nurse/ambulance/sample, mobile, name, area) → `gr_interest`; Admin dashboard card "কেয়ার হেল্পার — আগ্রহ" (count per service, latest 4) | `src/landing/CareHelper.jsx`, `portals/admin/Dashboard.jsx` |
Seeds: AG-1 (v1 Shifa ↔ Dr. Mahmudul, সীমা পর্যন্ত ৳৫,০০০ সাপ্তাহিক, বন্ধ), AG-2 (v2 চালু: সীমা ছাড়া, মাসিক, ভিডিও ৳৭০০ → ৳৪০০, কেস রিভিউ ৳৪০০ → ৳৩০০ — Dr. Mahmudul's published video fee is ৳৭০০), AG-3 (Lakeside → Dr. Mahmudul প্রস্তাব: আগে টাকা, ভিডিও ৳৬০০, রিভিউ ৳৩৫০), AG-4 (Dr. Nusrat ↔ Shifa চালু, সীমা ছাড়া, ভিডিও ৳৮০০ → ৳৭০০, with ৳৮০০ > 30 days → alert). Chats CH-1…3; referrals RF-1…3 (pt3 Nasrin); invites IV-1…4 (Shifa); interest HI-1…2.
Not built: real QR, real SMS/WhatsApp, reward release job + fraud checks, coupons, chamber rent / pharmacy services catalogue, case chat, Services marketplace.
