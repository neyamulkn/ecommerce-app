# Demo API (`src/mock/api`)

Pages read data exactly the way the main app does, through the same two clients:

- `src/core/api/axios.js` → `api.get('/public/medicines', { params: { q } })` → `res.data` is the JSON
- `src/core/api/apiFetch.js` → `apiFetch.get('/public/areas?q=mir')` → returns the JSON

They are stand-ins with the same API as `resources/js/frontend/api/axios.js` / `apiFetch.js`. **Go-live: replace these
two files with the real ones** (base `/api/v1`, Sanctum token, 401 → login) — no page changes. The hook
`useApi('/public/medicines', { q, page })` wraps `api.get` with loading / error. The reply has the project's standard
shape (RULES/API_RULES.md):

```json
{ "success": true, "message": "Data retrieved successfully.", "data": [], "meta": { "current_page": 1, "last_page": 3, "per_page": 20, "total": 51 } }
```

| File | What it is |
| --- | --- |
| `server.js` | The demo server behind both clients: endpoint + query/body → `{ status, body }`, short network delay. |
| `routes.js` | One row per future endpoint (`GET /public/medicines/:id` …) with the handler = what the controller/service must return. |
| `respond.js` | `ok`, `fail`, `notFound`, `paginate` — the response envelopes. |
| `db.js` | The demo database = the store state (localStorage). Used for data that changes while you click (stock, serials, posts). |
| `data/*.json` | Fixed demo data, already in API shape. **Also the Laravel demo seeders.** |
| `useApi.js` | `{ data, meta, loading, error, reload }` for pages. |

## Rules
- A page never reads demo data directly for a public / list screen built from now on — it calls `useApi` / `api.get`.
- New fixed data → `data/<table>.json`, rows under `data`, **column names = database columns (snake_case)**.
- Data that other screens change (stock, appointments, posts) stays in the store; its endpoint reads `db()`.
- Writes still use store actions (one action = one future POST / PATCH, listed in `docs/backend`). They move to `api.post` the same way later.

## Speed (keep the site fast)
- No artificial delay. Test loading states with `localStorage.setItem('demo-slow', '1')`.
- `useApi` = stale-while-revalidate: a request seen before shows at once, refreshes quietly; the same request from
  several components goes out once; `ttl` (ms) for reference data (areas, specialties: 10 min).
- JSON files load lazily (`import.meta.glob`) — each its own small chunk, only when an endpoint needs it.
- Lists are paginated (`per_page` ≤ 100); search boxes debounce (`useDebounced`, 250 ms) before calling.
- Pages stay code-split (`lazy()` routes); show a skeleton while `loading`, never a blank page.
- Real build: the same endpoints get DB indexes on the searched columns, eager loading (no N+1), `Cache::remember`
  for reference data, and HTTP `Cache-Control` on public GETs.

## Laravel seeders from these files
Each `data/<table>.json` is a seeder source:

```php
// database/seeders/Demo/AreasSeeder.php
$rows = json_decode(file_get_contents(database_path('seeders/demo/areas.json')), true)['data'];
DB::table('areas')->upsert($rows, ['id']);
```

Copy `src/mock/api/data/*.json` to `database/seeders/demo/` (only in demo / staging — never production).

## Endpoints so far
- `GET /public/areas?q=` — `data/areas.json`
- `GET /public/medicines?q=&category=&generic=&page=&per_page=` — medicine master (store `adm_globalMedicines`); card has `strip_price`, `rx_required`
- `GET /public/medicine-categories` — `[{ name, count }]`
- `GET /public/medicines/{id}` — card + `info` (reviewed monograph, patient voice: uses, side effects, call-doctor-if, food — never a dose)
- `GET /public/medicines/{id}/availability` — nearby shops showing it in stock; each shop's sharing level (`nearbyView`); `sharing = none` never listed; open first, then distance
- `GET /public/medicines/{id}/alternatives` — same generic + strength + form, cheapest first, `saving_per_unit`
- `GET /public/pharmacies?q=&open_now=&delivery=&open24=` — open first, then distance (never paid ranking)
- `GET /public/pharmacies/{id}` — + `doctors_list` (chambers at this shop)
- `GET /public/pharmacies/{id}/medicines?q=` — what the shop shows in stock (empty + message when it does not share)

- `GET /public/lab-tests?q=` — `data/lab_tests.json` (Bangla name, what it is for, fasting, home, report time) + `from_price`, `places` from the labs' own price lists
- `GET /public/lab-quote?tests=CBC,TSH&home=1` — every place doing ALL the tests, cheapest total first (home fee added), per-test lines
- `GET /public/labs?q=&home=` · `GET /public/labs/{id}` (+ price list, latest 3 verified reviews; rating only after 5 reviews)
- `GET /public/hospitals?q=` — hospital directory (departments, phone, community recommendations)
- `GET /public/ambulances?q=` — free now first, then the lower starting fare (call only)

- `GET /public/orders/{id}?t=` — tracking link (no login): only with the order's secret `track` code (else 404, nothing leaked); steps with times from `orders.log`, shop + phone, lines, total, area only (never the full address or the Rx)

Pages using them: `/join` (areas), `/medicines`, `/m/:id`, `/pharmacies`, `/p/:id`, `/lab-tests`, `/lab/:id`, `/hospitals`, `/o/:id` (`src/landing/`).
Note: the patient app's `LAB_TESTS` (mock/slices/patient.js) is the same list in short form — in the real build both read the `lab_tests` table.
