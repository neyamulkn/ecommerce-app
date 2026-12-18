# প্রোফাইল ও KYC / Profile & KYC
**Portal:** Partner · **Menu:** প্রোফাইল ও KYC · **Routes:** `/partner/profile` · **Who:** partner · **Plan/add-on:** — · **MVP phase:** 2

## 1. What it does
"আপনার তথ্য আর পরিচয় যাচাইয়ের কাগজ": name, code (PTN-RP-0142), phone, territory, joined date, payout bKash number, and KYC items — NID, photo, bKash ownership, signed agreement — each with status and upload. Payouts unlock when KYC is complete.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Profile card | name, phone, territory, joined, code | "বদলান" FormDrawer (নাম, টাকা তোলার bKash নম্বর) |
| KYC checklist | nid / photo / bkash / agreement: done / pending | "আপলোড" (camera) |

## 3. User flows
1. Partner uploads signed agreement → status pending → admin verifies → done → payouts enabled.
2. Changes bKash number → OTP to the new number + KYC "bkash" back to pending.

## 4. Business rules
- KYC docs are private (admin only); NID number masked in UI.
- bKash number must be in the partner's name (verified by admin / bKash API).
- Payouts require all four items `done`.

## 5. Data (tables & key columns)
`partners` (code, name, phone, territory, bkash_number, joined_at, target, kyc_status), `partner_kyc_items` (partner_id, item, file_id, status, verified_by, verified_at, note).

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET/PATCH | `/api/v1/partner/profile` | name, bkash | profile | partner (`bizSet ptn_profile`) |
| POST | `/api/v1/partner/kyc/{item}` | `{ file_id }` | item pending | partner |
| PATCH | `/api/v1/admin/partners/{id}/kyc/{item}` | `{ status, note }` | item | admin |

## 7. Backend responsibilities (not visible on screen)
- Files via `cross/files-uploads.md` (kind `kyc`); audit KYC decisions; OTP for payout number change.

## 8. Integrations with other modules
Payouts, admin organizations → পার্টনার.

## 9. Edge cases
- Rejected document → reason shown, re-upload.

## 10. Open questions
- Agreement e-sign vs paper photo.

## 11. Prototype reference
`src/portals/partner/Profile.jsx`, `business.js` (`ptn_profile.kyc`, `adm_partners.kyc`).
