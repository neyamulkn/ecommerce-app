# তালিকা, ফিল্টার আর পাতা — এক নিয়ম সব পাতায় (Tables · Filters · Pagination)

**Decided 2026-11-23 (owner):** পুরো সাইটে একটাই ফিল্টার, একটাই টেবিল, একটাই পেজিং — core-এর
`resources/js/backend/components/table/DataTable.jsx`, `DataTableFilters.jsx`, `DataTablePagination.jsx`।
দেখতে: ওপরে ছোট লেবেল, নিচে ড্রপডাউন — এক সারিতে (owner-এর রেফারেন্স: "LEAD CREATED DATE / SOURCE / STATUS …")।

## 1. কীভাবে লিখবেন (every list page)
```jsx
import DataTable, { DataTableCell, DataTableRow } from '@backend/components/table/DataTable';
import DataTableFilters from '@backend/components/table/DataTableFilters';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable'; // prototype only — the real page calls the API instead

const [filters, setFilters] = useState(EMPTY);
const rows = useMemo(() => all.filter(/* by filters */), [all, filters]);
const tbl = useLocalTable(rows, { perPage: 25, resetOn: [filters] });

<DataTableFilters manual={false} filters={filters} setFilters={setFilters} onReset={() => setFilters(EMPTY)}
    fields={[{ name: 'search', type: 'search', label: 'খুঁজুন' }, { name: 'status', type: 'select', label: 'অবস্থা', placeholder: 'সব', options }]} />
<DataTable columns={[{ label: 'বিল', width: '200px' }, …]} data={tbl.data} renderRow={(x) => <DataTableRow>…</DataTableRow>}
    mobileCard={(x) => <Card>…</Card>}
    footer={<DataTablePagination type={tbl.type} meta={tbl.meta} page={tbl.page} setPage={tbl.setPage}
        perPage={tbl.perPage} onPerPageChange={tbl.setPerPage} perPageOptions={[25, 50, 100]} loadMore={tbl.loadMore} />} />
```
- Import lines are **the same as core** (`@backend/…` alias → `src/core/backend`). The Laravel build deletes the three stand-in files; pages stay.
- `useLocalTable` returns Laravel paginate `meta` (current_page, last_page, per_page, total, from, to). Real build: swap it for the API call.
- Date filter: a `select` (আজ / গত ৭ দিন / … / তারিখ বাছুন) + a `date-range` field shown only when "তারিখ বাছুন" is picked (core field types, no new type).

## 2. দেখতে কেমন
| | চওড়া স্ক্রিন | ফোন (<640 / <768px) |
|---|---|---|
| Filters | labelled dropdown row + "সব বাদ" when something is set | search box + **ফিল্টার (N)** → bottom sheet (same fields) + "দেখান" / "সব বাদ" |
| Table | core table; only the table scrolls sideways, the paging row stays | `mobileCard` cards (no sideways scroll) |
| Paging | `paginate`: "১–২৫ · মোট ৩৬", প্রতি পাতায় ২৫/৫০/১০০, page numbers | `loadMoreButton`: "২৫ / ৩৬ দেখাচ্ছে" + "আরও দেখুন (বাকি ১১)" |
"প্রতি পাতায়" shows only when there are more rows than the smallest page size.

**Bulk (একসাথে) — owner 2026-11-25:** no "বাছাই" toggle button. Pass `selection` (+ `anySelected`) to `DataTable`
whenever the person has at least one bulk action (`can(key)`).
- **PC:** a checkbox column (brand colour), header box = this page.
- **Phone (WhatsApp-style, no checkbox column — "phone a valo lagse na"):** tap the round picture → it turns into ✓,
  or press and hold a card. While anything is ticked, a tap on a card ticks / unticks instead of opening it; nothing
  ticked → a tap opens as always. `mobileCard(item, i, sel)` gets `sel`; wrap the avatar / medicine picture in
  `<SelectAvatar sel={sel}>` (exported from DataTable). A ticked card gets the brand ring.
- **Bar:** `ui/BulkBar.jsx` floats at the BOTTOM once something is ticked (sticky, centred, above the phone menu):
  ✕ · "N জন" / "সব N জন" · actions. At most 2 buttons (the red danger one always); the rest, or `more: true`, go under
  "আরও ▾" (phone: ⋯). On phones the non-red buttons show only their icon. Esc and a new filter clear the ticks.
- Props = core `BulkActions` (`actions[{key,label,icon,variant,permission,more,handler}]`, `selectedIds`, `onClear`,
  `entityName`); a handler confirms itself (says what is skipped and why) and returns true to clear. Core puts its bar on
  top of the toolbar — we chose bottom: on a long list the top scrolls away, and on phones the thumb is at the bottom.
- **Card lists (not a table):** wrap each tickable card in `<SelectableCard selected selecting onToggle>` (exported from
  DataTable) — hold on a phone, a round tick left of the card on PC (`box`), same ring. Cards that can't be ticked stay plain.
- **Only where the job really comes in batches** (owner 2026-11-25): Done — কাস্টমার (ডিলিট), ওষুধের লিস্ট (লেবেল,
  ডিলিট, আরও: তাক / অর্ডার লেভেল / ধরন), রিফিল আসছে (জানান — app free, rest SMS; the button says how many SMS),
  শর্ট লিস্ট (অর্ডারের লিস্টে তুলুন), মাসিক প্যাকেট (SMS দিন / রেডি), মেয়াদের ফেরত (one challan per supplier, never
  mixed), supplier অর্ডার (একসাথে পাঠান / মনে করান; area chips kept), supplier যোগ দেওয়ার অনুরোধ (রাজি on usual terms).
  NOT on bills / void / returns, Rx / patients / queue, supplier / staff lists, reports / logs. Delete everywhere =
  "ডিলিট" (it archives; history stays).

**List with its table (owner 2026-11-23, same as core /admin/crm/leads):** `variant="dropdown"` + `title="…"` — the filter
bar is the TOP of the table's card: title left · search, the one everyday filter (`showInToolbar: true` on that field) and
**ফিল্টার ▾** (panel with the rest + "সব বাদ / ঠিক আছে") right · the table attached right under it (no gap, one card).
Put `<DataTableFilters>` directly before `<DataTable>` (or before one plain `<div>` that holds it) — nothing in between.
Phones: search + ফিল্টার (N) only; the everyday filter moves into the sheet. Used on: বিক্রির খাতা, কেনার খাতা, ওষুধ,
কাস্টমার, স্টক, স্টকের ইতিহাস, স্টক ঠিক করার খাতা, সাপ্লায়ারকে ফেরতের খাতা, ফেরতের খাতা.

**Full width + paging:** a list is the page's full width (no `max-w-*` around it; a form that fills the list goes in a
FormDrawer / popup, not a side column) and always pages through `useLocalTable` + `DataTablePagination` (২৫/৫০/১০০).

**Row actions (`ui/RowActions.jsx`, like core):** last column "কাজ": **দেখুন** button, then the rest — 2+ actions under
**⋮**, a single one as its own small button. Leave out what the user may not do (pass `false`). Phone cards have none
(tap = open). On: বিক্রির খাতা (প্রিন্ট · ফেরত · বাকি আদায় · বাতিল), কেনার খাতা (ফেরত · আবার অর্ডার · টাকা দিন ·
বাতিল / ঠিক করে আবার তুলুন), ওষুধ (লেবেল · ইউনিট ও প্যাকেট · স্টক ঠিক করুন · তালিকা থেকে সরান), কাস্টমার (বাকি
আদায় · কল · WhatsApp). Not on purpose: স্টক (its one action "কেনার তালিকায় তুলুন" is already on the row), history-only
tables (স্টকের ইতিহাস, ফেরতের খাতা).

**Stay cards on purpose (work queues, an action button on every item):** চাওয়া ওষুধ, অর্ডার ও মাল বুঝে নেওয়া,
প্রেসক্রিপশন, অনলাইন অর্ডার, কেয়ার ডেস্ক, স্টাফ, হাজিরা, সাপ্লায়ার.

**Also converted (2026-11-23):** হোল্ড (row: "আবার খুলুন" in the view slot + মুছুন), কোটেশন (status tabs stay; row:
"বিক্রিতে নিন" + ⋮ SMS / বদলান / বন্ধ করুন · expired "আবার তৈরি"), ট্রান্সফার (row "দেখুন" → the full card with its step
buttons in a drawer; phone = the card), মেয়াদ ক্লেইমের চালান (row: "ফলাফল লিখুন" popover button + "প্রিন্ট"; old
one-batch claims stay cards), DGDA রেজিস্টার × 3 (filters + CSV / প্রিন্ট in the bar via `toolbarActions`; the print
sheets keep their own paper tables). `RowActions` takes `viewLabel` + `viewIcon` when the main row job is not "দেখুন".
A popover action (needs its own anchor) sits as a small button beside `RowActions`, never inside ⋮.

**Doctor portal (2026-11-23):** রোগী (আমার / সব tabs stay; search + রোগ filter; columns রোগী · রোগ / অ্যালার্জি · শেষ দেখা
· প্রেসক্রিপশন; ⋮ প্রেসক্রিপশন লিখুন / কল), প্রেসক্রিপশন (issued / draft tabs stay; search + সময় + ফার্মেসি; drafts =
"খুলে লিখুন" + মুছে ফেলুন; issued ⋮ এই রোগীর নতুন প্রেসক্রিপশন / রোগীর পাতা), রোগী দেখা → আগের (চলছে stays a live
list), আয় (rural provider: every fee instead of the last 15; full doctor: the per-call list — "→ next step" in the main
slot, the old ActionMenu jobs under ⋮ with the same confirmations). Stay cards: সিরিয়াল, ফলো-আপ, চলমান চিকিৎসা,
স্পেশালিস্ট, ওষুধ ও ফার্মেসি (a lookup), forms / settings pages.

**Admin / Supplier / Partner (`portals/admin/common.jsx` `DataTable`):** the shared wrapper now takes the same list-page
props — `title`, `search` (`'placeholder'` or `{ placeholder, text(row) }`), `filters` (`[{ name, label, options, toolbar,
test(row, v) }]`), `toolbarActions`, `actions(row)` → `{ onView, viewLabel, viewIcon, items }` for RowActions. Without
them a page looks exactly as before. Supplier portal on it: হিসাব (ইনভয়েস · টাকা আদায় · ফার্মেসির বাকি · খাতা — "টাকা
নিন" is the row's main button, ⋮ স্টেটমেন্ট / মনে করিয়ে দিন / WhatsApp). Own tables (core DataTable + filters):
গুদামের স্টক (row → batches with ঠিক করুন / রিকল in a drawer), আমার ফার্মেসি (row → the full shop card in a drawer; ⋮
কল / বাকির সীমা / হিসাব), ক্যাটালগ (দর বদলান popover + পাওয়া যায় switch on the row). Stay cards on purpose: অর্ডার
(dispatch queue with bulk pick by area), চাহিদা, রিস্টক, দরদাম, ভিজিট, রুট, অফার / ডিল, টিম, ফার্মেসি খুঁজুন,
কোম্পানির হিসাব (2–5 company account cards, an overview, not a list).

## 3. Stand-ins (prototype)
`src/core/backend/components/table/DataTable.jsx · DataTableFilters.jsx · DataTablePagination.jsx` — same props as core.
Core files are **not** copied as-is: DataTableFilters needs `AsyncSearchableSelect` (calls the Laravel API via axios),
`DateRangeInput` → `FreeDropDown`, framer-motion; table/paging need clsx, tailwind-merge, @radix-ui/react-checkbox,
class-variance-authority and core colour classes (`cPrimary600`, `rounded-br8` …); core text is hard-coded English.
Proposed core changes (need owner OK): `mobileCard` on DataTable; phone filter sheet in DataTableFilters; all text via `t()`;
per-page picker hidden on short lists. Once core text goes through `t()`, copying core files unchanged becomes worth it.

## 4. Exceptions
Owner's daily analysis pages keep one-tap chips: বিক্রির হিসাব, লাভ-লোকসান. Page-level view tabs (e.g. Stock: সব / কম / শেষ / মেয়াদ…) are
views, not filters — they stay as ChipTabs; the filter bar is inside the list view.

## 5. Done (2026-11-23)
**Table + filter bar + pagination (full move):** বিক্রির ইতিহাস (`Sales.jsx`), কেনার ইতিহাস (`PurchaseHistory.jsx`), স্টক → সব / কম / শেষ (`Stock.jsx`),
স্টকের হিসাব (`Movements.jsx`), কাস্টমার তালিকা (`Customers.jsx`), ওষুধের তালিকা (`Medicines.jsx` — "একসাথে বদলান" = core `selection`).
**Admin / Supplier / Partner:** the shared `DataTable` in `portals/admin/common.jsx` is now a thin adapter over core DataTable +
DataTablePagination (same props for its 33 call sites in 9 pages — no page edits).
**Paging only (card lists / work screens keep their own filters):** Verification, supplier Pharmacies, FindPharmacies, TakeOrder drawer, BuyList,
RestockRules, WarehousePlan, MoneyBook (খাতা + খরচ), বিক্রির হিসাব list.
**Removed:** `usePaged` / `ShowMore` from `ui/kit.jsx` — nothing uses them; new pages can't.

## 6. Not moved, on purpose
- Work screens and analysis pages with one-tap chips: বিক্রির হিসাব, লাভ-লোকসান (PeriodBar), রিপোর্ট period (ChoiceMenu), কেনার তালিকা /
  অর্ডার নেওয়া filters (ChoiceMenu company / view), MrDay.
- Consumer / marketplace search: patient ডাক্তার খুঁজুন and supplier ফার্মেসি খুঁজুন keep FilterPopover (search-first pages, not back-office lists).
- Report and detail tables (inside drawers, P&L, F_Reports, batch stock) — small fixed tables, not lists.
If one of these grows into a real list, move it to the core three.
