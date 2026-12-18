# UI finish pass — fix list (from the full audit)

Goal: every page feels like the new landing/role pages — Bangla-first, plain words, one primary action, 44px targets, readable in light AND dark, consistent shared components. Non-tech users (shop owners, cashiers, doctors, rural providers, patients). Language rule: Bangla first everywhere (admin too); English only as a small secondary word where it helps (brand/medicine names stay as is). Numbers/dates: Bangla digits when lang=bn, Latin when en.

## Phase 0 — shared foundations (Agent F0, BEFORE portal agents)
1. Dark mode: `bg-ink` (and `text-ink` on dark surfaces) and arbitrary `bg-[#…]` classes are not remapped → selected tabs/chips show white on near-white. Fix in src/ui/theme.js (map bg-ink → dark-friendly strong surface with light text, handle `bg-[#…]` used in the code — or replace those classes in source with tokens). Check all ~27 files with `bg-ink` / `bg-[#`: ui/kit.jsx, community/Layout.jsx, community/ui.jsx, pharmacy/F_ui.jsx, admin/common.jsx, patient/common.jsx, doctor/RxBuilder.jsx … Selected/active state must be readable in both themes.
2. `PageHeader` in kit.jsx: Bangla title first (`title` = bn, optional small `en`), consistent size/spacing, actions area with max one primary.
3. `StatusBadge` in kit.jsx with a Bangla label map (Done/Active/Trial/Paid/Due/Overdue/Urgent/Pending/Dispatched/Delivered/Cancelled/Draft/Submitted/Approved/Rejected/Open/Closed/Refunded/…) + tones.
4. Shared formatters in src/lib/format.js: `fmtMoney`, `fmtNum`, `fmtQty` (Bangla unit text like "৪ বক্স + ২ স্ট্রিপ" — reuse the POS formatter in pos/logic.js / MedCard.jsx), `fmtTime`, `fmtDate` (dd/mm/yyyy), `fmtKm` — all following `lang` (Bangla digits for bn). Make `taka()` follow lang.
5. Link-button style: a `LinkButton`/`Button variant="link"` with `min-h-11` for "সব দেখুন / সব →" etc.
6. `ChipTabs` in kit.jsx: horizontal chips with fade edge on overflow, and an "আরও" Menu when > N (default 4) items; used for filters, date ranges, report pickers, settings sections.
7. `EmptyState` (exists as `Empty`?) — friendly icon + one-line explanation + one action; make sure it's the standard.
8. AppShell: hide the center floating cart/POS button on pages that declare a sticky bottom action bar (e.g. a context/prop or data attribute), or lift sticky bars above the nav; header outlet/identity text `min-w-0 truncate`; doctor portal account switcher → shared `Menu` (no native <select>) with truncation; Home icon in pharmacy bottom nav = house (not the same grid icon as "আরও").
9. Hit targets: shared checkbox row component (whole row clickable, 44px), info "?" buttons 44px.
10. Every layout (patient, community, landing) has a visually-hidden <h1> page title.
Document the new APIs at the bottom of OVERLAYS_API.md (section "Page kit").

## Phase 1 — portals (parallel agents, after F0)
Apply Phase-0 components everywhere + fix these:

### Pharmacy A (POS, dashboard, sales, returns, held, finance, P&L, reports, registers, settings, day close, assistant, labels)
- POS: "Pay" → "টাকা নিন"; held chip gets "হোল্ড" label; chip row fade/wrap; one primary above the fold (others outline).
- Dashboard: "আজকের কাজ" collapsed to top 3 + "আরও"; KPIs first; one primary tile (নতুন বিক্রি).
- Held: Bangla title, "আবার খুলুন", EmptyState. Sales: Bangla title, "বাতিল (Void)". Returns: Bangla, ~~"আলাদা রাখা"~~ **"বিক্রি বন্ধ"** for Quarantine (GLOSSARY.md wins).
- Labels: row-click checkboxes 44px; Bangla title, "প্রিন্ট (০)".
- Finance: shorten KPI label; sticky bar vs floating button; "সেটিং" 44px; collapse sections (top 3 accounts); one primary per expense row; date chips via ChipTabs; 44px toggles.
- P&L: "ব্যাখ্যা" buttons 44px. Reports: grouped report picker with Bangla names (বিক্রি, লাভ, কেনা, স্টক, হারানো চাহিদা, VAT …).
- Registers: Bangla. Settings: replace long English tab row with a Bangla settings list page (sections as rows). Day close title "দিনশেষের হিসাব". Assistant: 44px buttons.
### Pharmacy B (medicines, new medicine wizard, stock, movements, adjustments, import, packaging, price update, catalog, purchase orders, expiry claims, purchase returns/history, suppliers, customers, prescriptions, requests, stock network, doctor network, online orders, transfers)
- Medicines: Bangla title/chips, Bangla unit text via fmtQty; CTAs in one row (second outline). New medicine wizard: Bangla step names.
- Stock: Bangla title/actions (~~সমন্বয়~~ স্টক ঠিক করুন, ট্রান্সফার, ~~আসা-যাওয়া~~ স্টকের হিসাব, কেনা, তাক — GLOSSARY.md wins); "+ Request" → 44px chip; filters: top 4 + "আরও ফিল্টার", plain words (no "বাকেট").
- Movements, adjustments (reason chips), import, packaging, price update, catalog tabs, stock network tabs: Bangla.
- Purchase orders: Bangla, ≤4 tabs. Expiry claims: Bangla; per-row action secondary. Purchase returns/history: Bangla + filter + EmptyState.
- Requests: 44px targets; Bangla. Doctor network: Bangla title, tabs, one primary. Online orders: friendly EmptyState explaining how orders arrive. Transfers locked: PlanCard upsell with feature preview.
### Doctor + Patient
- Doctor RxBuilder (d1 and rural p1): sticky bar above nav / no FAB overlap; "সেভ"; Bangla-first field labels ("কী সমস্যা (C/C)", "কবে থেকে, কীভাবে (HPI)", "আগের রোগ (P/H)", "চলমান ওষুধ (D/H)", "মূল্যায়ন") — abbreviations small.
- Doctor dashboard: real serial numbers; follow-up card labelled rows (জরুরি / দেখুন / ভালো); Bangla quick tiles fitting 2 lines; p1 upsell below actions; toast position.
- Doctor queue/patients/rx/consult/earnings/pharmacy/followups/profile/specialists/ai: Bangla titles, buttons, sections; consult EmptyState with one CTA; p1 earnings simplified; 44px icon buttons.
- Patient home dose cards: "খেয়েছি" primary, rest in ⋯ Menu; bottom nav single active item (fix matching in PatientLayout); Rx page one CTA + Bangla; waiting "জানাবেন" 44px; Me 44px rows + Bangla; medicines empty state with common/recent; desktop lg two-column layout.
### Admin + Supplier + Partner + Community + Public
- Admin: Bangla-first across master, verification, system, orgs, support; consistent table headers; row chevron/action; 44px links; locations expandable tree.
- Supplier: Bangla titles/KPIs/banner/tabs ("আপনার সাপ্লায়ার প্রোফাইল দাবি করুন"); EmptyStates.
- Partner: 44px pipeline rows, Bangla stages; Bangla titles; pharmacy onboarding as checklist + single "পরের ধাপ"; EmptyStates.
- Community: dark-mode header/tab/chip (after F0 verify); composer "ডাক্তার খুঁজি"; larger hit areas; header identity truncate/badge; groups discovery "যোগ দিন" list; find page Bangla + secondary per-card button.
- Public: /for/partner → proper redirect or page; Bangla km/area text; lighter search chips; onboarding progress non-interactive; date dd/mm/yyyy.

## Rules for all agents
Never write files with PowerShell Get-Content/Set-Content (corrupts Bangla) — Edit/Write tools only. Never git add/commit. Keep routes, store actions, data-tour attributes and tours working. Use only the kit + overlay kit (UI_PATTERNS.md, OVERLAYS_API.md). Verify with a vite build into node_modules/.tmp-build-<name> and delete it afterwards.
