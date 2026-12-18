# Gap list v2 — discussion decisions + real-life features (worldwide research)

Sources: audit of all 15 chats' locked decisions vs prototype; research of PioneerRx, PrimeRx, Liberty, BestRx, Marg ERP/eRetail/eOrder,
GoFrugal, Medeil, HisabPlus/MediPOS (BD), Retailio, Pharmarack, Mokam, 1mg, PharmEasy, Arogga, MedEasy, Amazon Pharmacy/PillPack,
Practo Ray, DocTime, Sasthya Seba, Halodoc, Infermedica, UK Pharmacy First tools. Read `AGENT_BRIEF.md` first.

## Foundation already done (do not redo)
- Weighted Average Cost: `med.cost` is now the running average, updated on every stock-in (`src/lib/stock.js` `applyWac`, used by
  `savePurchase` and `receivePO`). Use `med.cost` for profit everywhere; batch.cost is only for traceability. If you add stock-in
  paths (opening stock, P2P receive, returns to sellable), call `applyWac(s.medicines, s.batches, [{medicineId, qty, cost}])`.
- New demo medicines: id 15 **Zimax 500** (Azithromycin — substitute for Azithrocin id 8, which is out of stock), id 16 **Rivotril 0.5**
  (Clonazepam, `controlled: true`, `rx: true`, rack 'X-01 (Locked)'). Near-expiry batches for 30/31–60 buckets added.
- `barcodes` export in `src/mock/data.js`: `[{ code, medicineId, unit }]` (pack-level EAN + pharmacy label codes).
- Session slice `src/mock/slices/session.js` (**বদলেছে:** এখন ১২টা ভূমিকা — GAPS_v3.md §S ও `docs/cross/roles-permissions.md` দেখুন): `session = { loggedIn, phone, userName, role: owner|manager|pharmacist|cashier|store,
  outletId, plan: starter|pro|enterprise, addons: string[], setupDone }`, actions `sessionLogin(user)`, `sessionLogout()`,
  `sessionSet(patch)`, exports `ROLE_LABEL`, `DEMO_USERS`.
- New routes + stub pages: `/pharmacy/quotations` (Quotations.jsx), `/pharmacy/catalog` (CatalogLists.jsx),
  `/pharmacy/purchase-history` (PurchaseHistory.jsx), `/pharmacy/registers` (Registers.jsx), `/login` (src/Login.jsx),
  `/onboarding` (src/Onboarding.jsx). Menu items for them already added.

## Shared contracts between parts
- **Dispensing register** (written by P1 at sale time, read by P2 Registers/Reports): state key `reg_dispensing` in
  `pharmacySales` slice: `{ id, at, invoiceId, medicineId, qty, unit, patientName, patientPhone, prescriber, prescriberReg, rxRef,
  rxId, controlled, pharmacist }` — one row per Rx-only/controlled line sold. Seed ~6 realistic rows (incl. 1 Rivotril).
- **Due SMS log** (P1): `sales_smsLog: [{ id, at, to, phone, kind: 'due'|'refill'|'receipt'|'owner_summary', text }]`.
- **Permissions**: role = `session.role`. Discount caps and sensitive-action permissions must come from the Staff/Settings data in
  `src/mock/slices/pharmacyStock.js` (`stk_perms`, `stk_settings`, exported `PERMS`, `ROLES`). Read them; do not duplicate.
- **Quarantine**: existing `sales_quarantine` (pharmacySales). Others may push rows into it with their own slice action.
- Wrap new user-facing labels in `L('বাংলা', 'English')`.

## Assignments

### P1 — Counter & sales (Pos.jsx, Sales.jsx, DayClose.jsx, Customers.jsx, Returns.jsx, HeldSales.jsx, Quotations.jsx, slices/pharmacySales.js)
1. Add customer by phone at the counter (POS customer picker: search by phone → not found → quick add name/phone/credit limit/
   default discount %), also on Customers page. Credit sale blocked above credit limit unless permission.
2. Customer default discount auto-applies; quick discount chips 5/7/10/15%; per-line discount and price override (permission +
   audit); caps from Staff/Settings by `session.role` (not hardcoded); POS header shows logged-in user/role (no role dropdown,
   or a demo-only switch clearly labelled).
3. Register must be open to sell (else prompt to open with opening cash); Void invoice (reason, permission, stock back via batch
   + movement 'Void', audit); Due Sales filter in Sales.
4. Settings integration: negative stock off, payment methods (Cash, bKash, Nagad, Rocket, Card, Due, Split), rounding,
   default customer. Payment-wise day closing (Cash/bKash/Nagad/Card totals vs counted).
5. Keyboard: F2 search, F4 pay, F8 hold, Esc close; show shortcut hints.
6. POS Rx: "Rx Code / QR" button (enter code → `rxToPos` if access, else link to Rx Inbox) and "Scan Rx" (→ /pharmacy/rx-scan).
7. Rx-only and controlled medicines: adding needs prescription reference (linked Rx or paper Rx: prescriber name + reg no + patient
   name/phone); controlled also needs pharmacist confirmation and qty limit; write `reg_dispensing` rows on completeSale.
8. Substitute suggestion: when a medicine is short/out, show same generic + strength in stock (e.g. Azithrocin → Zimax 500) with
   price diff; for Rx items note "ডাক্তারের/ফার্মাসিস্টের অনুমতি সাপেক্ষে".
9. Camera barcode scan demo: scan sheet with a fake camera + list of sample codes from `barcodes` → adds that unit to cart;
   unknown code → "নতুন বারকোড লিংক করুন" to a medicine.
10. After sale: "রিফিল রিমাইন্ডার চালু করবেন?" (days supply → reminder date; push into the refill/reminder data used by Customers
    `pc_reminders` in pharmacyCare.js — inspect its shape) and SMS receipt option; log to `sales_smsLog`.
11. Due reminder SMS really recorded (Customers) with template preview; bulk "সব বাকিদারকে SMS".
12. Offline mode demo: header toggle "অফলাইন"; while offline sales still complete, are tagged `pendingSync`, counter badge; going
    online → "Sync" → clears flags with a toast.
13. Quotations / Draft Orders page: create from phone/WhatsApp (customer, lines, valid till) → send quote SMS → convert to sale
    (sendToPos) or expire.

### P2 — Stock, purchase, suppliers, registers, reports (Purchase.jsx, PurchaseOrders.jsx, PurchaseReturns.jsx, ExpiryClaims.jsx, Stock.jsx, Suppliers.jsx, Reports.jsx, Adjustments.jsx, Movements.jsx, CatalogLists.jsx, PurchaseHistory.jsx, Registers.jsx, slices/pharmacyStock.js)
1. Short-expiry warning at purchase entry and Goods Receive (expiry < 6 months by default — setting): confirm with reason,
   owner alert recorded.
2. Stock: expiry buckets ≤30 / 31–60 / 61–90 / expired; "sell-first" suggestion (discount % within maxDisc, push to POS banner);
   working Quarantine (moves batch qty out of sellable into `sales_quarantine` + movement 'Quarantine').
3. Breakage/expiry **return challan grouped by supplier** with valuation basis (MRP / purchase rate / landing cost), print view,
   → claim → credit note reduces supplier due (extend ExpiryClaims).
4. Dead stock → "Stock Network-এ বিক্রির জন্য দিন" (liquidation listing visible to nearby pharmacies; store in your slice) .
5. Purchase History page (list + detail, filters by supplier/date, reprint, return from it).
6. CatalogLists page with tabs: Generics (brands under each, in-stock count), Companies/Manufacturers, Categories, Dosage forms,
   Racks/Shelves (rack → medicines, move medicine to another rack).
7. Barcode scan demo on Purchase lines (same sample `barcodes`).
8. Suppliers: Find Suppliers on the platform (search by company/area → Connect request), per-distributor view: schemes/hot deals,
   rates, outstanding, credit limit + available credit (BNPL style), "আগের অর্ডার আবার দিন" (order again).
9. Supplier request options: alternative preference (exact brand / same company / equivalent generic), hide pharmacy identity until
   offer accepted, "preferred first, then public after X hours".
10. Registers page (DGDA): Dispensing register (from `reg_dispensing`, filters, export), Controlled-drug register (only controlled:
    opening, received, dispensed, closing balance per day; patient/prescriber), Expiry/Destruction register (from claims/quarantine).
    Reports: use WAC `med.cost` for profit; fix Controlled Drug section to read the register.
11. Unknown medicine requests: Match existing / Create medicine; end statuses Cancelled / Unable to source / Sourced elsewhere.

### X — Shell, login, roles, plans, language, dashboard (src/ui/AppShell.jsx, src/PortalHome.jsx, src/Login.jsx, src/Onboarding.jsx, src/portals/pharmacy/menu.js, src/portals/pharmacy/Dashboard.jsx, slices/session.js)
1. Login: phone + OTP (demo OTP 123456) → pick from `DEMO_USERS` by phone → `sessionLogin`; Cashier lands on `/pharmacy/pos`, others
   on dashboard; logout in profile menu; PortalHome links to login for Pharmacy.
2. First-time setup wizard (Onboarding): pharmacy info + drug licence + location (Division→District→Upazila→Area + map pin) →
   pick medicines from Global Master / Excel → opening stock → add staff → printer/receipt → done (`setupDone`).
3. Menu filtered by role (FINAL §1 role table) and by plan/add-ons (`session.plan`, `session.addons`): items not in plan show a
   locked "Upgrade" state instead of disappearing (tap → plan sheet); same for bottom nav.
4. Topbar: working outlet switcher (outlets from `stk_outlets` in pharmacyStock slice; owner sees "All outlets"), real global
   search (medicines, customers, invoices → navigate), + Purchase button, notification bell sheet built from live data (new online
   orders, Rx access, low stock, expiring, supplier dispatches, follow-ups due), profile menu (role, switch user, logout).
5. Bangla / English: menus, bottom nav, shell, dashboard and portal home fully switch (use `bn` + `label` on menu items).
6. Dashboard: owner "All outlets" comparison when owner; Owner daily summary card (sales, cash by method, due, profit, low stock,
   expiring) with "SMS/WhatsApp-এ পাঠান" preview, scheduled time; role-aware dashboard for cashier/pharmacist.

### O — Other portals (src/portals/doctor/*, patient/*, admin/*, supplier/*, slices/doctor.js, patient.js, business.js)
1. Doctor Rx builder: add sections History of present illness, Past/Drug/Family history, Examination (O/E), Diet advice,
   Referral; Favourites + Recent quick-pick chips for complaints, O/E, advice, tests; show allergy hard-stop.
2. Doctor: follow-up consult fee within free window auto-applied; audio-only fallback option in video workspace.
3. Patient: Skip dose; As-needed (SOS/PRN) medicines; add medicine/reminder manually; order Return; monthly refill subscription
   (auto-reorder chronic Rx every N days from chosen pharmacy, pause/cancel); prescription-photo order (upload → pharmacy builds
   cart → patient confirms); lab test booking with home sample collection (tests list, price, slot, report later in records).
4. Admin: Categories tab in Medicine Master; new Area/Market suggestions queue (approve/merge); triage protocol versions
   Draft → Clinical review → Published; SMS credit & gateway usage per pharmacy.
5. Supplier: Returned tab (purchase returns + expiry claims from pharmacies, accept → credit note); exact-brand vs
   equivalent-generic demand split with metrics; hot deals / scheme push to connected pharmacies; credit limit per pharmacy;
   MRP update feed (publish price change → pharmacies notified).
