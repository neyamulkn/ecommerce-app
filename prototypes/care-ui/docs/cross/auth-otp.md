# লগইন (ফোন + OTP) / Auth & OTP
**Portal:** all (prototype: Pharmacy only) · **Menu:** — · **Routes:** `/login`, `/onboarding`, profile menu → লগআউট / ইউজার বদল · **Who:** every user · **Plan/add-on:** none · **MVP phase:** 1

## 1. What it does
People sign in with their **mobile number + a 6-digit OTP sent by SMS** — no password to forget. One phone = one person (`users`). The same person can hold several memberships (e.g. owner of a pharmacy, also a community member, also a patient). After login the app picks the membership (tenant + role + outlets) and lands on the right page: cashier / sales staff → POS, owner with unfinished setup → setup wizard, others → dashboard. A new phone number becomes a new owner account and goes to the setup wizard.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| `/login` step `phone` | Enter mobile (01XXXXXXXXX), language switch, "সব পোর্টাল" link | "OTP পাঠান" |
| `/login` step `otp` | 6-digit code, resend timer, demo hint | "লগইন" |
| `/login` step `new` | Number not found → owner name for a new pharmacy | "নতুন ফার্মেসি খুলুন" → `/onboarding` |
| Demo users list | Prototype only: pick a seeded staff member (`DEMO_USERS`) | select → OTP |
| Profile sheet (AppShell) | Shows name, role, outlet, plan, add-ons; switch user, logout | "লগআউট" |

## 3. User flows
1. **Existing staff:** enter phone → server sends OTP (SMS, Bangla text, app hash for Android auto-read) → enter code → server verifies → returns user + memberships → client picks the membership (if more than one tenant, show a picker) → land by role.
2. **New owner:** phone not registered → "নতুন ফার্মেসি" → name → OTP verified → create `users` row + `organizations` (type pharmacy, status `trial`) + membership role owner + default outlet `main` → `/onboarding`.
3. **Invited staff:** owner adds staff (name, phone, role, outlets) in Staff or setup wizard → staff row status `invited` + SMS invite → staff logs in with OTP → membership becomes `active`.
4. **Logout:** revoke token / session; local POS offline queue is kept (see `cross/offline-pos.md`) and must sync before another user can open the register on that device.
5. **Switch user (shared counter device):** logout → login as the other person; open register belongs to the person who opened it.

## 4. Business rules
- OTP: 6 digits, valid 5 minutes, max 5 verify attempts per code, max 3 sends per 15 minutes per phone and per IP; resend after 60 s. Demo OTP `123456` exists only in the prototype.
- Phone normalised to `8801XXXXXXXXX` (strip spaces/dashes, accept 01… / +880…).
- Landing: `cashier`, `sales_staff` → `/pharmacy/pos`; owner with `setup_done = false` → `/onboarding`; others → `/pharmacy`.
- Working outlet after login: owner/co-owner keep last outlet (may choose "সব আউটলেট"); others get their first assigned outlet (`sessionLogin`).
- A suspended organization or a membership with status `inactive` cannot log into that tenant (still can use community/patient identity).
- Admin users: phone OTP **plus** mandatory 2FA (TOTP or SMS) — `adm_gateways` "Admin 2FA বাধ্যতামূলক".
- Patients: OTP login with the family's phone; family members are profiles under the guardian (not separate logins).
- Never put the phone or OTP in a URL.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `users` | id, phone (unique), name, lang (bn/en), last_login_at, status | global (not tenant scoped); soft delete |
| `otp_codes` | id, phone, code_hash, purpose (login/claim/rx_access/consent), attempts, expires_at, used_at, ip | prune after 24 h |
| `memberships` | id, user_id, organization_id, role, status (invited/active/inactive), outlet_ids (json) or pivot `membership_outlets`, pos_mode (easy/fast), staff_code | tenant scoped by organization_id |
| `personal_access_tokens` | Sanctum | device name = "counter-1" etc. |
| `login_events` | id, user_id, organization_id, ip, device, at, result | security audit |
Relations: users 1–n memberships n–1 organizations; memberships n–n outlets.

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| POST | `/api/v1/auth/otp` | `{ phone, purpose: 'login' }` | `{ sent: true, resend_in: 60 }` | public, throttled |
| POST | `/api/v1/auth/verify` | `{ phone, code, device }` | `{ token, user, memberships[], is_new }` | public, throttled |
| POST | `/api/v1/auth/register-owner` | `{ phone, code, owner_name }` | `{ token, organization, membership }` | public (valid OTP) |
| POST | `/api/v1/auth/select-membership` | `{ membership_id, outlet_id? }` | `{ session }` | authenticated |
| POST | `/api/v1/auth/logout` | — | 204 | authenticated |
| GET | `/api/v1/me` | — | user + active membership + access (role, plan, addons, perms, scope, outlets) | authenticated |
| PATCH | `/api/v1/me/outlet` | `{ outlet_id \| 'all' }` | session | `all` only scope=all (owner/co_owner) |

## 7. Backend responsibilities (not visible on screen)
- `OtpService::send()` hashes the code, rate limits (RateLimiter keys `otp:phone`, `otp:ip`), dispatches `SendSmsJob` on queue `sms-otp` (high priority, separate from bulk SMS).
- `AccessService::for(membership)` returns the same structure as prototype `accessOf()`: role, plan, addons, perms (role defaults + tenant overrides), scope, outlets — cached per membership 5 min, busted on staff/perm/plan change.
- Events: `UserLoggedIn` → audit `login_events`; `StaffInvited` → invite SMS.
- Audit: login success/failure, outlet switch (`stk_audit` style row "এখন কাজ করছেন: …").
- Do not count OTP SMS against the tenant's SMS credit (platform pays) — but log in `sms_messages` with kind `otp`.

## 8. Integrations with other modules
- `cross/roles-permissions.md` (access object), `cross/tenancy-multi-outlet.md` (outlet scope), `public/login-onboarding.md` (wizard), `pharmacy/staff-roles-permissions.md` (invites), `pharmacy/day-close-register.md` (register owner), `cross/notifications-sms.md` (OTP gateway, fallback gateway).
- Same OTP service is reused for: Rx access by phone ("Allow once"), supplier claim (`sup_claim`), patient consent.

## 9. Edge cases
- SMS gateway down → automatic fallback gateway (BulkSMSBD) → else show "SMS যায়নি — ১ মিনিট পর আবার চেষ্টা করুন".
- Number belongs to staff of two pharmacies → membership picker.
- Owner changes phone → OTP on both old and new number, audit row.
- Offline at login → cannot log in; but a device already logged in keeps selling offline.
- Staff removed while logged in → token revoked; next request 401 → back to login.

## 10. Open questions
- Device binding / trusted device for counters (PIN instead of OTP every day)?
- Should cashiers need a 4-digit PIN for quick switch on a shared device (attendance already uses a PIN)?
- Token lifetime for the counter (12 h shift vs 30 days)?

## 11. Prototype reference
`src/Login.jsx`, `src/mock/slices/session.js` (`DEMO_USERS`, `DEMO_OTP`, `findDemoUser`, `sessionLogin`, `sessionLogout`, `sessionSetOutlet`), `src/ui/AppShell.jsx` (ProfileSheet, OutletSheet). data-tour ids: `login-code`, `login-send`, `login-demo-users`, `login-<role>`.

- **Staff login (2026-11-14):** the phone is matched against the pharmacy's staff list (`stk_staff`) as well as the demo users; role and outlets come from the Staff page; invited → active on first login; suspended → refused. See cross/tenancy-multi-outlet §14.
