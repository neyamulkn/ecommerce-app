# প্রচার সামগ্রী / Marketing kit
**Portal:** Partner · **Menu:** প্রচার সামগ্রী · **Routes:** `/partner/kit` · **Who:** partner, assistants · **Plan/add-on:** — · **MVP phase:** 2

## 1. What it does
"রেফারেল লিংক, QR, ব্রোশিওর ও ভিডিও": the partner's personal referral link (`/r/PTN0142`) and QR to show at the counter, copy/share via WhatsApp, active coupons for their territory (e.g. RANGPUR30 "৩০% — ৩ মাস (Partner)"), and downloadable brochures/videos with their QR embedded.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Referral card | link + QR | কপি, শেয়ার (WhatsApp) |
| Coupons | code, discount, validity (from admin coupons, partner audience) | copy |
| Materials list | PDF brochures, short videos (Bangla) | খুলুন / download / share |

## 3. User flows
1. At a shop: owner scans partner QR → landing `/for/pharmacy` with `?ref=PTN0142` → signs up → organization attributed to the partner.
2. Partner shares a 2-minute POS video on WhatsApp.

## 4. Business rules
- Referral code attribution stored at sign-up (cookie/query → `organizations.partner_id`); first touch wins within 30 days (open).
- Only coupons whose audience includes the partner/territory are shown.
- Materials are platform-approved; no editing claims (no false prices; "দাম চূড়ান্ত নয়" notes kept).

## 5. Data (tables & key columns)
`partners.referral_code`, `marketing_materials` (id, kind pdf/video, title, file_id, audience, active), `coupons.audience`, `referral_visits` (code, at, ip_hash, converted_org_id).

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/partner/kit` | — | link, qr payload, coupons, materials | partner |
| GET | `/r/{code}` (web) | — | redirect to landing with ref | public |

## 7. Backend responsibilities (not visible on screen)
- Signed QR payload; referral visit logging; attribution on `OrganizationRegistered`.
- PDF generation with the partner QR (`GeneratePdfJob`), cached per partner.

## 8. Integrations with other modules
Public landing/role pages (ref param), sign-up/onboarding, billing coupons, leads (auto-create lead on referral sign-up).

## 9. Edge cases
- Owner signs up from two partners' links → first valid ref wins; conflict to admin.

## 10. Open questions
- Attribution window and whether coupons stack with launch offers.

## 11. Prototype reference
`src/portals/partner/MarketingKit.jsx`, `business.js` (`ptn_profile.referral`, `adm_coupons`), admin `common.jsx` (`FakeQr`, `useCopy`).
