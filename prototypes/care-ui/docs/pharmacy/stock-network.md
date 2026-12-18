# ফার্মেসি নেটওয়ার্ক / Stock Network (sharing, nearby, P2P, map)
**Portal:** Pharmacy · **Menu:** নেটওয়ার্ক ও অর্ডার → স্টক নেটওয়ার্ক · **Routes:** `/pharmacy/stock-network` (`?med=ID` pre-selects a medicine) · **Who:** BACK roles (MGMT, store, inventory_manager, purchase_manager) for trading; pharmacist/cashier reach "nearby" through the out-of-stock sheet · **Plan/add-on:** **Pro** (menu tier `pro`) · **MVP phase:** 3 (nearby redirect from POS = 2)

## 1. What it does
Lets a pharmacy find a medicine in nearby pharmacies and trade pharmacy-to-pharmacy (P2P): **নগদে কেনা** (sell, cash), **বাকিতে** (credit, pay later), **ধার** (borrow, return the same medicine later), or **রোগী পাঠানো** (redirect the patient — no accounting). What each shop reveals is controlled by **its own sharing level**: দেখাবে না · শুধু আছে/নেই (default) · আনুমানিক (অনেক/অল্প) · পরিমাণসহ. Results show distance, open-now, freshness of the shop's sync, on a list or a map with coloured pins. Tabs track requests we made, requests made to us, borrow returns pending, and a per-pharmacy ledger. Dead stock can be listed for sale to nearby pharmacies at a discount (liquidation).

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| ChipTabs | খুঁজুন · আমরা চেয়েছি · আমাদের কাছে চেয়েছে · ধার নেওয়া/দেওয়া · ফার্মেসির হিসাব | — |
| খুঁজুন: our liquidations (`OurLiquidations`) | our dead-stock listings + inquiries | Accept / withdraw |
| Medicine search (ranked `searchMeds`) | pick medicine; shows our own stock | — |
| Network map (`NearbyMap`, list/map toggle) | pins: green = in stock & open, amber = maybe (অল্প / not synced > 2 h → "নিশ্চিত নয় — জিজ্ঞেস করুন"), grey = no info, closed | select pin |
| Holder list | shop name (BN big / EN small), area, distance (৮০০ মিটার / ১.২ কিমি), open/closed, sharing label, availability label, phone | রিকোয়েস্ট পাঠান · কল |
| P2P request Drawer | qty, unit, type (sell/credit/borrow/redirect), note, price preview | পাঠান |
| আমরা চেয়েছি / আমাদের কাছে চেয়েছে | rows with type & status (অপেক্ষায় · রাজি হয়েছে · রাজি হয়নি · সম্পন্ন · টাকা বাকি · ফেরত বাকি · মিটে গেছে · রোগী পাঠানো) | রাজি · না · ডেলিভারি দিন · মাল বুঝে নিন · মিটিয়ে দিন |
| ফার্মেসির হিসাব | per pharmacy: money owed either way, medicines to return either way | — |

## 3. User flows
1. **Customer waiting, Azithrocin 0 stock** (from POS OOS sheet or here): Azithrocin → Lakeside Pharma "৩৬ ট্যাবলেট আছে" (quantity sharing), Popular "আছে ✓", Bismillah hidden (sharing none) → "রোগী পাঠানো" → SMS to patient "Azithrocin 500 পাবেন Lakeside Pharma, Road 1, Mirpur 2 (১.৬ km), ফোন …, ম্যাপ: <osm link>" → P2P row `redirected`, no money.
2. **Bring it ourselves (credit)**: request Lakeside 6 Tablet বাকিতে → Lakeside accepts in its portal → hands over → we "মাল বুঝে নিন" → stock +6 (batch & expiry from Lakeside's handover) → status টাকা বাকি → later "মিটিয়ে দিন" ৳270 → settled.
3. **Incoming borrow**: Popular asks us for 2 Box Napa (ধার) → রাজি → "ডেলিভারি দিন" (FEFO, stock −200) → ফেরত বাকি → Popular returns 2 Box → "মিটিয়ে দিন" → stock +200 → settled.
4. **Dead stock liquidation**: from Stock → "অন্য ফার্মেসিতে বিক্রি করুন" → Savlon 9 Bottle at 20% off MRP, 15 days → nearby pharmacies see the listing → inquiry "Lakeside কিনতে চায়" → Accept → stock leaves (`network_sale`), P2P receivable.

## 4. Business rules
- **Sharing privacy (server-enforced)**: each tenant's `network_settings.sharing_level` decides what *other* tenants and patients receive:
  - `none` → the shop never appears in availability results (not even as "has it but hidden" — no count of hidden shops).
  - `availability` → "আছে ✓" only when sellable qty > 0.
  - `approximate` → "অনেক আছে" when qty ≥ need × 10, else "অল্প আছে".
  - `quantity` → "N <base unit> আছে".
  Never send raw quantities, cost, MRP or batch info beyond the level; the API returns only the computed label.
- **Freshness**: availability comes from the shop's last published snapshot; older than 120 min → `fresh=false` → amber "নিশ্চিত নয় — জিজ্ঞেস করুন".
- **Sort**: open now first, then fresh, then distance (haversine from our shop; road distance later). Radius default 5 km (setting), always within the same city/zone.
- **Open now**: `open24`, or `hours 'HH:MM-HH:MM'` (end ≤ start = past midnight), or manual `open=false` (closed today).
- **P2P types & lifecycle**:
  - sell: pending → accepted/declined → completed (on handover; money settled at once).
  - credit: pending → accepted → credit_due (on handover) → settled (payment).
  - borrow: pending → accepted → return_pending (on handover) → settled (same medicine & qty returned in kind).
  - redirect: redirected (no stock, no money; only demand + SMS).
- Price for sell/credit = agreed rate; default suggestion MRP × (1 − network discount %) — no hard-coded 10% (prototype uses MRP × 0.9).
- Giving side: handover = FEFO stock-out (`p2p_out`) only from sellable non-expired stock; must have enough (checked under lock). Receiving side: stock-in (`p2p_in`) with the **giver's batch no, expiry and the agreed cost** → WAC update. Expiry < short-expiry limit needs a reason.
- Both pharmacies see the same P2P row; each side acts only on its own step (giver: accept/decline/deliver; receiver: receive/settle).
- Controlled medicines and Rx-only items cannot be traded P2P (setting can allow Rx-only between verified pharmacies with licence numbers recorded; controlled never).
- Liquidation: discount ≤ 50% of MRP; listing qty ≤ batch qty; valid until date; listed stock stays ours until an inquiry is accepted; visible only to pharmacies within the radius, never to patients.
- Redirect SMS: shop name, address, distance, phone, public map link — never the patient's location.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `network_settings` | `pharmacy_id`, `sharing_level`, `radius_km`, `p2p_enabled`, `allow_rx_p2p` | see requests-lost-demand.md |
| `pharmacy_locations` | `pharmacy_id`, `outlet_id`, `lat`, `lng`, `address`, `area`, `area_bn`, `name_bn`, `hours`, `open24`, `closed_today`, `phone`, `delivery`, `delivery_charge` | spatial index (POINT) |
| `network_availability` | `outlet_id`, `pharmacy_medicine_id` / `master_medicine_id`, `qty_base`, `synced_at` | **server-only**, never exposed raw; refreshed by job |
| `p2p_transactions` | `id`, `number` (P2P-12), `requester_pharmacy_id`, `giver_pharmacy_id`, `medicine_master_id`, `requester_medicine_id`, `giver_medicine_id`, `qty`, `unit_code`, `qty_base`, `type` (sell/credit/borrow/redirect), `status`, `rate_per_base`, `amount`, `note`, `customer_name`, `requested_by`, `delivered_at`, `received_at`, `settled_at`, `at` | both tenants read; index per side |
| `p2p_transaction_picks` | `p2p_transaction_id`, `giver_batch_id`, `batch_no`, `expiry_date`, `qty_base`, `cost_per_base` | carried into receiver batch |
| `p2p_ledger_entries` | `pharmacy_id`, `counterparty_pharmacy_id`, `p2p_transaction_id`, `kind` (receivable/payable/settlement), `amount`, `at` | money balance per pair |
| `liquidation_listings` | `id`, `pharmacy_id`, `outlet_id`, `number` (LIQ-…), `batch_id`, `pharmacy_medicine_id`, `qty_base`, `disc_pct`, `rate_per_base`, `valid_till`, `status` (listed/sold/withdrawn/expired) | |
| `liquidation_inquiries` | `id`, `listing_id`, `buyer_pharmacy_id`, `qty_base`, `status` (open/accepted/declined), `at` | |
| `sms_messages` | redirect SMS | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/pharmacy/network/nearby` | `medicine_id`, `need_qty?`, `radius_km?` | `[{ pharmacy_id, name, name_bn, area, distance_km, open_now, hours_text, sharing_label, availability_label, fresh, pin (yes/maybe/no/closed), phone, lat, lng }]` — computed labels only | `network.view` (Pro) |
| GET | `/api/v1/pharmacy/network/map` | bbox | shops with pins for the selected medicine or none | `network.view` |
| POST | `/api/v1/pharmacy/p2p` | `pharmacy_id`, `medicine_id`, `qty`, `unit_code`, `type`, `note`, `rate?` | `P2PResource` | `network.trade` — `pcRequestP2P` |
| POST | `/api/v1/pharmacy/p2p/redirect` | `pharmacy_id`, `medicine_id`, `qty`, `unit_code`, `customer_name`, `phone` | `{ p2p_id, sms_text }` | `requests.create` — `net_nearbyAction(kind:'redirect')` |
| POST | `/api/v1/pharmacy/p2p/reserve` | same, kind reserve | `P2PResource` | `network.trade` — `net_nearbyAction(kind:'reserve')` |
| POST | `/api/v1/pharmacy/p2p/{id}/accept` · `/decline` | `note?` | resource | giver side — `pcSetP2PStatus` |
| POST | `/api/v1/pharmacy/p2p/{id}/deliver` | idempotency key | resource + picks | giver side, `network.trade` — `pcDeliverP2P` |
| POST | `/api/v1/pharmacy/p2p/{id}/receive` | `batch_no?`, `expiry?` (pre-filled from picks) | resource | requester side — `pcReceiveP2P` |
| POST | `/api/v1/pharmacy/p2p/{id}/settle` | `amount?`, `method?` (money) or return-in-kind confirmation | resource | either side per type — `pcSettleP2P` |
| GET | `/api/v1/pharmacy/p2p` | `direction` (out/in), `status`, `type` | list | `network.view` |
| GET | `/api/v1/pharmacy/p2p/ledger` | — | per-counterparty money + items owed | `network.view` |
| POST | `/api/v1/pharmacy/liquidations` | `batch_id`, `qty_base`, `disc_pct`, `valid_days` | `LiquidationResource` | `stock.manage` — `stk_listLiquidation` |
| GET | `/api/v1/pharmacy/liquidations/nearby` | — | other shops' listings within radius | `network.view` |
| POST | `/api/v1/pharmacy/liquidations/{id}/inquiries` | `qty_base` | inquiry | `network.trade` (buyer) |
| POST | `/api/v1/pharmacy/liquidations/{id}/inquiries/{inqId}/accept` | — | listing | seller — `stk_acceptLiquidation` |
| POST | `/api/v1/pharmacy/liquidations/{id}/withdraw` | — | listing | seller — `stk_withdrawLiquidation` |

## 7. Backend responsibilities (not visible on screen)
- **`NetworkVisibilityService::viewFor(viewerPharmacy, holder, medicine, need)`** — the single implementation of the sharing rules (`nearbyView`); used by pharmacy nearby, patient "Find medicines", landing, Care Desk. Unit tests per level. Holder with `none` filtered out in SQL.
- Medicine identity across tenants via `master_medicine_id` (tenant-local medicines are not discoverable).
- Geo: spatial query (`ST_Distance_Sphere`) within radius, then open-now computed in Asia/Dhaka time.
- **Transactions**: deliver = lock giver batches, `StockLedger::outFefo(type=p2p_out)`, picks; receive = `StockLedger::in(type=p2p_in, batch from picks, cost = rate)` + WAC; settle money = both sides' `p2p_ledger_entries` (+ finance payment on the payer side); borrow return = reverse stock moves.
- Scheduler: `network:sync-availability` every 15 min (and on significant stock change debounce 2 min) → `network_availability`; `liquidations:expire` daily 00:10; `p2p:pending-timeout` hourly → pending > 2 h → auto-expire + notify requester; `p2p:borrow-return-reminder` daily 10:00 → return_pending > 7 days.
- Events: `P2PRequested` → giver push/SMS (instant when customer waiting); `P2PAccepted/Declined/Delivered` → requester; `LiquidationListed` → nearby pharmacies digest; `LiquidationInquiry` → seller.
- Policies: `P2PTransactionPolicy` (party check per action + plan Pro), `NetworkPolicy@view`.
- Audit: every P2P step, liquidation accept, sharing-level change.
- Caching: nearby result per (medicine, viewer outlet) 60 s; never cache across viewers if sharing differs (labels are viewer-independent, so OK).

## 8. Integrations with other modules
- Requests & OOS sheet (customer waiting → nearby, redirect, "আনিয়ে নিন" = P2P borrow), POS (one tap when stock 0), Rx Inbox / Online orders / Care Desk OTC ("কাছের ফার্মেসিতে খুঁজুন"), Stock dead-stock (liquidation), Finance (P2P receivable/payable), Patient portal "Find medicines" and landing (same visibility service, patient sees only availability/approximate — never quantity? see §10), Notifications.

## 9. Edge cases
- Holder's stock sold out after we saw "আছে" → accept fails / decline "স্টক শেষ"; stale label explained.
- Both pharmacies offline → request queued; SMS fallback to the giver's phone.
- Borrow returned with a different batch → accepted; return movement uses the returned batch's expiry.
- Requester cancels after acceptance but before handover → cancelled; no stock move.
- Pharmacy changes sharing to `none` → disappears from results within one sync cycle.

## 10. Open questions
- Should patients ever see `quantity` level, or max `approximate`?
- Default network discount / price for P2P sell and credit (prototype MRP × 0.9 hard-coded).
- Radius default (liquidation text says ৫ কিমি; nearby list has no radius).
- P2P of Rx-only medicines between licensed pharmacies — allowed?
- Platform fee on P2P trades — none for now?

## 11. Prototype reference
- Screens: `src/portals/pharmacy/StockNetwork.jsx`, `src/ui/NearbyMap.jsx`, `src/ui/mapPins.js`, `src/portals/pharmacy/flows/OutOfStock.jsx` (`Nearby`), `flows/Connections.jsx` (`OurLiquidations`), `P2_StockActions.jsx` (`LiquidateSheet`, `LiquidationList`).
- Logic: `src/mock/slices/network.js` (`SHARING`, `nearbyView`, `stockPin`, `withGeo`, `ownShop`, `SHARING_SHORT`, `suppliersFor`), `src/lib/geo.js` (`haversineKm`, `distanceKm`, `kmText`, `isOpenNow`, `hoursText`, `osmLink`).
- Actions: `pcRequestP2P`, `pcSimulateIncomingP2P`, `pcSetP2PStatus`, `pcDeliverP2P`, `pcReceiveP2P`, `pcSettleP2P` (pharmacyCare); `net_nearbyAction` (network); `stk_listLiquidation`, `stk_simulateLiquidationInquiry`, `stk_acceptLiquidation`, `stk_withdrawLiquidation` (pharmacyStock).
- State: `networkPharmacies` (care.js: lazz quantity, popular availability, madina stale 260 min, bismillah none, maa approximate & closed, carepoint, rahman), `p2p` (P2P-12 credit pending, P2P-09 borrow return_pending), `stk_liquidations`.
- Prototype gaps: every pharmacy's raw `stock` map is in the client state; the page counts "hidden" shops with sharing `none` that hold stock (leaks existence); P2P `from`/`to` naming is inverted (`from` = the shop asked); `pcReceiveP2P` invents batch `NW…` +365 days at `med.cost` with no WAC; availability checks include expired batches while FEFO deducts only non-expired.

## অ্যাপের বাইরের দোকান — ধার, বাকি, নগদ; একটাই নিট খাতা (২০২৬-১১-১৫)
অ্যাপে নেই এমন ফার্মেসি বা দোকানের সাথে দেওয়া-নেওয়া এখন এখানেই হয় — নতুন tab **"অ্যাপের বাইরের দোকান"** (`portals/pharmacy/ShopLending.jsx`)।

> **বদলেছে → এখন (২০২৬-১১-২৬):** এই খাতা শুধু **"পাশের দোকান"** পেজে (`/pharmacy/shops`, সব প্ল্যানে)। এই পাতায় ট্যাব নেই, ট্যাবের নিচে শুধু লিংক "পাশের দোকান →"। পাতার ট্যাব এখন ৪টা: খুঁজুন · অনুরোধ (দুই ভাগ: আমাদের কাছে চেয়েছে / আমরা চেয়েছি — কেউ উত্তরের অপেক্ষায় থাকলে সেটা আগে) · ধার নেওয়া/দেওয়া · ফার্মেসির হিসাব। অনুরোধ পাঠালে "অনুরোধ → আমরা চেয়েছি" খোলে।
- **একটাই খাতা প্রতি দোকানে:**
  - দোকানটা সাপ্লায়ার তালিকাতেই থাকে ("দোকান" হিসেবে)।
  - "বাজার / অন্য দোকান" থেকে বাকিতে কেনা আর এই দোকানকে বাকিতে দেওয়া একে অন্যের সাথে কাটাকাটি হয়। ফলে দেখায় একটাই সংখ্যা: **"আমি দেব ৳x"** অথবা **"সে দেবে ৳y"** (`due` > 0 মানে আমি দেব, < 0 মানে সে দেবে)।
- **"দোকানকে ওষুধ দিন":** দোকান বাছুন (না থাকলে "+ নতুন দোকান") → কীভাবে দিচ্ছেন → ওষুধ (শুধু স্টকে যা আছে) → পরিমাণ আর একক।
  - **ধার (ওষুধে ফেরত):** স্টক থেকে বাদ যায়। কার্ডে দেখায় "ধার দেওয়া: …" আর "ফেরত পেয়েছি" বোতাম — চাপলে সেই একই ব্যাচ স্টকে ফেরত আসে।
  - **বাকিতে:** টাকা "সে দেবে"-তে ওঠে। আগে থেকে বসানো থাকে কেনা দাম, বদলানো যায়।
  - **নগদে:** টাকা সাথে সাথে ক্যাশ বা বিকাশে জমা হয়।
  - স্টক বের হয় আগে-মেয়াদ-আগে-যাবে নিয়মে। মেয়াদ শেষ বা ফেরত ডাকা (recall) ব্যাচ কখনো দেওয়া হয় না। প্রতিটা নড়াচড়া স্টকের ইতিহাসে লেখা থাকে।
- **"টাকা পেলাম / টাকা দিলাম":** নিট হিসাবের পুরো অঙ্ক আগে থেকে বসানো থাকে। ক্যাশ বা বিকাশের হিসাবও সাথে সাথে বদলায়।
- **অ্যাপে থাকা দোকান** আগের tab-গুলোতেই (চাওয়া, ধার, ফার্মেসির হিসাব) — সেখানে দুই দোকানের হিসাব নিজে থেকে মেলে।
- **খেয়াল:** স্টক নেটওয়ার্ক Pro প্ল্যানের পাতা। ছোট দোকানেরও এটা লাগতে পারে — এই tab-টা সব প্ল্যানে খোলা রাখা হবে কিনা, সেটা মালিকের সিদ্ধান্ত।
- **যাচাই:**
  - নতুন দোকান Maa Pharmacy-কে Napa ২ স্ট্রিপ ধার দিলাম → স্টক ২০৪০ থেকে ২০২০ → "ফেরত পেয়েছি" চাপলে আবার ২০৪০।
  - Seclo বাকিতে দিলাম → "সে দেবে ৳৪৯" → "টাকা পেলাম" চাপলে "হিসাব সমান"।
  - Build পাস করেছে। পরীক্ষার ডেটা মুছে দেওয়া হয়েছে।
