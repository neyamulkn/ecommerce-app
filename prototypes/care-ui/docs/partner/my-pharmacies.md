# আমার ফার্মেসি / My pharmacies (trial → paid, setup checklist)
**Portal:** Partner · **Menu:** আমার ফার্মেসি · **Routes:** `/partner/pharmacies` (tabs all, trial, paid) · **Who:** partner, assistant (own) · **Plan/add-on:** — · **MVP phase:** 2

## 1. What it does
Pharmacies the partner registered (status ট্রায়ালে / টাকা দিয়েছে) with a simple **setup checklist** and ONE **"পরের ধাপ"** action: ওষুধের তালিকা সাজানো → শুরুর স্টক তোলা → কর্মী যোগ করা → প্রথম বিক্রি করা. Each step has a one-line hint for the agent. A setup video/checklist can be sent to the owner by WhatsApp.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Tabs সব · ট্রায়ালে · টাকা দিয়েছে | filter | — |
| Pharmacy card | name, area, status, progress bar "সেটআপ কতটা শেষ", checklist rows, next step + hint | "পরের ধাপ — হয়ে গেছে"; untick ("আবার বাকি করুন") |
| Card actions | "সেটআপ ভিডিও" (WhatsApp), demo "ফার্মেসি টাকা দিল" | — |
| EmptyState "এখনো কোনো ফার্মেসি নেই" | — | → Leads |

## 3. User flows
1. Modern Mor Pharmacy (trial, catalog ✓ stock ✓) → next "কর্মী যোগ করা" → agent helps add staff → tick.
2. First real sale at the counter → tick "প্রথম বিক্রি করা" (real build: auto from the pharmacy's first `SaleCompleted`).

## 4. Business rules
- Checklist order fixed; the first unticked item is the next step.
- In the real build ticks are **derived from tenant events** (catalog count > N, opening stock > 0, staff invited, first sale) — the partner cannot fake them; manual tick only as "helped" note.
- Partner sees only setup progress, never the pharmacy's sales amounts or stock values.
- Admin's onboarding checklist has 6 tasks (adds supplier, printer); partner's has 4 — share one source (open).

## 5. Data (tables & key columns)
`partner_leads.onboarding` json or derived view `pharmacy_onboarding_status` (organization_id, catalog_done_at, stock_done_at, staff_done_at, first_sale_at, supplier_done_at, printer_done_at) shared with admin onboarding.

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/partner/pharmacies?status=` | — | list with progress | partner/assistant |
| POST | `/api/v1/partner/pharmacies/{lead}/onboarding` | `{ step, done }` | progress (manual note) | partner (`bizUpdate ptn_leads onboarding`) |
| POST | `/api/v1/partner/pharmacies/{lead}/send-setup-video` | — | 204 | partner |

## 7. Backend responsibilities (not visible on screen)
- Listeners on tenant events update `pharmacy_onboarding_status` (same as admin Support onboarding).
- WhatsApp/SMS template send (platform-paid).

## 8. Integrations with other modules
Leads, admin support onboarding, pharmacy setup wizard, billing (paid).

## 9. Edge cases
- Pharmacy churns (expired) → card shows "মেয়াদ শেষ" and a renewal nudge.

## 10. Open questions
- Should renewal bonus depend on completed setup?

## 11. Prototype reference
`src/portals/partner/MyPharmacies.jsx`, `util.js` (`ONBOARDING`, `ONBOARDING_HINT`), `business.js` (`ptn_leads.onboarding`, `ptn_setLeadStatus`), admin `adm_onboarding`.
