# NKPharmix — UI Prototype (static data)

Self-contained **React 19 + Tailwind CSS 4 + Vite + React Router 7** prototype of all six portals in
`Downloads/fermecy_analysis/FINAL_PORTAL_MENU_v1.md`: Pharmacy, Doctor, Patient, Platform Admin,
Supplier, Partner. All data is static demo data (`src/mock/`) but behaves like the real thing and is
shared between portals — a doctor's prescription shows up for the patient and the pharmacy, a
patient's order reaches the pharmacy, a supplier's dispatch becomes the pharmacy's Goods Receive.
State is kept in the browser; **More (আরও) → Reset demo data** restores it.

```bash
cd prototypes/care-ui
npm install
npm run dev        # http://localhost:5190  (also on your LAN for phone testing)
```

## Structure

- `src/mock/data.js, care.js, trade.js` — seed data (medicines, batches, doctors, patients, Rx, orders, supplier trade).
- `src/mock/store.jsx` — one store; core pharmacy actions. `src/mock/slices/*.js` — per-area state and actions
  (`shared` = cross-portal, `pharmacySales`, `pharmacyStock`, `pharmacyCare`, `doctor`, `patient`, `business`).
- `src/ui/` — UI kit and the shared `AppShell` (sidebar on desktop, bottom nav + sheets on phone).
- `src/portals/<portal>/` — screens and `routes.jsx` for each portal.

## Making it dynamic later

Screens only talk to the store. Replace each store/slice action with an API call that returns the same
shape, then move the screens into `resources/js/portals/...` of the real app.

## Removing it

Independent of the Laravel app (own `package.json`, Vite config and port 5190) and locally excluded
from git (`.git/info/exclude`). Delete `prototypes/care-ui` when it is no longer needed.
