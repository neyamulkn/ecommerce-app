# দাম আপডেট / Price Update
**Portal:** Pharmacy · **Menu:** ওষুধ → দাম আপডেট · **Routes:** `/pharmacy/price-update` · **Who:** MGMT, store, inventory_manager, purchase_manager (`BACK`) · **Plan/add-on:** all plans (supplier MRP feed needs a connected supplier) · **MVP phase:** 2

## 1. What it does
When a company (Square, Beximco …) publishes a new MRP list, the pharmacy changes MRP for all that company's medicines in one go — per medicine, or by a bulk "%" — and chooses whether the new price applies **only to new batches** (old packs keep the MRP printed on them) or to **all stock now**. A connected distributor can also push an MRP change ("সাপ্লায়ারের MRP ফিড") that the pharmacy applies with one tap. Every change is kept in a history list.

### 2026-11-14 — batch MRP
- Batches carry `mrp` (per base unit) — set on purchase / GRN from the catalog MRP of that day.
- **শুধু নতুন ব্যাচে:** batches already in the shop are stamped with the old MRP (if not yet), catalog MRP becomes the new one → batches bought later get it. **সব স্টকে এখনই:** every batch in stock gets the new MRP.
- POS prices each line from the batch that goes out (the cashier's picked batch, else the FEFO-first sellable batch); receipt shows that price. The list shows "পুরোনো দামের ব্যাচ: SC2405 ৳6".
- Every MRP change — this page, the medicine page (`updateCatalogMedicine`), the supplier's price-change feed (`net_applySupplierMrp`) — writes `sales_priceHistory` (with who) and an audit row "Price update".

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Supplier MRP feed card (`SupplierMrpFeed`) | distributor-published changes not yet applied | "ক্যাটালগে বসান" |
| Company picker + bulk % | choose company; "সব ওষুধে কত % বদলাবে" (e.g. 5 or −3) | প্রয়োগ (fills all rows) |
| Medicine rows | old MRP / base unit, new MRP input, per-pack preview (প্রতি বক্স ৳১২০ → ৳১২৬, +৫%), batches in stock, red warning "কেনা দামের নিচে!" | edit |
| Scope (Segmented) + InfoButton "ব্যাচ অনুযায়ী MRP" | শুধু নতুন ব্যাচে · সব স্টকে এখনই | — |
| StickyBar | "Nটি ওষুধের MRP আপডেট করুন" | apply |
| History | date, company, scope, note, changed lines | — |

## 3. User flows
1. Owner gets Square's new list → দাম আপডেট → Square → types new MRP for Seclo 20 and Fexo 120 (or bulk +5%) → scope "শুধু নতুন ব্যাচে" → note "Square দামের তালিকা (জুলাই)" → apply → history row `PU-…`.
2. Distributor publishes MRP (supplier portal) → pharmacy sees feed card → "ক্যাটালগে বসান" → same apply path with `source = supplier_feed`.
3. Next purchase/GRN of Seclo 20 → new batch gets the new MRP; old batches keep their own MRP at POS (scope `new_batches`).

## 4. Business rules
- MRP is stored **per base unit** and **per batch** (`batches.mrp_per_base`); the medicine's `mrp_per_base` is the "current list MRP" used for new batches and as default.
- Scope `new_batches`: only `pharmacy_medicines.mrp_per_base` changes; existing batches unchanged; POS price for a line = MRP of the FEFO batch being sold (split lines may have two prices).
- Scope `all`: medicine MRP **and** every open batch's `mrp_per_base` change. Rule shown to user: never charge above the MRP printed on the pack — if the new MRP is higher than an old batch's printed MRP, `all` must not raise that batch (server caps batch MRP at `max(old, new)` only for decreases; increases apply to new batches only). See open questions.
- New MRP must be > 0; a new MRP below WAC cost is allowed but flagged ("কেনা দামের নিচে") and requires `below_cost` permission to save.
- Bulk % rounds to 2 decimals per base unit.
- Apply is idempotent per feed id (a feed can be applied once per tenant).
- Held carts / open quotations re-price at payment/convert time; already-issued invoices never change.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `price_changes` | `id`, `pharmacy_id`, `number` (PU-11), `company_id`, `scope` (new_batches/all), `source` (manual/supplier_feed/admin), `supplier_mrp_feed_id` null, `note`, `created_by`, `created_at` | tenant scope; index `(pharmacy_id, created_at)` |
| `price_change_lines` | `price_change_id`, `pharmacy_medicine_id`, `old_mrp_per_base`, `new_mrp_per_base`, `batches_updated` int | |
| `supplier_mrp_feeds` | `id`, `platform_supplier_id`, `master_medicine_id`, `old_mrp`, `new_mrp`, `effective_date`, `note`, `status` (published), `at` | owned by supplier portal |
| `supplier_mrp_feed_applications` | `feed_id`, `pharmacy_id`, `price_change_id`, `applied_at` | unique `(feed_id, pharmacy_id)` (prototype `appliedByShifa`) |
| `batches.mrp_per_base` | | see stock.md |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/pharmacy/price-changes` | `company_id`, `page` | `PriceChangeResource[]` | `medicines.view` |
| POST | `/api/v1/pharmacy/price-changes/preview` | `company_id`, `bulk_pct` or `lines[{medicine_id, new_mrp_per_base}]` | lines with per-pack preview, below-cost flags, batches affected | `prices.update` |
| POST | `/api/v1/pharmacy/price-changes` | `company_id`, `scope`, `note`, `lines[]` | `PriceChangeResource` | `prices.update` (+ `below_cost` if any line < WAC) — `applyPriceUpdate` |
| GET | `/api/v1/pharmacy/supplier-mrp-feed` | — | unapplied feeds for connected suppliers | `medicines.view` |
| POST | `/api/v1/pharmacy/supplier-mrp-feed/{id}/apply` | `scope` | `PriceChangeResource` | `prices.update` — `net_applySupplierMrp` |

## 7. Backend responsibilities (not visible on screen)
- `PriceUpdateService::apply()` in one transaction: lock affected `pharmacy_medicines` rows; write header + lines; update medicine MRP; when `scope=all` update open batches (`qty_base > 0`) honouring the printed-MRP rule; bump tenant catalog version.
- Never trust client "old" values — server reads current MRP as `old_mrp_per_base`.
- Policy `PriceChangePolicy` (`prices.update` → BACK roles; `below_cost` sensitive).
- Events: `MrpChanged` → POS devices refresh catalog; patient-facing price caches (landing/Find medicines) bust; if MRP increased and customers have open quotations → mark quotes "দাম বদলেছে".
- Jobs: `NotifyMrpFeedSubscribers` (supplier side, queue `notifications`); `ExpireStaleQuotes` re-check (default queue).
- Audit: one entry per price change with every line (from → to), scope, source.
- Caching: catalog version ETag; history list not cached.

## 8. Integrations with other modules
- **Purchase / GRN** set `batches.mrp_per_base` from the medicine MRP at receipt (or from the supplier invoice/feed if given).
- **POS** price = batch MRP; discount caps apply on top.
- **Supplier portal** publishes `supplier_mrp_feeds` (and Admin MRP queue).
- **Reports**: margin reports use batch MRP vs WAC.

## 9. Edge cases
- Two staff applying the same company list at once → second request sees changed `old_mrp` in preview; server rejects lines whose current MRP ≠ preview's old MRP (optimistic check) with "দাম আগেই বদলেছে — আবার দেখুন".
- MRP decrease with scope `new_batches` → old (higher printed) stock may sell above the new list price — allowed by law up to printed MRP, but show a hint.
- Feed for a medicine not in the tenant catalog → hidden.
- Offline POS still selling at old MRP → sync keeps the price charged on the offline line.

## 10. Open questions
- Exact legal rule when DGDA raises MRP: may old packs be sold at the new (higher) MRP? Prototype text says "প্যাকেটের ছাপা দামের বেশি নেওয়া যাবে না".
- Should price changes require owner approval when made by store staff?
- Keep a per-batch MRP override at GRN when the supplier invoice shows a different MRP than the list?

## 11. Prototype reference
- Screen: `src/portals/pharmacy/PriceUpdate.jsx`; feed card `SupplierMrpFeed` in `src/portals/pharmacy/flows/Connections.jsx`.
- Actions: `applyPriceUpdate({company, changes, scope, note})` (pharmacySales), `net_applySupplierMrp(feedId)` (network).
- State: `sales_priceHistory` (PU-11 Square, scope `new_batches`), `sup_mrpFeed` (MF-2 Fexo 120 8 → 9, `slices/business.js`).
- Prototype gap: scope `new_batches` is not implemented — catalog MRP changes at once ("ডেমোতে ক্যাটালগ MRP এখনই বদলাবে"); batches have no MRP; no audit row; Medicines quick-edit also changes MRP without a history row.
