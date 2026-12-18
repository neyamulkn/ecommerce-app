# আমি — Profile, plans (Free / Plus / Care), privacy & consent, notifications, payments
**Portal:** Patient · **Menu:** আমি (Me) · **Routes:** `/patient/me` · **Who:** account owner · **Plan/add-on:** shows Free / Plus (৳99) / Care (৳299) — prices from Admin "ফি ও প্ল্যান" · **MVP phase:** 2 (paid plans: 3)

## 1. What it does
The patient's account page: profile (name, weight, allergies; member code + QR to show at a pharmacy/chamber), family shortcut, membership plan card with perks and one-tap upgrade, **privacy & consent toggles** (who may see what), notification toggles, payment history (payments, refunds, credits — no wallet), language/theme, logout.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Profile header | avatar, name, phone, member code `NK…` + QR (`FakeQR`) | edit (PtFormDrawer: name, weight, allergies) |
| Plan card (`PlanCard`) | Free: "কিছু ডাক্তারের বুকিংয়ে ৳20 সুবিধা ফি", ডিজিটাল Rx ও রিমাইন্ডার, ওষুধ খোঁজা ও অর্ডার, মাসে ৩টি AI চেক · Plus: সুবিধা ফি নেই, আনলিমিটেড AI, রিপোর্টের AI ব্যাখ্যা, SMS/WhatsApp রিমাইন্ডার, ডেলিভারি চার্জে ছাড় · Care: Plus + পরিবারের ৫ জন, মাসে ১টি ফ্রি GP ভিডিও কনসাল্ট, caregiver alert | upgrade → PaySheet; downgrade (confirm) |
| গোপনীয়তা (Privacy) | toggles: যে ডাক্তারের সিরিয়াল নিয়েছি (history), ফার্মেসি — Rx কোড/QR দিয়ে, পরিবারের দেখাশোনাকারী, AI সারাংশ, গবেষণা (নাম ছাড়া) | toggle (toast "…: অনুমতি দেওয়া / বন্ধ") |
| নোটিফিকেশন | ডোজ, ফলো-আপ, অর্ডার, অফার | toggle |
| Payments | list: consults, orders, lab, membership, refunds (negative), credit rows | open |
| Language / theme | বাংলা/English, light/dark | switch |

## 3. User flows
1. Upgrade to Plus → PaySheet (bKash) → subscription active 1 month → সুবিধা ফি becomes ৳0 on next bookings (`bookingFee.reason=plan`), AI checks unlimited.
2. Turn off "ফার্মেসি — Rx কোড/QR দিয়ে" → pharmacies typing a code must now send an access request each time.
3. Turn off "AI সারাংশ" → AI cases are not attached to bookings and the doctor sees only what the patient types (required server behaviour; prototype doesn't enforce).
4. Edit allergies → shared patient record updated (doctor safety checks).

## 4. Business rules
- Consent keys (default in prototype): `doctors_with_appointment` (on), `pharmacy_by_code` (on), `caregiver_family` (on), `ai_summary` (on), `anon_research` (**off** — opt-in only). Every change is versioned with timestamp (proof of consent).
- Research use is anonymous aggregates only, opt-in; community demand maps never use personal data.
- Plans: one active subscription; price from settings; renew monthly (manual pay — no wallet, no stored-balance auto-debit unless the gateway supports tokenised recurring with explicit consent).
- Plan affects: booking fee (Plus/Care = paid tier → no সুবিধা ফি on Pro doctors), AI check quota (Free 3/month), SMS/WhatsApp reminders, report AI explanation, family size (Care 5), free GP video (Care) — all perks must be enforced on the server.
- Payment history is read-only; refunds show as negative rows; credits shown separately with expiry.
- Logout clears device tokens for push.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `patients` | profile fields | |
| `patient_consents` | `user_id`, `key enum(doctors_with_appointment,pharmacy_by_code,caregiver_family,ai_summary,anon_research)`, `value bool`, `changed_at`, `version` | history table `patient_consent_logs` |
| `notification_prefs` | `user_id`, `dose`, `followup`, `orders`, `offers` | |
| `subscriptions` | `subscriber_type='patient'`, `plan_key enum(free,plus,care)`, `price`, `starts_at`, `ends_at`, `status`, `payment_id` | |
| `payments`, `patient_credits`, `patient_refunds` | see doctors-booking.md | |
| `user_settings` | `lang`, `theme` | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/patient/me` | — | `PatientMeResource { profile, member_code, plan, consents, notif, credits_total }` | self |
| PATCH | `/api/v1/patient/me` | `{ name, weight_kg, allergies[] }` | profile | self |
| GET | `/api/v1/plans?audience=patient` | — | plans | self |
| POST | `/api/v1/patient/subscription` | `{ plan_key, payment{method,account?} }` | subscription + intent | self |
| POST | `/api/v1/patient/subscription/cancel` | — | subscription (ends at period end) | self |
| GET/PUT | `/api/v1/patient/consents` | `{ key: bool }` | consents | self |
| GET/PUT | `/api/v1/patient/notification-prefs` | prefs | prefs | self |
| GET | `/api/v1/patient/payments` | — | payments (paginated) | self |

## 7. Backend responsibilities (not visible on screen)
- `PatientEntitlementService::has(user, perk)` reads the active plan — used by AI quota, booking fee (`PlatformFeeService` reads plan), reminders channel, report explain, family limit.
- Scheduler `subscriptions:expire` daily → back to Free + SMS "Plus শেষ হয়েছে — আবার নিতে …"; reminder 3 days before.
- Consent changes → event `PatientConsentChanged` → revoke/adjust live grants (e.g. turning off `pharmacy_by_code` doesn't revoke existing one-time grants but blocks new auto-grants; turning off `caregiver_family` stops caregiver pushes).
- Audit: consent changes (legal record), plan purchases, profile medical edits.

## 8. Integrations with other modules
- Doctors booking (booking fee by plan, AI summary consent), AI care (quota), Prescriptions (code consent), Reminders (channels, caregiver), Records (AI explanation), Family (size), Fees & plans (prices).

## 9. Edge cases
- Payment for plan fails → stays Free.
- Downgrade mid-period → perks until `ends_at`.
- Consent off while a booking is in progress → already-shared summary stays with that consult; future ones respect the toggle.

## 10. Open questions
- Auto-renew allowed (tokenised bKash/card) or manual each month?
- Care plan "মাসে ১টি ফ্রি GP ভিডিও কনসাল্ট" — who pays the doctor (platform-funded fee?) and which doctors qualify.
- Should consent be per doctor/pharmacy rather than global switches?

## 11. Prototype reference
`src/portals/patient/Me.jsx` (`PERKS`, `CONSENT`, plan purchase), `src/ui/PlanCard.jsx`, `src/mock/slices/fees.js` (`plansFor('patient')`, `UPSELL.patient`); actions `pat_setMembership`, `pat_addPayment`, `pat_setConsent`, `pat_setNotif`, `pat_updateProfile`; seeds `pat_membership: 'free'`, `pat_consent`, `pat_notif`, `pat_payments`.
