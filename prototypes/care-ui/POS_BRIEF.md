# POS v2 brief — fastest daily sale screen (decisions from chats 01–16 + owner's requests)

Goal: walk-in cash sale of 2 items = scan, scan, Pay (3 actions). Non-tech cashier friendly. Mobile must feel like a native app.

## Locked decisions from the chats (must keep)
- One POS screen: search, barcode, Rx scan (AI), Rx code/QR all feed the SAME cart. Cashier picks medicine → unit → qty; system does conversion, stock, FEFO batch, expiry, price, discount, cost/profit.
- Sale must finish instantly; receipt PDF/SMS/WhatsApp, loyalty, analytics happen after (queued).
- Cashier login lands on POS. Register must be open to sell. Permissions by role (existing `can()`): price override, over-limit discount, below-cost sale, void, return, batch change, credit beyond limit, view cost/profit.
- Shortcuts (chat 01 set — use these): F2 search · F4 customer · F6 discount · F8 hold · F9 payment · F10 pay & print · Esc close. Enter adds top result; `Napa → Enter → 20 → Enter` flow; Alt+1/2/3 = Box/Strip/Tablet; +/- qty; arrows in results.
- Barcode: scan adds straight to cart; pack barcodes pick that unit (Box barcode → Box); medicine-only barcode → preferred unit; repeat scan = +1. Unknown barcode → "নতুন বারকোড লিংক করুন". Camera scan on phones.
- Units: per-medicine pack chain, stock in base unit; qty is a number with −/+ (not a dropdown); unit chips [BOX][STRIP][TAB]; changing unit resets qty to 1; show available in chosen unit; tablets not fractional. Preferred POS unit per medicine (set by pharmacy, e.g. Napa → Strip).
- FEFO auto batch (may split across batches); expired/quarantined never sellable; batch change only with permission; near-expiry "আগে বিক্রি করুন" hint.
- Discounts: per item, whole bill (% / ৳ / final payable), customer default (e.g. 8%); quick 5/10/15/Custom; caps come from Staff permission + minimum-margin rule — over cap needs manager override (audit). MRP is default price.
- AI Rx scan (paid add-on `ai_scan`; hide/lock if off): photo → Review screen (each line: what AI read, matched medicine, confidence colour ≥95 green / 75–94 amber with alternatives / <75 red manual, stock, price, rack) → "উপলব্ধগুলো কার্টে দিন". AI never sells, never invents a medicine, never states stock/price (DB does). Handwriting: cropped snippet + ranked candidates (Sergel 82% / Seclo 13%) + [ঠিক আছে] [নিজে খুঁজুন] [পড়া যাচ্ছে না]. Quantity from dose (1×3×5 = 15 tab → 1 Strip + 5 Tab). Rx-only/controlled lines need pharmacist confirm.
- Rx Code / QR (doctor's digital Rx): pull by QR scan, Rx code, or phone+OTP → shows only unfilled items → add to cart. Keep prescribed vs sold separate.
- Substitution: show same generic+strength in stock with price difference; pharmacist confirms; never silent.
- Rx-only line needs a prescription reference (linked Rx or paper Rx: prescriber + reg no.); controlled items also pharmacist confirm + qty limit + register row.
- Held bills with token (#104) → resume. Several held at once.
- Customer: walk-in default; find by phone/name shows past purchases, default discount, due, credit limit; quick add by phone. Credit over limit blocked without permission.
- Payment one screen: Cash (with change), bKash/Nagad, Card, Due, Split; part-paid → due.
- Returns from original invoice (keep unit/batch); damaged → quarantine; exchange separate. (Link to existing Returns page.)
- After sale: offer SMS receipt and "রিফিল রিমাইন্ডার চালু করবেন?"; print thermal.
- Out of stock: one-tap request; need type (কাস্টমার অপেক্ষায় / আজই লাগবে / সাধারণ); "কাস্টমার অপেক্ষায়" shows nearby pharmacies (existing OutOfStock.jsx with list/map + আনিয়ে নিন / কাস্টমারকে পাঠান / কল) — make it reachable in ONE tap when stock is 0 (no extra add-to-cart sheet step).
- ~~Offline selling: "শীঘ্রই" (show connection status only).~~ **বদলেছে → এখন:** অফলাইন বিক্রি বানানো হয়েছে (নেট না থাকলেও বিল হয়, নেট এলে মেলে; চেনা কাস্টমারের বাকি ৳৫০০ পর্যন্ত)। দেখুন `docs/cross/offline-pos.md`।
- AI Care (separate add-on) result → "Approve & Add to POS" — keep the existing entry.
- Quotations / draft orders (WhatsApp etc.) → open in POS cart (keep existing).

## New (owner + Claude) — speed & automation
- Search box always focused (desktop); after sale the cart clears and focus returns.
- "বেশি বিক্রি হয়" grid = this shop's top ~20 by recent sales (computed), brand-colour tiles with initials (no product photos); tap = add in preferred unit; tile shows "২ ✓" badge when in cart.
- `3*napa` + Enter adds 3.
- Default payment Cash → Pay is one press; quick cash buttons: ঠিক টাকা / ৳১০০ / ৳৫০০ / ৳১০০০; change shown big.
- "আগের মতো দিন": enter a regular customer's phone → last purchase lines in one tap (chronic patients).
- Warnings only when relevant (near expiry, low stock, Rx needed, controlled).
- Scan feedback: short beep + vibrate (navigator.vibrate) — toggle in POS settings.
- Rack location shown for the selected/last-added item (e.g. "Rack D-01") — helps new staff (reference image idea).
- Top strip: register status, cash in drawer, today's total, held count (compact).

## Layout
- Desktop (≥1024): left = search + Rx buttons + fast-movers + results; right = cart (compact rows: name+generic, unit chips, qty −/+, line total; discount/batch in a row expander), totals, payment chips, big Pay (F9). Bottom shortcut bar.
- Tablet 768: same two panes, narrower.
- Mobile 375: top = search + camera-scan + Rx scan; fast-mover chips; results list; sticky bottom bar "৫টা · ৳৬৩.১০ — Pay" → tap opens cart bottom sheet (big −/+, swipe left to delete, unit chips), pay sheet with quick cash. No tiny tables.
