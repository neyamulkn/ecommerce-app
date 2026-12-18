# রোল পেজ / Role pages (`/for/:role`)
**Portal:** Public · **Menu:** homepage "আপনি কে?" · **Routes:** `/for/pharmacy`, `/for/doctor`, `/for/patient`, `/for/supplier`, `/for/rural` (+ redirects) · **Who:** prospects · **Plan/add-on:** shows plan cards (pharmacy) · **MVP phase:** 1

## 1. What it does
One editorial page per audience in the same order: hero with a phone preview → the role's pains → the role's own **signature** section → what you get (solo, day one) vs what you get when the area joins (network) → before / now → three steps to start → cost, data & help (+ plans for pharmacy, savings calculator) → FAQ → other roles; on phones a sticky CTA appears after the hero. "২ মিনিটে দেখে নিন" starts the matching demo tour.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| RoleHero (`#role-hero`, `#role-h`) | title with hand-drawn underline, CTA, tour link, portal preview | CTA (sign up / open portal) |
| Pains | 3–5 real problems | — |
| Signature | role-specific block (e.g. pharmacy profit/expiry, doctor Rx in 1 minute, rural specialist help) | — |
| Savings (pharmacy, `calculator`) | estimate monthly savings from expiry loss, dues, time (SAVINGS_MODEL) | adjust inputs |
| Value (solo / network) | items, unbuilt ones marked "শীঘ্রই" | — |
| BeforeNow | rows before → now | — |
| Steps | three steps | CTA |
| TrustFacts + Plans | cost, who sees your data, help, company info placeholder; pharmacy plan cards with `planPrice` + "দাম চূড়ান্ত নয়" | choose plan → login |
| RoleFaq | FAQ incl. common (data, internet, bangla, cancel) | — |
| OtherRoles | links | — |
| RoleStickyCta (mobile) | one primary action | CTA |

## 3. User flows
1. Pharmacy owner → `/for/pharmacy` → reads → "শুরু করুন" → `/login` → new owner → onboarding.
2. "২ মিনিটে দেখে নিন" → tour `owner` (`TOUR_FOR_ROLE.pharmacy`).
3. `/for/partner` (no page) → redirect to `/partner`; `/for/provider` → `/for/rural`; plural aliases → singular; unknown → `/`.

## 4. Business rules
- Prices only from the fee settings (`planPrice`) with the "নমুনা দাম" note.
- Features not built show "শীঘ্রই"; never promise unbuilt features as live.
- Trust copy must match product rules (AI never decides; data export any time; no contract).
- Company info (address, trade licence, responsible person) must be filled before launch (placeholder text today).

## 5. Data (tables & key columns)
Static content (`content.js` ROLE_PAGES) → in the real build either Blade/React static content or a small CMS table `pages` (key, lang, blocks json). Plans from `plans`/`fee_settings`.

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/public/plans?audience=` | — | plans + prices | public |
| GET | `/api/v1/public/pages/{role}?lang=` | — | blocks (if CMS) | public |

## 7. Backend responsibilities (not visible on screen)
- Server-side render for SEO; cache pages; referral `?ref=` capture (partner attribution) on CTA.
- Route redirects (`ROLE_REDIRECT`) as 301 in Laravel routes.

## 8. Integrations with other modules
Landing, login/onboarding, demo tour, partner marketing kit (ref links), fees (plan prices).

## 9. Edge cases
- Very old devices: reduced motion, no heavy animation.

## 10. Open questions
- Partner public page (currently redirects to the portal demo).
- Final company/legal info.

## 11. Prototype reference
`src/landing/RolePage.jsx` (`ROLE_REDIRECT`, `RoleStickyCta`), `src/landing/role/Blocks.jsx` (RoleHero, Pains, Value, Steps, BeforeNow, TrustFacts, RoleFaq, OtherRoles), `role/Signature.jsx`, `role/Pharmacy.jsx` (Plans, Savings — uses `PLANS` + `planPrice`), `content.js` (ROLE_PAGES pharmacy/doctor/patient/supplier/rural, ROLE_UI, FAQ_COMMON, SAVINGS_MODEL), `src/tour/scripts.js` (`TOUR_FOR_ROLE`).
