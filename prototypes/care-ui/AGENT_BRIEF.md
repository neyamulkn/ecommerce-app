# Shared brief for everyone building the Care UI prototype

Project: `C:\laragon\www\gofly-app\prototypes\care-ui` — a standalone **React 19 + Tailwind CSS 4 + Vite + React Router 7 (HashRouter) + lucide-react** prototype. **Static demo data that behaves like the real thing** (actions change state; state persists in localStorage). No backend. Later the store actions become API calls, so keep data shapes realistic.

Product: Bangladesh pharmacy SaaS growing into a care platform (Pharmacy, Doctor incl. rural provider "পল্লী চিকিৎসক", Patient, Supplier, Admin, Partner portals). Read these before starting:
- `C:\Users\neyam\Downloads\fermecy_analysis\FINAL_PORTAL_MENU_v1.md` — final portals, menus, decisions (★ = real-life additions).
- Detailed discussion notes (search them for your topic): `C:\Users\neyam\Downloads\fermecy_analysis\notes_*.md`
  - notes_02 (inventory, POS, menu blueprint sections 1–46, units/packaging), notes_11 (supplier network, invites, goods receive, pricing, P2P, POS discount), notes_03_06 (AI care, doctor portal, slots, specialist request, rural provider), notes_08_09_12 (prescription engine, Rx registry, follow-up, payment rules), notes_04_07_13 (staff/outlet model, stock), notes_14_15 (portals, admin, medicine knowledge base).

## Read first (do NOT edit these shared files)
- `src/mock/store.jsx` — `useStore()` gives all state + actions. Core actions: `completeSale, savePurchase, addRequest, setRequestStatus, receiveCustomerPayment, paySupplier, inviteSupplier, addExpense, sendToPos(lines, meta), clearPosDraft, setLang, reset, notify(msg, tone)`, helpers `stockOf(medicineId)`, `medicineById(id)`, `L(bn, en)` (language), exported `stockStatus`, `deductFefo`, `nextId`.
- `src/mock/slices/shared.js` — cross-portal actions: `saveRx, issueRx, grantRxAccess, rxToPos, bookAppointment, setAppointmentStatus, upsertCase, placeOrder, setOrderStatus, sendSupplierRequest, submitOffer, acceptOffer, createPO, dispatchPO, receivePO`.
- Data: `src/mock/data.js` (medicines with `pack` levels in BASE units, batches, suppliers, customers, sales…), `src/mock/care.js` (doctors, patients, appointments, careCases, specialistRequests, prescriptions, followups, orders, networkPharmacies, p2p), `src/mock/trade.js` (supplierRequests+offers, purchaseOrders, statements, supplierOutletBook, supplierTeam, supplierZones).
- UI kit `src/ui/kit.jsx`: `Button(variant primary|soft|outline|ghost|danger|amber, size sm|md|lg|icon)`, `Card`, `Badge(tone)`, `PageHeader`, `Stat`, `Sheet` (bottom sheet on phone / dialog on desktop, props open,onClose,title,footer,wide), `Field`, `Input`, `Select`, `Tabs`, `Segmented`, `QtyStepper`, `Empty`, `SectionTitle`. Helpers `src/lib/format.js`: `taka, pct, packText(baseQty, pack), unitBase(med, unit), daysFromNow, daysUntil, shortDate, timeOf, isToday, cx`.
- Shell `src/ui/AppShell.jsx` — `<AppShell portal={{home,title,brand,subtitle,icon,menu,bottomNav,primary,user,searchPlaceholder,topExtra}} />`; menu items `{label,bn,icon,to,plan,children:[{label,to}]}`; bottomNav max 4 items (one may be `primary:true`), a 5th "আরও" (More) button is added automatically.
- Look at existing pages for style: `src/portals/pharmacy/Dashboard.jsx, Pos.jsx, Purchase.jsx, Stock.jsx, Requests.jsx, Suppliers.jsx`.

## Your state & actions
Put new state/actions ONLY in your own slice file `src/mock/slices/<yours>.js` (contract is in the file header). Prefix new state keys with your area (e.g. `doc_`, `pat_`, `adm_`). Your actions may update shared keys via `setState(s => ({...s, ...}))`. Seed realistic Bangladeshi demo data (real brands/companies/areas, ৳ amounts, Bangla names).

## Rules
- Edit ONLY the files listed as yours. Never edit shared files, other people's files, `main.jsx`, `package.json`. No new npm dependencies.
- Mobile-first (most users are on Android phones): design at 360px first, then md/lg. Touch targets ≥44px, primary action reachable at the bottom, forms in `Sheet`, tables become cards below `md`, `inputMode="numeric|decimal|tel"` on number fields. Desktop gets tables/sidebars.
- UI text mainly Bangla (English terms where the industry uses them: POS, Batch, Rx…). Wrap new user-facing labels in `L('বাংলা', 'English')` where easy.
- Every button must DO something in the demo (change state, open a sheet, navigate, or `notify(...)` explaining what the real app does). No dead screens.
- Follow chat decisions: stock only rises on purchase / goods receive; adjustments need a reason; AI never finalizes a sale or prescription; provider (পল্লী চিকিৎসক) cannot issue prescriptions; prescriptions open only via Rx code/QR/phone+OTP ("Allow once") — **বদলেছে (২০২৬-১১-১৪):** এই code/QR পথ যেমন আছে থাকবে, কিন্তু এর বাইরে consent screen / access log / মেয়াদ বানানো হবে না; no bidding on doctor fees; Wallet is NOT built (payments: Cash/bKash/Card/gateway).
- Verify with: `npx vite build --outDir node_modules/.tmp-build-<yourname> --emptyOutDir` from the project folder (do NOT start a dev server; do NOT build into `dist`). Fix all errors. Also sanity-check imports/exports by reading your code once.
- When done, reply with: files changed, screens built (route → what it does), any action you needed but could not add, and anything left unfinished.
