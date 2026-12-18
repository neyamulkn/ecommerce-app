# Overlay kit API (src/ui/overlays, also exported from src/ui/kit.jsx)

Rules: see UI_PATTERNS.md. Never stack overlays; never window.confirm/alert. Esc → top overlay only. Opening a Modal/Drawer closes any Popover/Menu.

Common: `returnFocus` (true | false | ref/el/fn), `initialFocus` (ref | fn).

## Primitives
- `Popover` — `trigger` render-prop `({ref, props, open}) => <button ref={ref} {...props}>…</button>` OR `anchor` ref + controlled `open`/`onOpenChange`; `defaultOpen`, `title`, `children` (node | `({close}) => node`), `footer`, `placement` ('bottom-start'), `width` (≤320), `sheetMaxH` ('50vh'), `mobileSheet`. <640px → small bottom sheet.
- `Menu` — `items: [{key,label,icon,hint,onSelect,danger,disabled,checked,to,kbd,divider}]` + trigger/anchor/open, `title`, `width` (240). Keyboard ↑↓ Home End Enter Esc. Mobile sheet.
- `Drawer` — `open,onClose,title,subtitle,children,footer,wide`(420→560)`,side`('right'|'left')`,dirty,dirtyText,closeOnOutside`(true)`,history`(true)`,headerExtra`. Mobile: full sheet + "← ফিরুন", phone back closes.
- `Modal` — `open,onClose,title,subtitle,children,footer,wide`(560→820)`,dirty,dirtyText,closeOnOutside`(false)`,mobile`('full'|'sheet')`,headerExtra,hideClose`.
- `Sheet` — legacy alias (open,onClose,title,children,footer,wide) = Modal with closeOnOutside + mobile sheet. Migrate away from it.
- `confirmAsk({title, body, confirmText='হ্যাঁ, করুন', cancelText='না', tone:'danger'|'default'}) → Promise<boolean>`; `if (await confirmAsk({ title: 'মুছবেন?', tone: 'danger' })) remove();`
- `notify(msg, tone?, { action: {label,onClick}, duration })` — toast with action (5s).
- `useIsMobile()`, `closeIfClean(dirty, onClose, text)`.

## Helpers (use these first)
- `FormPopover` — Popover props + `onSave(close)` (return false to stay), `saveText, cancelText, saveDisabled, saveTone, footerNote`; Enter saves. For 1–3 field edits.
- `FilterPopover` — `groups:[{key,label,type:'chips'|'radio'|'checks',options:[{value,label,count}]}]`, `value`, `onChange`, `label`; trigger shows active count; সব মুছুন / প্রয়োগ করুন.
- `DatePopover` — `value:{preset,from,to}`, `onChange`, `presets`, `single`; presets আজ/গতকাল/এই সপ্তাহ/এই মাস/কাস্টম; also `dateRangeOf(preset)`, `dateLabel(value)`, `DATE_PRESETS`.
- `DetailDrawer` — Drawer props + `badges:[{tone,label}]`, `hero`, `sections:[{key,title,action,content}]`, `actions:[{label,icon,onClick,variant,danger,confirm}]` (danger → confirmAsk). `ActionRow` standalone.
- `FormDrawer` — `open,onClose,title,onSave`(false = stay)`,saveText,cancelText,dirty,saveDisabled,wide`; sticky বাতিল/সেভ, Enter submits, dirty-check.
- `ActionMenu` — `items` (Menu shape + `confirm:{title,body,confirmText}|false`), `label`, `trigger` (default ⋯). Danger items confirm first.
- `ReviewModal` — Modal + `preview` (left sticky), `previewNote`.
- `PinModal` / `PinForm` — `open,onClose,onApprove(reason,pin),reasons[],title,needReason,quickReasons,verify(pin)`. PinForm = step inside another overlay.
- `useUndoToast()` → `undo(msg, restoreFn, {label:'ফিরিয়ে নিন', duration:5000})`.

## Mapping guide
- Sheet with 1–3 inputs (edit amount, note, reason, quick status) → FormPopover anchored to its button.
- Sheet that only lists choices/actions → Menu / ActionMenu.
- Sheet showing details of a row (customer, order, PO, Rx, staff, claim, ticket, org) → DetailDrawer.
- Sheet with a short create/edit form (4–10 fields) → FormDrawer.
- Big review / multi-part / must-finish → Modal or ReviewModal.
- window.confirm → confirmAsk; cheap removals → useUndoToast.
- List pages with filter chips/date selectors taking lots of space → FilterPopover / DatePopover (only where it clearly helps).

## Page kit (src/ui/kit.jsx + src/lib/format.js)
Shared page pieces — use these instead of hand-rolled markup. Bangla first; English only as a small secondary word.

### PageHeader
`<PageHeader title en subtitle actions primary className>{children}</PageHeader>` — `title` = Bangla, `en` = optional small English word (when lang = en, `en` becomes the title). `actions` = secondary buttons only (outline / ghost / link). `primary` = the ONE primary action: a node or `{ label, icon, onClick | to, disabled }`. Old calls (`title, subtitle, actions`) still work.
```jsx
<PageHeader title="বিক্রির ইতিহাস" en="Sales" subtitle="আজ ১২টি বিল"
    actions={<Button variant="outline">এক্সপোর্ট</Button>}
    primary={{ label: 'নতুন বিক্রি', icon: Plus, to: '/pharmacy/pos' }} />
```

### StatusBadge
`<StatusBadge status label? tone? map? className? />` — looks `status` up in `STATUS_LABELS` (case/space/dash-insensitive: "Paid", "out-for-delivery", "in stock" all work); shows `bn` (or `en` when lang = en) with the mapped tone. Unknown keys show the raw text in slate. `map` adds page-specific keys (`{ hold: { bn: 'হোল্ড', en: 'Held', tone: 'amber' } }`). `statusLabel(status, lang)` returns just the text.
Keys: done, completed, success, active, inactive, trial, paid, partial, unpaid, due, overdue, urgent, pending, waiting, new, scheduled, quote, accepted, preparing, ready, out / out_for_delivery, dispatched, received, delivered, cancelled / canceled, void, draft, submitted, issued, approved, verified, rejected, failed, suspended, blocked, locked, open, closed, resolved, refunded, returned, expired, expiring, low, in_stock, out_of_stock. Tones: green, amber, red, blue, brand, violet, slate (same as `Badge`).
```jsx
<StatusBadge status={order.status} />            // "delivered" → green "পৌঁছেছে"
<StatusBadge status="due" label={`বাকি ${taka(d)}`} />
```

### Formatters (src/lib/format.js) — all follow the app language (Bangla digits when lang = bn)
The store calls `setFormatLang(lang)` every render, so no hook is needed. Every helper also takes a last `opts` arg: a lang string or `{ lang }` to force one language.
- `fmtMoney(n)` → `৳১২,৫০০` / `৳12,500`; negatives `−৳৫০`. `taka(n)` = fmtMoney (old name, now follows lang).
- `fmtNum(n, { decimals = 2 })` → `১২,৫০০.৫`.
- `fmtQty(baseQty, med.pack, { parts = 2 })` → `৪ বক্স + ২ স্ট্রিপ`; `fmtQty(3, 'Strip')` → `৩ স্ট্রিপ`; `fmtQty(5)` → `৫`. Same logic as POS (`humanStock`, `unitName` moved here; `pos/logic.js` re-exports them).
- `fmtTime(isoOrDateOr'HH:mm')` → `সকাল ৯:৩০` / `9:30 AM` (সকাল/দুপুর/বিকাল/সন্ধ্যা/রাত).
- `fmtDate(isoOrDate)` → `১২/১১/২০২৬` (dd/mm/yyyy; `'2026-11-12'` is read as a local date).
- `fmtKm(km)` → `৮০০ মিটার`, `১.২ কিমি` / `800 m`, `1.2 km`.
- `digits(text, lang)` converts digits inside any string; `bnNum(n, lang = 'bn')`, `unitName(unit, lang)`, `humanStock(qty, pack, lang, parts)` unchanged.

### Names & search (src/lib/names.js, src/lib/search.js, src/ui/Names.jsx)
- Medicine: English as on the box is always the main line. Patient / landing / community add Bangla: `<MedName med={m} bn />` (+ `strength`), `<GenericName med={m} bn />`. Staff portals: `<MedName med={m} />` or plain `m.brand`. Text: `medEn(m)`, `medBn(m)`, `genericBn(m)`.
- Places: `<PlaceName place={h} />` (bn → Bangla big + English small; en → reverse), `<AreaName area={rowOrString} />`, text `placeLabel(p, lang)`, `areaText(area, lang)`. Rows use `nameBn` / `nameEn` (old `name` / `en` still work) and `areaBn`.
- Search — never hand-roll `.toLowerCase().includes`: `searchMeds(list, q, { limit })`, `matchMed(m, q)`, `searchPlaces(list, q)`, `searchItems(list, q, fieldsOf)`, `matchText(q, ...texts)`. Matches English, Bangla, generic (both), `aliases`, sound keys (npa → Napa, সেক্লো → Seclo) and small typos; ranked exact > prefix > alias > sound > typo.
- Seed medicines carry `nameBn`, `genericBn`, `aliases`; missing ones fall back to the dictionaries in names.js. `suggestBn(text)` = admin "স্বয়ংক্রিয় প্রস্তাব".

### LinkButton / Button variant="link"
Text-style action with a 44px tap height (`min-h-11`), brand colour, hover tint. Use for "সব দেখুন", "বিস্তারিত", "বদলান".
```jsx
<LinkButton to="/pharmacy/sales" arrow>সব দেখুন</LinkButton>      // Link (also href= for <a>, or onClick= for a button)
<Button variant="link" onClick={edit}>বদলান</Button>
```

### ChipTabs
`<ChipTabs items value onChange max={4} moreLabel wrap bleed aria-label className />` — `items: [{ value, label, count?, icon? }]` (alias `tabs`, same shape as old `Tabs`). One 44px-high row that scrolls sideways with a fade edge when it overflows; items after `max` go into an "আরও +N" Menu (the overflow chip shows the selected label when the active item is inside it). `max={Infinity}` = never collapse, `wrap` = wrap instead of scroll, `bleed={false}` = no edge-to-edge on phones. Selected chip = `bg-ink text-white` (readable in dark mode). Use for filters, date ranges, report pickers, settings sections. Old `Tabs` still works.
```jsx
<ChipTabs value={tab} onChange={setTab} items={[
    { value: 'all', label: 'সব', count: 42 }, { value: 'low', label: 'কম স্টক', count: 5 },
    { value: 'out', label: 'স্টক নেই' }, { value: 'expiring', label: 'মেয়াদ শেষের পথে' }, { value: 'rack', label: 'তাক অনুযায়ী' },
]} />
```

### EmptyState
`<EmptyState icon title text action | actionLabel + onAction | to tone compact className />` — tinted icon (default `Inbox`), one bold line, one short explanation, ONE action. `tone`: brand (default) | amber | slate. `Empty` (old: icon, title, text, action) still works and renders EmptyState (slate tone).
```jsx
<EmptyState icon={Globe} title="এখনো কোনো অনলাইন অর্ডার নেই"
    text="রোগী অ্যাপ থেকে অর্ডার করলে এখানে আসবে, সাথে নোটিফিকেশন পাবেন।"
    actionLabel="দোকানের প্রোফাইল দেখুন" to="/pharmacy/settings" />
```

### CheckRow
`<CheckRow checked onChange={(checked, e) => …} label hint right disabled radio name value className />` — the whole row is the label (≥44px), so tapping the text toggles it. `right` = trailing node (price, badge). `radio` + `name` + `value` for one-of-many.
```jsx
<CheckRow checked={sel.has(id)} onChange={(on) => toggle(id, on)} label="Napa 500" hint="২ স্ট্রিপ" right={<span>{taka(24)}</span>} />
```

### InfoButton
`<InfoButton title label placement width className>{explanation}</InfoButton>` — 44px round "?" button that opens a small Popover (bottom sheet on phones). Inside a text line add `className="-my-2"` so it doesn't push the line height.
```jsx
<span className="inline-flex items-center">গ্রস লাভ <InfoButton title="গ্রস লাভ কী?">বিক্রি − কেনা দাম (WAC)। খরচ বাদ দেওয়া হয়নি।</InfoButton></span>
```

### Sticky bottom bar (and the floating button)
On phones the AppShell bottom nav has a raised centre button (POS / New Rx) and community has a floating "+" — both would cover a page's bottom action bar. A page declares its bar and the shell reacts automatically:
- Preferred: `<StickyBar desktop="static" | "sticky">…buttons…</StickyBar>` — fixed above the bottom nav on phones (adds its own spacer), inline (`static`) or a stuck card (`sticky`) on desktop.
- Existing hand-made bars: add the attribute `data-sticky-bar=""` to the bar element.
While any `[data-sticky-bar]` is on screen (< 1024px), index.css flattens the raised centre nav button (`[data-fab]` → `[data-fab-flat]`), hides other `[data-fab]` floating buttons and lifts toasts (`[data-toast]`) above the bar. Mark any new floating action button with `data-fab`.
```jsx
<StickyBar><Button size="lg" className="flex-1" onClick={save}>সেভ</Button><Button variant="outline" size="lg">বাতিল</Button></StickyBar>
```

### Dark mode rules for portal agents
- Selected chip/tab: `bg-ink text-white ring-ink` (or `ChipTabs`) — theme.js maps it to a strong brand surface with white text in dark.
- Never use arbitrary colours `bg-[#…]` / `text-[#…]` — use tokens (`bg-canvas`, `bg-white`, `bg-slate-50`, `bg-green-50` …) so dark mode can remap them.
- Layout `<h1>`: AppShell pages use `PageHeader` (visible h1). Patient and community layouts render a visually-hidden h1 with the page title; `LandingShell title={[bn, en]}` adds one for public pages without a visible h1.
