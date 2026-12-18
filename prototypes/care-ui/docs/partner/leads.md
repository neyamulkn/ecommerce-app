# লিড / Leads (pipeline & visit notes)
**Portal:** Partner · **Menu:** লিড · **Routes:** `/partner/leads` (`?tab=<stage|kind>`, `?add=1`, `?open=<id>`) · **Who:** partner, assistant agents · **Plan/add-on:** — · **MVP phase:** 2

## 1. What it does
"দোকানে গিয়ে সাথে সাথে লিড ও ভিজিটের কথা লিখে রাখুন": capture pharmacies and doctors / পল্লী চিকিৎসক as leads at the shop, move them through the pipeline **খুঁজে পেয়েছি → কথা হয়েছে → ডেমো দেখানো → ট্রায়ালে → টাকা দিয়েছে**, keep dated visit notes and a next-visit date, call with one tap. Moving a pharmacy to **trial** creates/updates it in Admin as a trial pharmacy; **paid** creates a pending commission.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Filter chips সব / stage / kind (ফার্মেসি, ডাক্তার / পল্লী চিকিৎসক) | list | — |
| Lead card | name, owner/contact, area, stage badge, last note | open |
| "নতুন লিড" FormDrawer | ধরন, নাম, মালিক / যোগাযোগ, মোবাইল, এলাকা / বাজার, ভিজিটের নোট | save (`ptn_addLead`) |
| Lead drawer | tel link, Pipeline stepper (tap a stage), next visit date, notes timeline + add note | `ptn_setLeadStatus`, `ptn_addNote`, `bizUpdate nextVisit` |

## 3. User flows
1. At Pirganj Drug House → "নতুন" → kind pharmacy, name, owner Rezaul Karim, phone, area → saved `discovered`.
2. Demo on phone → stage "ডেমো দেখানো" + note "মোবাইলে POS ডেমো দেখালাম, ছেলেকে দিয়ে চালাবে" + next visit in 2 days.
3. Owner agrees → "ট্রায়ালে" → server creates organization (Starter, trial 14 days, partner = me) or updates existing by phone → admin sees new trial pharmacy → owner gets OTP login SMS.
4. Pays first bill by bKash → "টাকা দিয়েছে" (or automatically on first paid invoice) → commission ৳240 pending → admin approves.

## 4. Business rules
- Stages: discovered → contacted → demo → trial → paid (can move back except from paid).
- Duplicate check by phone across all partners: a lead already owned by another partner (active in last 90 days) cannot be added (attribution conflict → admin).
- Trial creation needs pharmacy owner consent (OTP to owner's phone) in the real build — the partner cannot open an account silently.
- Paid status should come from billing (first `SaasInvoicePaid` of an attributed org), not a manual tap; manual tap kept only for demo.
- One base commission per lead (`!c.bonus` check); renewal bonus separate.
- Doctor leads have no onboarding checklist and no commission in the prototype (open).

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `partner_leads` (= `ptn_leads`) | id (LD-…), partner_id, agent_id, kind (pharmacy/doctor), name, owner, phone, area/location_id, status, at, next_visit_on, paid_at, organization_id, onboarding json | unique active (phone) |
| `partner_lead_notes` | lead_id, at, text, by | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/partner/leads?status=&kind=` | — | list | partner / assistant (own) |
| POST | `/api/v1/partner/leads` | kind, name, owner, phone, area, note | lead | partner/assistant (`ptn_addLead`) |
| PATCH | `/api/v1/partner/leads/{id}` | `{ next_visit_on }` | lead | owner of lead |
| POST | `/api/v1/partner/leads/{id}/notes` | `{ text }` | note | owner of lead (`ptn_addNote`) |
| POST | `/api/v1/partner/leads/{id}/status` | `{ status }` | lead (+ organization, commission) | owner of lead (`ptn_setLeadStatus`) |
| POST | `/api/v1/partner/leads/{id}/start-trial` | `{ owner_otp }` | organization | partner |

## 7. Backend responsibilities (not visible on screen)
- Status change to trial: transaction → organization create/update (match by phone), subscription trial, `partner_id` set, owner user + membership, OTP/login SMS; `PartnerTrialStarted`.
- `SaasInvoicePaid` for an attributed org (first) → lead paid + commission pending (`PartnerConversion` event).
- Audit lead status changes affecting organizations.

## 8. Integrations with other modules
Admin organizations (trial pharmacies), billing (paid conversion), commissions, my pharmacies, team (assistant attribution), admin locations (area suggestions from partners, e.g. "Shathibari Bazar").

## 9. Edge cases
- Owner already signed up directly → lead links to the existing org, no attribution unless within X days of the lead (open).
- Phone typo → duplicate later; admin merge.

## 10. Open questions
- Attribution window and conflict rules between partners.
- Commission for doctor/provider leads.
- Partner pipeline stages differ from admin network-growth `LEAD_STATUS` — unify?

## 11. Prototype reference
`src/portals/partner/Leads.jsx`, `util.js` (`STEPS`, `STEP_STATUS`), `business.js` (`ptn_leads`, `ptn_addLead`, `ptn_addNote`, `ptn_setLeadStatus`), admin `common.jsx` (`Pipeline`, `FormSheet`).

## 12. কম টাইপ, কিছু ভোলা যায় না (২০২৬-১১-১৫ যোগ হয়েছে)
- **এলাকা আগে থেকে ভরা:** নতুন লিডের ফর্মে "এলাকা / বাজার" ঘরে শেষ লিডের এলাকা বসে থাকে (পার্টনার সাধারণত এক দিনে এক বাজারে ঘোরেন)। বদলানো যায়।
- **ধাপ নিজে থেকে:** নোট লিখলে লিড শুরু হয় "কথা হয়েছে" থেকে, নোট না থাকলে "খুঁজে পেয়েছি"।
- **পরের ভিজিট নিজে থেকে:** তারিখ না দিলে ৩ দিন পরে বসে (`daysFromNow(3)`)। সেদিন লিডটা হোম → আজকের কাজ-এ উঠে আসে, তাই কোনো দোকান ভুলে যাওয়া যায় না।
- হোমের "পরের ধাপে" বোতাম ধাপ বদলের সাথে নোট আর পরের ভিজিটও বসায় — বিস্তারিত [dashboard.md §১২](dashboard.md)।

**Backend:** `POST /api/v1/partner/leads`-এ `status` আর `next_visit` না এলে একই default সার্ভার বসাবে (status: note আছে → contacted, নেই → discovered; next_visit = today+3)।
