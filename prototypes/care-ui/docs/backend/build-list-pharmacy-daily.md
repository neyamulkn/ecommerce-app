# Build list — pharmacy daily work (server)

One ordered list of what the Laravel side must build for a shop's normal day, gathered from the dated notes
([changes-2026-11-24.md](changes-2026-11-24.md) §21–§35 — §24–§35 were written on 2026-11-25 —
and [changes-2026-11-25.md](changes-2026-11-25.md) §1–§3). Where a later section changed an earlier rule, **only the final
rule is written here** (e.g. §23 "SMS the owner after a staff close" is replaced by §35 "notification in the app").
Full table / endpoint catalogues stay in [db-map.md](db-map.md), [api-index.md](api-index.md), [events.md](events.md),
[jobs-scheduler.md](jobs-scheduler.md); this file says **what to build first and which rules must match the prototype**.

Prototype status of everything below: walked by hand on laptop + phone (375 px), numbers cross-checked — see
[../STATUS.md](../STATUS.md) "এক নজরে".

---

## Phase 1 — sell, stock, close the day (a shop can run on this alone)

### 1.1 Register (cash drawer)
- `registers` row per outlet shift: `opened_at, opening_cash, open_note {kept, added, gap}, closed_at, status`.
- **Open** takes ONE number (total in the drawer). Server compares with the last close's `kept`:
  `total − kept > 0` → owner capital-in to cash (not income); `< 0` → store `gap` on the register. No default opening amount.
- Owner-only shop (no staff) with a known last `kept`: first POS use opens the register with `kept` (no prompt).
- Single-shift shops: no handover. `settings.pos.multi_shift` (default false) turns on handover only when the shop has staff.

### 1.2 Expected drawer cash — ONE formula (day close, POS header, purchase "drawer has", receive-goods)
```
expected = opening_cash
         + cash sales in shift            (cash part of split payments; exchange credit / advance used excluded)
         + due collected in cash
         + doctor-desk cash
         + register cash-in − register cash-out (incl. cash refunds)
         − cash expenses in shift
         − cash paid to suppliers / staff in shift      (payments dir=out, party supplier|staff, cash, pocket=false)
         + cash a supplier / shop gave back in shift
         − owner drawings from cash in shift             (except the day-close "rest to owner" written after the close)
```
- Payments the owner made from his own pocket carry `pocket = true` and never touch the drawer (capital-in booked separately).
- Cashier closing: the counted amount is typed **before** the expected amount is shown (blind count).

### 1.3 Day close
- Closing row: `counted, expected, diff, diff_reason, kept, rest, rest_to (owner|bank), invoices, total, returned, profit,
  methods {method: expected/counted/diff}, by_owner, owner_text, closed_by`.
- `rest > 0`: bank → transfer cash→bank; owner → owner drawing from cash (not an expense).
- Sales shown = invoices − returns taken back in the shift; profit = Σ sale profit − Σ returned lines (amount − base_qty × cost).
- **Night summary in the app, SMS only on request.** A staff close (or a day nobody counted, auto-closed) puts a notification in
  the owner's list (permission `pharmacy-reports-view`, kept 20 h): "দিনশেষ — {closed_by} বন্ধ করলেন · বিক্রি ৳… · {n}টা বিল ·
  গরমিল ৳… / ক্যাশ মিলেছে" or "দিনশেষ হয়নি — নিজে থেকে বন্ধ (গোনা হয়নি)". `settings.pos.owner_sms` (default false, shown only
  when the shop has staff) also sends: the staff-close summary, the closing-time summary when nobody closed, and the
  "not counted" alert — one SMS each, to the profile phone.
- Uncounted day: auto-closed at closing time (counted = expected, `uncounted`), countable later.

### 1.4 Counter (POS)
- Price shown and charged = MRP of the batch that goes out next (picked batch, else FEFO-first sellable).
  Search returns `shelf_mrp` next to `mrp`.
- Split payment rows; mobile money `ref` (TrxID / last 4) optional, day close lists the ones without.
- Rx-only lines: code / paper / no-Rx reason (admin pick-list `pos.noRx`); controlled medicines: prescription +
  pharmacist confirm + per-bill cap, always on the dispensing register. Known prescribers = distinct (name, BMDC) from the
  shop's register (last 30).
- Customer create: **name only required**, phone optional (dedupe only on a real phone); see 2.2 for the full customer form.
- New shops: VAT off by default.

### 1.4b Shared counter device
- One phone / tablet at the counter, several staff: name → own 4-digit PIN (= attendance PIN) switches the session; bills, discounts
  and the drawer follow the person. First switch of the day = clock-in (not for the owner). Lockout after 5 wrong PINs.

### 1.5 Stock basics
- **"Never entered"** predicate (one rule everywhere): no batch, no stock movement, no purchase line, no sale line.
  Never-entered = stock UNKNOWN: not "finished", not on the buy-need list (unless a customer asked).
- **Count as you sell** (`soft_start`, default on for new shops): never-entered medicine at the counter → qty + expiry once →
  opening-stock batch `SHELF` (cost = usual cost) → the asked qty to the cart. Same import endpoint (source `shelf`).
- Opening stock by hand: medicine may be a master medicine (shop medicine created with the batch); batch optional (`OPEN-yymm`).
- Stock count: one number per pack level, posted in base units; adjustments `by` = signed-in user; shortage cost = loss.
- Returns: steps in the sold unit; refund rounded to taka; `due_cut` first, rest paid back.

---

## Phase 2 — buying, suppliers, dues

### 2.1 Purchase and receiving
- Purchase memo: supplier quick-add (name required, phone optional); `last_rate` only from real lines, `usual_cost` marked guessed.
- Pay at purchase or at receive (GRN): none / full / part, from an account or `owner_pocket` (capital-in + payment, drawer
  unchanged). Receive + payment in one transaction; amount > 0 and ≤ received value.
- Every supplier payment is ONE `payments` row (dir out, ref = memo / PO) — the drawer formula reads only these rows.
- Invoice scan: a line not in the shop list can pick a master medicine (`POST /pharmacy/medicines/from-master`).
- Company price change: MRP per base unit; old batches keep their printed MRP.

### 2.2 Customers and dues
- Customer form ([changes-2026-11-25.md](changes-2026-11-25.md) §1–§3): opening due, address, photo; edit; archive (never hard
  delete); permission keys `pharmacy-customers-create / -edit / -delete / -credit / -opening-due`.
- Due khata `GET /pharmacy/customers/{id}/due-ledger`: unpaid part of each bill, returns' `due_cut`, collections (voided struck
  through), opening line = due − Σ lines; running balance per line.
- Receipts and reminders: customer on the app → app notification (free); off the app → SMS. Weekly auto reminder as set.

### 2.3 Suppliers
- 30-day summary: first line "previous due" = due − net of the 30-day rows, so lines add up; issued cheques listed
  ("goes to the bank on …", already counted as paid). Cheque bounce needs a confirm; adds the amount back to the due.
- **SR comes today** `GET /pharmacy/sr-today` → `[{supplier_id, mr_name, order_lines, return_lines, due}]`, only when one is > 0.
  Visit day = the supplier's MR route to our area, else learned: weekday with ≥ 2 memos and ≥ ⅓ of that supplier's memos in the
  last 8 weeks. No visit-day setting. Counts use the same rules as the order page (`?sup=`) and the expiry-return page.
- Hot deals in a supplier's drawer filtered by the deal's `supplier_id`.

### 2.4 Expiry returns
- Challan quantity shown in the largest pack dividing the lot; stored in base units. Credit below the claimed value → the
  shortfall is expiry loss (shown before saving). Expiry list rows carry the rack.

---

## Phase 3 — money views and the rest

- Profit & loss accepts `outlet=all`; month-end card and its details use the same scope (one number).
- Month bridge "profit → cash" must balance exactly (prototype `monthReport`).
- Counter "owner took cash" = owner drawing from cash (not an expense).
- Owner paper-scan list searchable by patient name / phone / medicine (shop-owned); app prescriptions stay code / consent only.
- Drug licence: reminder ≤ 60 days before `license_expiry` (≤ 15 days or past: urgent).
- Notifications carry the permission key of the page they open; the bell API filters by the user's keys.
- Staff list search / filters (`?q&outlet&role`) only matter above 6 people.

---

## Open before building
- Talk to 2–3 real shops ([../pharmacy/shop-interview-guide.md](../pharmacy/shop-interview-guide.md)) — the order of Phase 2 / 3
  may change with what they say.
- Decided 2026-11-25: owner SMS is a switch (`settings.pos.owner_sms`, off by default) — see 1.3.
