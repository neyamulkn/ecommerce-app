# সেটিংস / Supplier settings
**Portal:** Supplier · **Menu:** সেটিংস · **Routes:** `/supplier/settings` · **Who:** owner · **Plan/add-on:** free · **MVP phase:** 2

## 1. What it does
"ব্যবসার তথ্য, লাইসেন্স ও নোটিফিকেশন": business profile (name, owner, address, minimum order, delivery days/time, credit yes/no, companies), wholesale & trade licence with expiry and verification status (from admin verification), and notification toggles.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| ব্যবসার তথ্য card | name, owner, address, সর্বনিম্ন অর্ডার (৳), ডেলিভারির দিন/সময় | "বদলান" FormDrawer |
| Licence card | DL-WHL-DHK-4471, TRAD/DNCC/118822, expiry, verification badge (pending/approved/rejected + reason) | "কাগজ আপলোড" (new docs → admin verification) |
| Notifications | newRequest, urgent, orderAccepted, payment, whatsapp, dailySummary | toggles |

## 3. User flows
1. Owner uploads renewed wholesale licence → verification request → admin approves → badge updated.
2. Turns on "দৈনিক সারাংশ" → 20:00 summary SMS/WhatsApp.

## 4. Business rules
- Licence expiry reminders 60/30/7 days; expired → unverified badge, demand feed still visible, but pharmacies see "লাইসেন্স মেয়াদ শেষ".
- Minimum order shown to pharmacies; offers below it warn.
- Urgent notifications cannot be turned off if the supplier is "preferred" for any pharmacy (proposal).

## 5. Data (tables & key columns)
`supplier_profiles` (see dashboard), `verification_requests` (kind supplier), `notification_prefs` (owner = organization).

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET/PATCH | `/api/v1/supplier/profile` | name, owner, address, min_order, delivery_days, credit | profile | owner (`bizSet sup_profile`) |
| PATCH | `/api/v1/supplier/profile/notify` | toggles | prefs | owner |
| POST | `/api/v1/verifications` | `{ kind: supplier, reference, file_ids }` | request | owner |

## 7. Backend responsibilities (not visible on screen)
- Licence expiry job (shared `LicenceExpiryReminderJob`).
- Audit profile and licence changes.

## 8. Integrations with other modules
Admin verification, demand feed (min order), notifications.

## 9. Edge cases
- Changing business name after claim → admin review (identity).

## 10. Open questions
- Multi-branch distributors (depots) — one tenant with multiple outlets?

## 11. Prototype reference
`src/portals/supplier/Settings.jsx`, `business.js` (`sup_profile`, `adm_verifications`).
