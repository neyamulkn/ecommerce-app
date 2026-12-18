# টিম ও এলাকা / Team & territory
**Portal:** Partner · **Menu:** টিম ও এলাকা · **Routes:** `/partner/team` · **Who:** partner · **Plan/add-on:** — · **MVP phase:** 2

## 1. What it does
"আপনার সাথে কাজ করা সহকারী এজেন্ট": the partner's territory (e.g. Rangpur Sadar & Mithapukur) and assistant agents (name, area, phone, leads, conversions, active). Turning an assistant off stops them taking new leads ("বন্ধ — নতুন লিড নিতে পারবে না").

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Territory card | areas assigned by admin | view (request change) |
| Assistant list | Rubel Mia (Pirganj) 6 leads / 1 conversion … | active toggle |
| "নতুন সহকারী এজেন্ট" FormDrawer | নাম, মোবাইল, এলাকা | save (`bizAdd ptn_team`) → app link SMS |
| EmptyState "এখনো কোনো সহকারী নেই" | — | add |

## 3. User flows
1. Partner adds Shapla Khatun (Rangpur Sadar) → SMS → she logs in with OTP as assistant → her leads count toward the partner.
2. Assistant inactive → existing leads stay; partner can reassign.

## 4. Business rules
- Territory set by admin (locations); leads outside territory warn (not block).
- Assistant commission split is between partner and assistant offline (platform pays the partner) — open.
- Max assistants per partner (open).

## 5. Data (tables & key columns)
`partner_agents` (= `ptn_team`: id, partner_id, user_id, name, phone, area, active, leads, conversions), `partner_territories` (partner_id, location_id).

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/partner/team` | — | agents + territory | partner |
| POST | `/api/v1/partner/team` | name, phone, area | agent | partner |
| PATCH | `/api/v1/partner/team/{id}` | `{ active }` | agent | partner (`bizUpdate ptn_team`) |
| PUT | `/api/v1/admin/partners/{id}/territory` | location_ids | territory | admin |

## 7. Backend responsibilities (not visible on screen)
- Agent invite SMS; membership created on first OTP.
- Counters (leads, conversions) derived nightly or on lead events.

## 8. Integrations with other modules
Leads (agent_id), admin partners, locations.

## 9. Edge cases
- Assistant becomes a partner later → move leads with admin approval.

## 10. Open questions
- Split of commission with assistants; territory exclusivity between partners.

## 11. Prototype reference
`src/portals/partner/TeamTerritory.jsx`, `business.js` (`ptn_team`, `ptn_profile.territory`).
