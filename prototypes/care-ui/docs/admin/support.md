# সাপোর্ট / Support (tickets, announcements, onboarding tasks)
**Portal:** Admin · **Menu:** সাপোর্ট · **Routes:** `/admin/support` (tabs tickets, announcements, onboarding) · **Who:** Support, Super Admin · **Plan/add-on:** Enterprise = dedicated support (priority) · **MVP phase:** 1

## 1. What it does
"অভিযোগ/প্রশ্ন, ঘোষণা আর নতুন ফার্মেসির সেটআপ": a ticket inbox with chat-style messages per organization (priority, status), platform announcements to an audience (all pharmacies, suppliers, a district…), and a customer-success checklist per new pharmacy (catalog, stock, staff, supplier, first sale, printer) owned by a CS person.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Tab টিকিট | বিষয়, org, জরুরি কতটা (high/medium/low), সময়, অবস্থা (open/pending/resolved) | drawer: message thread + reply box "পাঠান"; status change; "দেখার অনুমতি চান" link |
| Tab ঘোষণা | শিরোনাম, কারা দেখবে, status draft/published | "নতুন ঘোষণা" FormDrawer → publish |
| Tab সেটআপের কাজ | org, owner (CS), 6 tasks with ticks | tick task / call |
| EmptyStates | "এখনো কোনো মেসেজ নেই", "এখনো কোনো ঘোষণা নেই", "সেটআপের কোনো কাজ বাকি নেই" | — |

## 3. User flows
1. Owner reports "POS প্রিন্টারে বাংলা ফন্ট ভেঙে যাচ্ছে" from Help → ticket TK-301 high → Support replies with steps → if needed requests Support Access (Organizations) → resolves → owner gets SMS/bell.
2. Curator drafts "DGDA দাম বদল — Napa, Seclo, Comet" → audience সব ফার্মেসি → publish → bell (+ optional SMS) to every owner.
3. New pharmacy Padma → onboarding row (catalog ✓) → CS calls to finish stock/staff/supplier → ticks → first sale auto-ticked by event.

## 4. Business rules
- Ticket priority affects SLA (high 2 h, medium 8 h, low 24 h — proposal); Enterprise tickets default high.
- Tenant users see only their own tickets; Support sees all.
- Announcements: draft → published (immutable after publish; can be archived); audience filter by org type, plan, division/district.
- Onboarding tasks auto-tick from events (catalog imported, opening stock > 0, staff invited, supplier added, first sale, printer test) and can be ticked manually.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `support_tickets` (= `adm_tickets`) | id (TK-…), organization_id, opened_by, subject, priority, status, assigned_to, sla_due_at, at | |
| `support_messages` | ticket_id, author_type (tenant_user/admin), author_id, text, file_ids, at | |
| `announcements` | id, title, body, audience json, status, published_at, by | |
| `announcement_reads` | announcement_id, user_id, read_at | |
| `onboarding_checklists` (= `adm_onboarding`) | organization_id, owner_admin_id, tasks json {catalog, stock, staff, supplier, firstSale, printer}, completed_at | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/admin/tickets?status=` | — | list | Support |
| POST | `/api/v1/admin/tickets/{id}/messages` | `{ text }` | message | Support |
| PATCH | `/api/v1/admin/tickets/{id}` | `{ status, priority, assigned_to }` | ticket | Support (`bizUpdate adm_tickets`) |
| POST | `/api/v1/support/tickets` | `{ subject, text, priority }` | ticket | any tenant user / doctor / supplier |
| GET/POST | `/api/v1/support/tickets/{id}/messages` | text | thread | ticket owner |
| CRUD | `/api/v1/admin/announcements` (+ `/{id}/publish`) | title, audience | row | Support/Curator |
| GET | `/api/v1/announcements` | — | for me | auth |
| GET/PATCH | `/api/v1/admin/onboarding/{org}` | `{ tasks }` | checklist | Support |

## 7. Backend responsibilities (not visible on screen)
- `TicketSlaJob` every 15 min → overdue tickets flagged, Support bell.
- `AnnouncementPublished` → fan-out notifications in chunks (queue `notifications`).
- Onboarding listeners on `MedicinesImported`, `OpeningStockAdded`, `StaffInvited`, `SupplierAdded`, `SaleCompleted` (first), `PrinterTested`.
- Audit: announcement publish, ticket assignment/status.

## 8. Integrations with other modules
Pharmacy Help & Learning (create ticket), Organizations (support access), Notifications, Setup wizard (checklist).

## 9. Edge cases
- Ticket from a suspended org → still allowed.
- Announcement with typo after publish → archive and republish.

## 10. Open questions
- In-app chat vs WhatsApp support channel; phone hours "সকাল ৯টা থেকে রাত ১০টা" from landing.
- SLA numbers.

## 11. Prototype reference
`src/portals/admin/Support.jsx`, `business.js` (`adm_tickets`, `adm_announcements`, `adm_onboarding`).
