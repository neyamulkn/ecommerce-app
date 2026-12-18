# NKPharmix — module docs (prototype → real build)

Purpose: for every menu/page, explain **what it does, how the user flow works, and what the backend must do** (things you cannot see from the screen: server-side calculations, transactions, permissions, jobs, events, notifications, audit). Use these when building the real Laravel 12 + React 19 app.

Source of truth for the prototype: `src/mock/slices/*` (seed = data shape, actions = future API), `src/portals/*` (screens), decision briefs in the prototype root (POS_BRIEF.md, CARE_BRIEF.md, CARE_BRIEF_2.md, UI_PATTERNS.md, OVERLAYS_API.md, GLOSSARY.md, UI_FIX.md).

**Rule:** whenever a prototype module changes, update its doc in the same change.

## Layout
- `00-overview.md` — portals, roles, plans/add-ons, module map, MVP phase per module.
- `cross/` — cross-cutting: auth-otp, roles-permissions, plans-addons-fees, notifications-sms, ai-care-engine, care-case, search-names, offline-pos, audit-log, ui-kit, files-uploads, tenancy-multi-outlet.
- `known-issues.md` — every gap found between the prototype and the decisions, grouped by risk. **Read before building a module.**
- Note: the reports docs are `pharmacy/analytics.md` and `admin/platform-reports.md` (a tool blocked the name `reports.md`).
- `pharmacy/`, `doctor/`, `patient/`, `supplier/`, `partner/`, `admin/`, `community/`, `facility/`, `public/` — one file per module (menu item or group). `facility/` = lab, diagnostic, ambulance (clinic / hospital later).
- `backend/` — `db-map.md` (all tables + key columns + relations), `api-index.md` (all endpoints), `jobs-scheduler.md` (queued jobs + cron), `events.md` (domain events → listeners/notifications).

## Module doc template (copy for every module)
```md
# <Module name — Bangla / English>
**Portal:** … · **Menu:** … · **Routes:** `/pharmacy/...` · **Who:** roles · **Plan/add-on:** … · **MVP phase:** 1/2/3

## 1. What it does
One paragraph, plain words.

## 2. Screens
| Screen / overlay | Purpose | Main action |

## 3. User flows
Numbered steps for each main flow (happy path), incl. who does what.

## 4. Business rules
Bullet list (calculations, limits, validations, what AI must never do, etc.).

## 5. Data (tables & key columns)
| Table | Key columns | Notes (indexes, soft delete, tenant scope) |
Relations.

## 6. API
| Method | Path | Request | Response | Permission |

## 7. Backend responsibilities (not visible on screen)
- Server-side calculations / single source of truth
- Transactions & row locks (e.g. stock deduction)
- Permission/plan/add-on checks (policy names)
- Jobs / scheduler (queue name, schedule)
- Events → listeners → notifications (SMS/push/email)
- Audit log entries
- Caching / performance notes

## 8. Integrations with other modules
Which modules it calls / is called by, and the data passed.

## 9. Edge cases
Offline, zero stock, partial payment, cancellations, concurrency, refunds, etc.

## 10. Open questions
Undecided business rules.

## 11. Prototype reference
Files, slice actions, data-tour ids, demo data ids.
```
