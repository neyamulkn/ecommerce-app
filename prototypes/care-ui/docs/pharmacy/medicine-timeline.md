# ওষুধের ইতিহাস / Medicine timeline
**Portal:** Pharmacy · **Where:** ওষুধের তালিকা → একটা ওষুধে চাপুন → ড্রয়ারের ট্যাব **ইতিহাস** (পাশের ট্যাব "তথ্য ও স্টক") ·
**Code:** `src/portals/pharmacy/MedTimeline.jsx` (lazy, own chunk), tabs in `Medicines.jsx` · **Who:** anyone who can open the medicine list · **MVP phase:** 1

Decided 2026-11-23 from the owner's ChatGPT chat "সেল অ্যানালিটিক্স মেনু" (2nd answer, "Medicine Timeline / Medicine 360°"). The rest of that list was
already built or left out on purpose (see [sales-book.md](sales-book.md) §7); this was the one real gap.

## 1. What it answers
"নাপা কবে কার কাছ থেকে এল, কবে কত বিক্রি হলো, কেউ ফেরত দিল কি না, নষ্ট বা মেয়াদ শেষ হলো কি না, দাম কবে বদলাল?" — one medicine, one scroll, no page change.

## 2. Screen (top → bottom)
| Part | What |
|---|---|
| মোট এসেছে / মোট গেছে | sums of + and − rows in the history, in the medicine's own pack (বক্স + স্ট্রিপ) |
| Chips | সব · এসেছে · গেছে · দাম বদল (with counts) |
| Day groups | newest first; each row: green ↙ (in) / red ↗ (out) / violet tag (price), Bangla type (+ reason: নষ্ট / ভাঙা, মেয়াদ শেষ …), time, supplier name for a purchase, batch, ref; sale ref `INV-…` links to বিক্রির ইতিহাস `?q=` |
| Qty | `+২০ বক্স` and the small-unit number under it |
| আরও দেখুন | 20 rows at a time (core DataTablePagination `loadMoreButton`) — the drawer is always narrow, so rows add up on every screen |
| টেবিলে পুরো খাতা দেখুন → | স্টকের হিসাব `?med=` (filters, export) |

"তথ্য ও স্টক" tab → ব্যাচের কার্ডে **ইতিহাস দেখুন** opens this tab (was "খাতা দেখুন" → Movements; one door, the table is linked from inside).
Edit mode hides the tabs.

## 3. Rules
- **No new record.** It reads the same rows as স্টকের হিসাব (`movements` + `stk_movementHistory`) and `sales_priceHistory` changes for this medicine
  (`old !== new`). Pure helper `timelineOf(medId, { movements, history, priceHistory })`.
- Never shows cost / profit (staff can open it). Price rows are MRP changes only.
- Totals are "in this history", not the shelf count — the shelf count stays on "তথ্য ও স্টক".

## 4. Demo (নমুনা, KEY v99)
Napa 500 (id 1) has every kind: কেনা (PUR-1931, Rahman), ট্রান্সফার, ২টা বিক্রি + পুরনো বিক্রি, কাস্টমার ফেরত (RET-7), নষ্ট (ADJ-22, also in `stk_adjustments`),
বিক্রি বন্ধ · মেয়াদ শেষ (QRN-3, batch NP2307), দাম বদল ৳১ → ৳১.২ (PU-12). Seclo 20 has purchase + sale + price change.

## 5. Backend
See [backend/changes-2026-11-23.md](../backend/changes-2026-11-23.md) §9.
