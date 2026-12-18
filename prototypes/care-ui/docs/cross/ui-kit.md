# UI কিট ও ওভারলে / UI kit, overlays & page kit
**Portal:** all · **Menu:** — · **Routes:** — · **Who:** frontend developers · **Plan/add-on:** — · **MVP phase:** 1

## 1. What it does
Defines the **one set of building blocks** every portal uses so users learn the app once: the shell (sidebar on desktop, bottom nav + "আরও" on phones), the overlay kit (Popover, Menu, Drawer, Modal, ConfirmDialog, Toast and helpers), the page kit (PageHeader, StatusBadge, formatters, ChipTabs, EmptyState, CheckRow, InfoButton, StickyBar, LinkButton), light/dark theme, and the words we show (glossary). In the Laravel build these move to `resources/js/ui/` unchanged; Bangla strings move to `lang/bn` with the same keys.

## 1b. Look & feel ("গ+", ২০২৬-১১-১৪)
সহজে ব্যবহার, আর দেখলেই স্বাস্থ্যের সাইট মনে হয় — এই লক্ষ্যে এক জায়গা থেকে সাজানো (`src/index.css` `@theme`, dark: `src/ui/theme.js`):
- **রঙ:**
  - মূল রঙ "ওষুধ-সবুজ" `brand-700 #0e644f` (৫০–৯০০ ধাপ)।
  - পাতার পটভূমি উষ্ণ কাগজ রঙ `canvas #f7f5f0`।
  - কার্ড সাদা, যেন রিপোর্ট বা প্রেসক্রিপশনের কাগজ।
  - ধূসর রঙ (`slate`/`gray`) বদলে হালকা সবুজাভ sage — নীলচে ঠান্ডা ভাব নেই।
  - Dark mode (মালিকের প্রশ্নের পর বদলানো): বড় অ্যাপগুলোর মতো প্রায় নিরপেক্ষ কাঠকয়লা-ধূসর (`#121413` / কার্ড `#1a1d1c`), খুব হালকা সবুজ আভা। পুরো কালো না, কারণ তাতে চোখে লাগে আর OLED পর্দায় লেখা লেপটে যায়। সবুজ শুধু বোতাম, দাগ আর চিহ্নে।
- **ফন্ট:**
  - **পুরো সাইটে একটাই ফন্ট: Noto Sans Bengali** (৪০০/৫০০/৬০০/৭০০; মালিকের সিদ্ধান্ত, ২০২৬-১১-১৪)।
    - Android ফোনের নিজের বাংলা ফন্ট, তাই সবার চোখে চেনা।
    - ৳ আর ১ পরিষ্কার আলাদা। আগে Hind Siliguri-তে "৳১" পড়লে "১১"-এর মতো লাগত।
    - ইংরেজি আর ওষুধের নাম একই পরিবারের Latin অংশে।
    - শিরোনাম (`h1`, `.font-display`) আলাদা ফন্টে না, bold আর একটু চাপা অক্ষরে।
    - আগের Hind Siliguri, Tiro Bangla আর Figtree বাদ। আসল বিল্ডেও এই একটা ফন্টই, পারলে নিজেদের server থেকে।
    - **মসৃণ, ভারী না:** variable font (`wght@400..700`)।
      - `font-medium` ৫০০, `font-semibold` ৫৬০, `font-bold` ৬৪০ (`@theme`-এ বদলানো), শিরোনাম ৬২০। পুরো ৭০০-তে বাংলা ফোনে ভারী দেখায়।
      - সাথে `optimizeLegibility` আর antialiasing।
    - **পর্দা অনুযায়ী মাপ:** `html { font-size: clamp(16px, 15.1px + 0.2vw, 17.5px) }`।
      - ফোন ১৬px (এর নিচে কখনো না: ৪৪px বোতাম আর বয়স্কদের চোখ), ট্যাবলেট প্রায় ১৬.৬px, বড় desktop ১৭.৫px।
      - সব মাপ rem-এ, তাই ফাঁক আর বোতামও সাথে বদলায়।
      - "বড় লেখা" সেটিং এর ওপর আরও ১২% যোগ করে (`html.big-text`), আগের মতো নির্দিষ্ট ১৮px না।
- **নড়াচড়া (অল্প, কাজের জায়গায়):**
  - `anim-rise`: route বদলালে নতুন পাতা হালকা উঠে আসে (AppShell, রোগীর layout)।
  - `stagger`: কার্ডগুলো একটার পর একটা আসে।
  - `press`: চাপলে বোতাম একটু ডেবে যায় (kit Button-এ আছে)।
  - `lift`: mouse নিলে কার্ড একটু উপরে ওঠে।
  - `pulse-ring`: লাইভ জিনিস, যেমন "এখন বসছেন"।
  - `anim-tick`: সংখ্যা বদলালে নড়ে ওঠে (POS-এর মোট)।
  - `rx-paper`: প্রেসক্রিপশন প্যাডের মতো লাইন টানা হেডার।
  - `prefers-reduced-motion` চালু থাকলে সব নড়াচড়া বন্ধ।
  - **পুরো সাইটের নিয়ম (২০২৬-১১-১৮):** কোন কাজে নড়াচড়া, সময়ের বাজেট, নতুন class, আইকনের তালিকা আর সাহায্যের মই — [motion-and-guidance.md](motion-and-guidance.md)। নতুন পাতার আগে এটা পড়ুন।
- **ছায়া:** `shadow-card` (Card-এ আগে থেকেই আছে), `shadow-lift`। Dark mode-এ ছায়ার বদলে পাতলা দাগ।
- **রোগীর অ্যাপ (২০২৬-১১-১৪):**
  - উপরের বার হালকা কাগজ রঙের (`bg-canvas/90` + blur)। শিরোনাম Tiro, বোতাম গোল সাদা।
  - Home-এর প্রথমেই "আজ" কার্ড (`rx-paper`), পরের ডোজের জন্য:
    - গোল progress `DoseRing`: আজ কতগুলো খেয়েছেন।
    - বড় সময়, আর "আর X মিনিট পর" বা "X মিনিট দেরি" (`dueIn`)।
    - ওষুধের তালিকা আর "খেয়েছি"।
    - দ্রুত কাজের বোতাম এর নিচে।
  - প্রেসক্রিপশন কার্ড স্লিপের মতো: ℞, ডাক্তার, তারিখ, তারপর দোকানে দেখানোর কোড।
  - ডাক্তারের কার্ড: আদ্যক্ষর আর যাচাইয়ের টিক, বিভাগ বাংলায় (`SPECIALTY_FULL`), "এখন অনলাইন"-এ `pulse-ring`। প্রোফাইল drawer-এ "পুরো প্রোফাইল ও শেয়ারের লিংক" (`/d/:id`)।
- **ডাক্তারের পোর্টাল (২০২৬-১১-১৪):**
  - হোমের মাথায় প্রেসক্রিপশন-প্যাড কার্ড: নাম (Tiro), যাচাই, "এখন রোগী দেখছি" সুইচ। সুইচ চালু থাকলে `pulse-ring`; Toggle-এ এখন `role="switch"`।
  - হোমে আজকের দাগ (দেখা শেষ ÷ মোট) আর "আজ X জন · Y দেখা শেষ · Z অপেক্ষায়"।
  - "আজকের কাজ"-এর প্রতিটা চেম্বারে দেখা-শেষের দাগ; "আছেন" হলে ধুকপুক আর হালকা সবুজ।
  - সিরিয়ালের তালিকায় যিনি ভেতরে, তার নম্বর ভরা সবুজ আর সারি হালকা সবুজ। দেখা শেষ হলে নম্বর ফিকে।
  - সিরিয়াল পাতায় "এখন ভেতরে" বড় টোকেন-কার্ড: নম্বর `anim-tick`, আর "রোগী দেখুন"।
  - প্রেসক্রিপশন লেখার রোগী-সারি প্যাডের মাথার মতো (℞ + `rx-paper`)।
  - আয়: প্রতিটা জায়গার মোটের ভাগ দাগে দেখায়।
  - রোগীর কার্ডে `lift`।
- **ফার্মেসি (২০২৬-১১-১৪):**
  - হোমে "আজকের বিক্রি" বড় কার্ড (`SalesHero`, দুই কলাম): বড় অঙ্ক, আর সকাল ৮টা থেকে রাত ১১টা পর্যন্ত ঘণ্টা ধরে বিক্রির দাগ।
    - এখনকার ঘণ্টা গাঢ়, সামনের ঘণ্টা ফাঁকা।
    - পাশে লেখা "বেশি ভিড় …"।
    - হিসাব headline-এর মতোই `pharmacyTotalOf` দিয়ে, তাই ডাক্তারের ফি বাদ।
  - স্টক: প্রতিটা ওষুধের পরিমাণের নিচে `StockGauge`। ভরা মানে অর্ডার-সীমার ৩ গুণ; অর্ডার-সীমায় একটা দাগ; রঙ সবুজ, হলুদ বা লাল। table আর মোবাইল কার্ড দুই জায়গাতেই।
  - কাস্টমার কার্ডে `lift`।
  - দিনশেষ আর কেনা পাতা শুধু নতুন রঙ পেয়েছে, ভেতরের সাজ আগের মতোই।
- **সাপ্লায়ার (২০২৬-১১-১৪):**
  - হোমে `TodayMoney`: আজ বিক্রি আর আজ আদায় পাশাপাশি (`rx-paper`), নিচে "বিক্রির X% আদায়" দাগ।
  - `DueAging`: বাজারে বাকির মোট, আর ঝুঁকি অনুযায়ী রঙের ভাগ।
    - সবুজ = দোকানের নিজের বাকির মেয়াদের মধ্যে (`creditOf().days`, না থাকলে ১৫ দিন)।
    - হলুদ = মেয়াদ পার। লাল = ৩০ দিনের বেশি।
    - হোমের "আজ কোথায় টাকা তুলবেন" আর হিসাব → ফার্মেসির বাকি-র "কতদিন" চিপ একই নিয়ম মানে, তিন জায়গায় একই রঙ।
  - টাকা তোলার সারিতে সীমা পার হলে লাল আর দেরি হলে হলুদ রেখা।
  - আজকের কাজের সারিতে hover।
- **নিয়ম:** sticky কিছু থাকলে বাইরের মোড়কে `overflow-x-hidden` দেবেন না, `overflow-x-clip` দিন (`hidden` sticky ভেঙে দেয়)।

## 2. Screens
| Component | Use when | Mobile (<640px) |
|---|---|---|
| Inline | one value, saves instantly (qty −/+, unit chips, toggles) | same |
| `Menu` | pick one / actions (⋯, outlet switch, held bills) | small bottom sheet |
| `Popover` / `FormPopover` | 1–3 fields, context stays visible (discount, price override, batch change, reason) | sheet ≤ 50vh |
| `Drawer` / `DetailDrawer` / `FormDrawer` | detail of a row, short form 4–10 fields (customer ledger, order/Rx/PO detail, notifications, help) | full sheet + "← ফিরুন" |
| `Modal` / `ReviewModal` | big decision, multi-part review, must finish (AI Rx/invoice scan review, day close, return, payment) | full-screen sheet |
| `confirmAsk()` | delete / cancel / irreversible yes-no (void sale, delete customer, ban member) | centered |
| Page | many steps/fields, revisited (new purchase, add medicine, setup wizard, reports) | same |
| `notify()` toast / `useUndoToast` | done; optional "ফিরিয়ে নিন" 5 s | lifted above sticky bars |
| `PinModal` / `PinForm` | manager approval (reason + PIN) | sheet |
| `FilterPopover`, `DatePopover` | list filters, date presets আজ/গতকাল/এই সপ্তাহ/এই মাস/কাস্টম | sheet |

## 3. User flows
1. Row tap in any list → DetailDrawer with `badges`, `hero`, `sections`, `actions` (danger actions go through confirmAsk).
2. Edit amount → FormPopover anchored to the button; Enter saves; returns focus to the trigger (POS: back to search box).
3. Cheap removal (cart line) → immediate + undo toast instead of "Are you sure?".
4. Closing a dirty form → "বাদ দেবেন?".

## 4. Business rules
- **Medicine pickers are type-to-find, never a dropdown:** use `src/ui/MedPicker.jsx` (searchMeds ranking, ↑/↓ + Enter, shows stock). A catalog has thousands of items; a native <select> is unusable at the counter.
- Never stack overlays; Esc closes the top one; outside click closes Popover/Menu/Drawer but **not** Modal; opening a Modal/Drawer closes Popovers; never `window.confirm/alert`.
- Sizes: Popover ≤ 320 px; Drawer 420 (wide 560); Modal 560 (wide 820).
- 44 px minimum targets; `inputMode="numeric|decimal|tel"` on number fields; forms in sheets on phones; tables become cards below `md`.
- One primary action per page (`PageHeader primary`), others outline/ghost.
- Status words only from `STATUS_LABELS` (StatusBadge) → glossary (e.g. delivered → "পৌঁছেছে", due → "বাকি", paid → "পেইড").
- Numbers/dates only via `fmtMoney`/`taka`, `fmtNum`, `fmtQty` ("৪ বক্স + ২ স্ট্রিপ"), `fmtTime` (সকাল ৯:৩০), `fmtDate` (dd/mm/yyyy), `fmtKm`, `digits` — Bangla digits when lang = bn.
- Glossary (GLOSSARY.md, `src/lib/glossary.js`): স্টক (not মজুদ), স্টক ঠিক করুন (not সমন্বয়), গরমিল, বিক্রি বন্ধ রাখুন / আবার বিক্রি চালু (quarantine), তুলে রাখুন (reserve), মাল বুঝে নিন (receive goods), অর্ডার নিন, মেনে নিন, মেয়াদ শেষ, দাম, সাপ্লায়ার, চালান, কাস্টমার / সাধারণ কাস্টমার, বাকি, টাকা দিন, পেইড, কিছু বাকি, টাকা ফেরত, ফেরত, রেজিস্টার, ডেলিভারি, খুঁজুন, বদলান, বাতিল, হয়নি, শেষ, প্রেসক্রিপশন (Rx), সেটিং, দিনশেষ. Kept: চালান, জন্ম নিবন্ধন, পাওনা (earnings), ধ্বংস (DGDA), মূল্যায়ন (clinical).
- Errors say what happened + what to do now ("নেট নেই — বিক্রি চলছে, নেট এলে মিলবে"); empty states explain the next step with one action.
- Dark mode: only Tailwind tokens (no `bg-[#…]`); selected chip `bg-ink text-white`; theme `light | dark | system` stored per device (`care-ui-theme`), applied before first render.
- Sticky bottom bars (`StickyBar` / `data-sticky-bar`) flatten the shell's raised centre button (`data-fab`) and lift toasts.
- Every layout has a visible or visually-hidden `<h1>`.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `user_preferences` | user_id, lang (bn/en), theme, simple_mode, pos_prefs json (beep, vibrate, images) | per user; device-only prefs stay in localStorage |
| `lang/bn/*.php`, `lang/en/*.php` | glossary keys | generated from `src/lib/glossary.js` |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET/PATCH | `/api/v1/me/preferences` | `{ lang, theme, simple_mode, pos_prefs }` | prefs | auth (`setLang`, `sales_setPosPrefs`) |
| GET | `/api/v1/i18n/{lang}` | — | glossary + STATUS_LABELS | public (cacheable) |

## 7. Backend responsibilities (not visible on screen)
- Serve all user-facing strings in `bn` by default (`Accept-Language` / user pref); API error messages through `lang/bn/errors.php` in the "what happened + what to do" form.
- Format money/dates server-side only for PDFs/SMS/receipts (same Bangla digit rules as `format.js`).
- Glossary check script in CI (scan for "Don't use" words) — port of the Node script described in GLOSSARY.md.

## 8. Integrations with other modules
All screens; receipts/print layouts (thermal 58/80 mm, A4), SMS templates, PDFs (statements, payslips, challans).

## 9. Edge cases
- Very long Bangla names → `min-w-0 truncate` in headers; outlet name truncation.
- Phone back button closes Drawer/Modal (`history` option) instead of leaving the page.
- Reduced motion → no animations (landing `useReducedMotion`).

## 10. Open questions
- Replace theme.js runtime remapping with real design tokens (planned "in the real build").
- `Sheet` legacy alias — finish migrating call sites before porting.

## 11. Prototype reference
`src/ui/overlays/` (`Popover.jsx` Popover/Menu, `Panels.jsx` Modal/Drawer/Sheet/BottomSheet/closeIfClean, `Confirm.jsx` confirmAsk/ConfirmHost, `helpers.jsx` FormPopover/FilterPopover/DatePopover/DetailDrawer/FormDrawer/ActionMenu/ActionRow/ReviewModal/PinModal/PinForm/useUndoToast/DATE_PRESETS/dateRangeOf/dateLabel, `core.js` useIsMobile), `src/ui/kit.jsx` (PageHeader, StatusBadge, STATUS_LABELS, ChipTabs, EmptyState, CheckRow, InfoButton, StickyBar, LinkButton, Button, Card, Badge, Stat, Field, Input, Select, Segmented, QtyStepper), `src/ui/AppShell.jsx`, `src/ui/theme.js`, `src/lib/format.js`, `src/lib/glossary.js`, UI_PATTERNS.md, OVERLAYS_API.md, UI_FIX.md, GLOSSARY.md.

## আপডেট ২০২৬-১১-১৫: অগ্রগতি আর "হয়ে গেছে" মুহূর্ত

| class | কোথায় | কী করে |
|---|---|---|
| `.anim-success` | বিক্রি শেষে রসিদের ওপরে, ফার্মেসির "বুক হয়েছে" | গোল চিহ্ন একটু বড় হয়ে বসে, তারপর টিক চিহ্ন নিজে আঁকা হয় (একবার, ~০.৬ সেকেন্ড) |
| `.progress-fill` | AI চ্যাটে "প্রশ্ন ২ / ৫", মাল কেনায় ব্যাচ-মেয়াদ পূরণ | ধাপ বদলালে বার মসৃণভাবে বাড়ে |
| `.anim-added` | POS-এর কার্টে নতুন লাইন | একবার হালকা সবুজ ঝলক, যাতে বোঝা যায় কী যোগ হলো |

যিনি ফোনে কম নড়াচড়া চান (`prefers-reduced-motion`), তাঁর জন্য সব বন্ধ থাকে।

## Short pages, popup forms, fast load (2026-11-15, owner rule)
- **One kind of list per screen:** split a page into tabs / sub-tabs (ChipTabs with counts), open the one that needs action first; urgent items on top; finished items fold to one line; long secondary lists fold behind "সব দেখুন (N)". Example: Stock → বিক্রির গতি = **আজ করতে হবে · মৌসুম ও উৎসব · সব ওষুধের গতি** (was ~3.5 phone screens, now ~1).
- **Add / edit in a popup form** (FormDrawer — full-screen sheet with back + বাতিল / সেভ on a phone), never inline in the page. Ask "বাদ দেবেন?" only when something was typed. Example: festival add / edit (`FestivalForm`).
- **Fast first load:** every page in a portal `routes.jsx` is `React.lazy` (+ public pages in main.jsx); AppShell wraps `<Outlet/>` in `<Suspense fallback={<PageLoading/>}>` (skeleton). Main bundle 4.5 MB → 2.27 MB (gzip 1.22 MB → 0.65 MB), 137 chunks. Rule: never import a page eagerly from a routes file. Doctor routes still eager (pages used as values there) — split later.
- **Mobile measurements (pharmacy, 375px):** longest pages are lists (stock 3.6 screens, staff 3.3, attendance 2.8 — fine) and mixed pages to split next: Finance overview 3.5, Day close 2.9, P&L 2.7. Real shops will have hundreds of medicines → lists need search + "আরও দেখুন" paging (render 30 at a time).

## One row of buttons — page helpers (2026-11-15, owner rule)
Owner: "3 line button … ui not nice". A screen shows at most **one chip row**. Shared helpers in `src/ui/kit.jsx` (reuse, don't hand-roll rows):

| Need | Helper | Rule |
|---|---|---|
| Page shortcuts (go to adjust, count, transfer…) | `PageActions` | Sit in the `PageHeader` `actions`: one primary button + "কাজ ▾" menu (phone: bottom sheet). `inline={n}` shows n as buttons on wide screens. Never a row of link buttons under the title. |
| Main sections of a page | `ChipTabs` | The only chip row. `max` overflow → "আরও ▾" (shows the active label). |
| Sections inside a tab | `SubTabs` | Underlined text tabs with counts — visibly a lower level, so chips never stack. |
| One-choice filter (period, status, outlet) next to tabs | `ChoiceMenu` | Small "সময়: এই মাস ▾" button; highlights when not the default (first option). |
| Many filters | `FilterPopover` | One "ফিল্টার" button with a count. |
| Long list | `usePaged(rows, 20, [deps])` + `<ShowMore pager/>` | "আরও ২০টা দেখুন (বাকি N)"; resets when search / tab changes. |
| Add / edit | `FormDrawer` | Popup form; full-screen sheet on phone. |
| Details | `DetailDrawer` | Side drawer / sheet. |
| Table | `DataTable` (admin/common), cards on phone | — |

Applied: Stock (header actions; speed sub-sections → SubTabs), Reports (report → SubTabs, period → ChoiceMenu), bad-stock list drawer (3 chip rows → 1 tab row + 2 pickers), Transfers, Purchase orders, Attendance roster, Staff profile period, admin Verification / Moderation / Medicine master.

**Split long pages (2026-11-15):** phone height measured at 375px.
- Finance → অ্যাকাউন্ট tab: sub-tabs **কোথায় কত টাকা · লেনদেন** (tap an account → its transactions); টাকা সরান / মালিক দিলেন / তুললেন moved into the header "কাজ ▾" (was a 3-button grid); period → ChoiceMenu. 3.5 → 1.5 screens (transactions list 2.8 with "আরও দেখুন").
- Day close → **টাকা মেলান · ক্যাশ ঢোকানো ও খরচ · শিফটের সারাংশ · আগের দিন** (opens on counting). 2.9 → 1.0–1.7.
- P&L → sub-tabs **সারাংশ · বিস্তারিত হিসাব · কোথা থেকে লাভ** under the date chips (underline so it doesn't stack with them); "ভাগ: আউটলেট ▾" picker; Excel / PDF in "ডাউনলোড ▾". 2.7 → 1.0–1.8.

**Paging (2026-11-15):** `usePaged` + `ShowMore` on Stock (30), Sales history (30), Stock movements (40), Purchase history (30), Medicines (30), Customers (30). Phone cards and desktop table share one pager; it resets when search / tab / filter changes. Demo data is under 30, so the button shows only with real shop data (tested with a page size of 5).

## Hand cursor and tooltips, whole site (2026-11-15)
- **Cursor:** everything clickable (button, link, role=button/tab/radio/menuitem/option, summary, select, checkbox / radio labels, date / file inputs) shows the hand; disabled shows "not allowed". One rule in `index.css` (@layer base, so a page can override one element with a cursor-* class).
- **Tooltip:** `src/ui/Tips.jsx`, mounted once in main.jsx. Computer: rest the mouse ~½ s. Phone / tablet: press and hold ~½ s — the label shows and that press does NOT run the button (a normal tap still does). Text: `data-tip` → `title` → `aria-label` (only for buttons with no words, e.g. icons). A button that already says it in words gets no tip unless `data-tip` / `title` adds something. The browser's own title tooltip is switched off so there are never two.
- **Rule for new code:** every icon-only button needs `aria-label` (or `title`); add `data-tip` when a worded button needs extra info. Scan (2026-11-15): 692 clickable items on 24 pages — 0 without the hand cursor, 0 icon buttons without a name.

**Sideways rows and the mouse (2026-11-15):** `src/ui/HScroll.jsx` (mounted in main.jsx) — a plain mouse wheel scrolls any row that scrolls sideways but has no up/down room (chips, tabs, categories), site-wide; at the row end the page scrolls as usual. `ScrollRow` (kit) adds ‹ › buttons that show only when there is more on that side — use it for long rows like the POS categories.

**Supplier + admin pass (2026-11-15):** audit at 375px — no stacked chip rows left (earlier kit fixes cover them). Admin `DataTable` (portals/admin/common.jsx) now pages by itself: `pageSize` 12, then "আরও দেখুন" (resets when the rows change; `pageSize={0}` = all) — Medicine master 8 → 4 screens, every admin table benefits. Fees & plans → settings split into sub-tabs (ফি ও প্ল্যানের দাম · ফেরত ও বাতিলের নিয়ম), examples folded on a phone (4.8 → 2.8 screens). "আরও দেখুন" on admin Verification and supplier Pharmacies (10 at a time). Home pages (supplier 3.8, admin 3.6 screens) left as they are — "today's work" is already on top.

**Phone overflow guard (2026-11-15 all-portal check):** `src/index.css` gives every `.grid` one shrinkable column (`minmax(0,1fr)`) in `@layer base` — a `grid sm:grid-cols-2` used to have no column below `sm`, so a long name or a `<select>` with long options made the page scroll sideways (7 pages). Any `grid-cols-*` class still wins. Rule for new code: a `Badge` holds a word or two, never a sentence — sentences go in a small text line that wraps. Sweep result after the fix: 152 pages at 375px, 0 sideways scroll.
