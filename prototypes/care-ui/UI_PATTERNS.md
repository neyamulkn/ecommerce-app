# UI_PATTERNS — which overlay to use (whole NKPharmix site)

One rule set for every portal, so users learn it once. Components live in `src/ui/overlays/` (exported from `src/ui/kit.jsx` too).

> First decide WHAT stays on the page (daily / decision info only) and what moves behind a tap — rule + "more here" cues + checklist: [docs/cross/progressive-detail.md](docs/cross/progressive-detail.md). This file then says which overlay the moved part opens in.

## Decide with 3 questions
1. How much content? 1–3 fields → Popover. A list / detail / short form → Drawer. Many steps / many fields → its own Page.
2. Must the user still see what's behind? Yes → Popover or Drawer (not Modal).
3. Is it a big / irreversible decision, or must it be finished before anything else? → Modal (or ConfirmDialog for yes/no).

## The types
| Type | Use when | Mobile (<640px) | Examples |
|---|---|---|---|
| Inline | one value, saves instantly | same | qty −/+, unit chips, toggles, quick cash notes |
| Menu (`<Menu>`) | pick one from a short list / actions | small bottom sheet | ⋯ menu, outlet switch, sort, held bills, receipt options |
| Popover (`<Popover>`) | 1–3 fields, small edit, context must stay visible | small bottom sheet (≤ 50vh) | line/bill discount, price override, batch change, date pick, filters, report reason |
| AnchoredPanel (`<AnchoredPanel anchor>`) | short form (≤ ~6 fields) opened FROM a card / row / button — the user should see what they tapped | bottom sheet (≤ 85vh) | POS "চাওয়া রাখুন" (out of stock). Popover beside the tapped element (flips by free space); no anchor / anchor gone / `big` → Drawer. Pass the element with `anchorOf(e)`; put the save button in `footer` so it never scrolls away |
| Drawer (`<Drawer side="right">`) | larger detail/list/short form, page stays usable beside it | full-height sheet with "← ফিরুন" | customer ledger, nearby shops + map, order/Rx/PO detail, notifications, help, patient history beside Rx writer |
| Modal (`<Modal>`) | big decision, multi-part review, must finish first | full-screen sheet | AI Rx/invoice scan review, manager PIN, day close confirm, return, easy-mode add dialog, new community post, payment (mobile = sheet) |
| ConfirmDialog (`confirmAsk()`) | delete / cancel / irreversible yes-no | same (centered) | void sale, delete customer, ban member, remove staff |
| Page | many steps/fields, revisited | same | new purchase, add medicine, setup wizard, reports |
| Toast (`notify`) | tell it's done; optional "ফিরিয়ে নিন" | same | sale done, saved, removed (with undo) |

## Behaviour rules (all overlays)
- Never stack overlays (no modal on modal). Use steps inside the same overlay.
- Esc closes Popover / Menu / Drawer / Modal. Outside click closes Popover, Menu, Drawer — NOT Modal (avoid losing work).
- Unsaved form text → closing asks "বাদ দেবেন?".
- Focus: first field on open; on close return focus to the trigger (POS: back to search box).
- Popover/Menu auto-place (flip/shift) and stay inside the viewport; small arrow points at the trigger.
- Mobile: Popover/Menu → small sheet; Drawer → full sheet; phone back button / swipe-down closes.
- Prefer Undo over "Are you sure?" for cheap actions (remove cart line → 5s "ফিরিয়ে নিন"). Use ConfirmDialog for money/stock/irreversible actions. Never use `window.confirm` / `alert`.
- Sizes: Popover max 320px wide; Drawer 420px (wide 560px); Modal 560px (wide 820px).
- Accessible: role=dialog / aria-modal for Modal & Drawer, aria-expanded on triggers, labelled titles, 44px targets.
- Dark mode: normal Tailwind classes only (theme.js re-maps them).

## Implementation
- Positioning: `@floating-ui/react` (flip, shift, offset, arrow, autoUpdate) for Popover & Menu.
- `Sheet` (old) stays as a thin compatibility alias of `Modal` until every call site is migrated.
