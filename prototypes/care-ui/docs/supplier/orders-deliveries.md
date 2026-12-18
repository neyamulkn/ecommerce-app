# অর্ডার ও ডেলিভারি / Orders & deliveries (claims, returns)
**Portal:** Supplier · **Menu:** অর্ডার → নতুন / চলমান · পাঠানো হয়েছে · পৌঁছেছে · কম / ভাঙা মালের দাবি · ফেরত (মেয়াদ সহ) · **Routes:** `/supplier/orders?tab=new|dispatched|delivered|claims|returns` · **Who:** owner, office, delivery, MR (own pharmacies) · **Plan/add-on:** free · **MVP phase:** 2

> 2026-11-16: shops' buy lists and bargaining are answered in **অর্ডার → দোকানের অর্ডার ও দরদাম** (`/supplier/order-talk`); once the shop agrees, the PO lands in "নতুন / চলমান" here. Rules: [../cross/order-deal.md](../cross/order-deal.md).

## 1. What it does
"অর্ডার → পাঠানো → পৌঁছানো → ফার্মেসি বুঝে নিল": the supplier side of purchase orders. Dispatch with **batch and expiry per line** (that is what the pharmacy's goods receive uses), see what the pharmacy actually accepted, handle **short / damaged claims** (credit note or dispute) and **returns & expiry claims** from pharmacies (accept with credit note that reduces the pharmacy's outstanding, or reject with a reason).

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Tab নতুন / চলমান | ordered POs: pharmacy, lines, value, credit check (over limit warning) | "পাঠান" (dispatch FormDrawer), "কিছুটা পাঠান" (partial — next step) |
| Dispatch FormDrawer | per line: qty, batch, expiry, rate | confirm (`dispatchPO`) |
| Tab পাঠানো হয়েছে | dispatched, waiting for "মাল বুঝে নিন" | "মনে করান" (remind pharmacy) |
| Tab পৌঁছেছে | received with accepted qty per line | view |
| Tab কম / ভাঙা | lines where accepted < dispatched (short × rate) | "ক্রেডিট নোট" / "আপত্তি জানান" |
| Tab ফেরত | pharmacy purchase returns + expiry claims + supplier returns (`sup_returns`): medicine, batch, qty, value, note | "মেনে নিন" (credit amount FormPopover) / reject with reason (আমাদের দেওয়া ব্যাচ নয় · ফেরতের সময় পেরিয়ে গেছে · সিল খোলা / কাটা পাতা) |
| EmptyStates | "কোনো ফেরত নেই", "কোনো দাবি নেই" | — |

## 3. User flows
1. PO-77 ordered → office fills batch SC2502 / expiry for Seclo, FX2503 for Fexo → `dispatchPO(poId, lines)` → status `dispatched` + pharmacy bell "সাপ্লায়ার মাল পাঠিয়েছে — মাল বুঝে নিন".
2. Pharmacy receives 3 of 4 boxes (`receivePO(poId, accepted)`) → stock rises only there → supplier sees short 1 Box in "কম / ভাঙা" → "ক্রেডিট নোট ৳480" → both statements updated.
3. Popular Medicine Corner sends expiry claim (Napa NP2301, 3 Box ৳306) → "মেনে নিন" ৳306 → `sup_decideReturn(row, 'accepted', credit)` → credit note CN-S… + outstanding −৳306 → pharmacy's claim credited.
4. Over credit limit at dispatch → amber warning "বাকির সীমা পেরিয়েছে — নগদ/আংশিক টাকা নিয়ে পাঠান (অডিটে থাকবে)".

## 4. Business rules
- PO statuses: ordered → dispatched → received (pharmacy confirms accepted qty per line); cancelled.
- Batch + expiry mandatory per dispatched line (pharmacy setting `batchMandatory`); expiry < short-expiry limit (6 months default) triggers a warning at the pharmacy receive.
- Supplier invoice (SI-…) is created on dispatch or on receive (open question) for the **accepted** value; outstanding increases on receive.
- Short/damage credit = short qty × line rate; dispute asks for photo proof.
- Return decision: accepted → credit note (amount editable ≤ value) reduces outstanding on both sides; rejected → reason sent.
- Valuation basis for expiry/breakage challans comes from the pharmacy challan (MRP / purchase rate / landing cost).
- Credit hold on a pharmacy blocks new credit dispatch (warning + audit when overridden).

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `purchase_orders` | id (PO-…), pharmacy_org_id, outlet_id, supplier_org_id, at, status, from_request_id, dispatched_at, received_at | pharmacy tenant owns, supplier reads/updates dispatch |
| `purchase_order_lines` | po_id, medicine_id, unit, qty, rate, batch, expiry, dispatched_qty, accepted_qty | |
| `supplier_invoices` (= `sup_invoices`) | id (SI-…), supplier_org_id, pharmacy link id, po_id, amount, paid, at, due_on | |
| `supplier_claims` (= `sup_claimDecisions`) | po_line_id, short_qty, value, status (open/credited/disputed), evidence file_ids | |
| `supplier_returns` (= `sup_returns` + pharmacy `purchase_returns` / `expiry_claims` / challans) | id, supplier_org_id, pharmacy link, kind (return/expiry/breakage), medicine_id, batch, qty, value, note, status (submitted/accepted/rejected), credit, decided_at, reason | |
| `credit_notes` (= `sup_creditNotes`) | id (CN-S…), supplier_org_id, pharmacy link, ref_type, ref_id, amount, kind, at | two-sided ledger entry |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/supplier/orders?tab=` | — | POs | supplier user |
| POST | `/api/v1/supplier/orders/{po}/dispatch` | `{ lines: [{ qty, batch, expiry, rate }] }` | PO dispatched | office/delivery/owner (`dispatchPO`) |
| POST | `/api/v1/supplier/orders/{po}/remind` | — | 204 | supplier user |
| POST | `/api/v1/supplier/claims/{id}/decide` | `{ decision: credited\|disputed, note }` | claim + credit note | office/owner |
| GET | `/api/v1/supplier/returns` | — | returns + claims | office/owner |
| POST | `/api/v1/supplier/returns/{id}/decide` | `{ status: accepted\|rejected, credit, reason }` | return + credit note | office/owner (`sup_decideReturn`, also `stk_decideClaim` on pharmacy side) |
| POST | `/api/v1/pharmacy/purchase-orders/{po}/receive` | `{ accepted[] }` | purchase (PUR-…) | PURCHASE (`receivePO`) |

## 7. Backend responsibilities (not visible on screen)
- Dispatch transaction: lines + status + supplier invoice draft; `PurchaseOrderDispatched` → pharmacy bell/SMS.
- Receive (pharmacy side) transaction: batches + movements `Goods Receive` + WAC + purchase + supplier due + PO received + lost-demand requests `received` + request `completed` → `GoodsReceived` → supplier notification and claim rows for shorts.
- Return decision transaction: decision + credit note + outstanding on supplier book + pharmacy supplier due/claim status → both sides notified.
- Audit: dispatch over credit hold, credit notes, return decisions.

## 8. Integrations with other modules
Pharmacy purchase orders & GRN, purchase returns, expiry claims & challans, supplier finance (statements), pharmacies (credit terms), demand feed/offers.

## 9. Edge cases
- Partial dispatch (some lines later) → back-order lines (phase 2+ "কিছুটা পাঠান").
- Pharmacy rejects whole delivery → accepted 0 → nothing to stock; supplier collects goods back.
- Batch expiring before dispatch date → block.

## 10. Open questions
- When is the supplier invoice raised — dispatch or receive?
- Delivery person app/OTP on handover?

## 11. Prototype reference
- **New (warehouse + order book, see stock.md):** header "অর্ডার নিন" (`TakeOrder.jsx`); MR orders to app shops show "দোকানের ঠিক আছে-র অপেক্ষায়" until the pharmacy confirms; off-app shop orders show "পাঠালে মেমো SMS যাবে" and dispatch becomes "মেমো দিয়ে পাঠান" (+ cash taken now) → delivered at once; dispatch form prefills batch + expiry from the godown (FEFO), shows stock and a red "কম" line; `dispatchPO` takes the stock out for supplier 1.
- **Delivery route (`/supplier/route`, menu অর্ডার → ডেলিভারি রুট, `Route.jsx`):** the dispatch form asks "কে নিয়ে যাবে" (delivery people first; "কেউ না" for counter pick-up / courier) → `deliveryBy` on the PO. The route sheet lists that person's stops for today in area order (switch person on top): shop, area, ✓ অ্যাপে, PO, amount, the shop's total due, items; কল · ম্যাপ (OSM search) · **টাকা নিন** (collection written in his name → tonight's "টাকা জমা"; app shops confirm it first) · **পৌঁছে দিয়েছি** (`sup_markDelivered`). App shops still do "মাল বুঝে নিন" for the invoice; off-app memos dispatched with a carrier stay on the route until ticked. Dashboard task "ডেলিভারি রুট — দোকানে পৌঁছে দিন".
- `src/portals/supplier/Orders.jsx`, `shared.js` (`dispatchPO`, `receivePO`), `trade.js` (`purchaseOrders` PO-74/77), `business.js` (`sup_returns`, `sup_returnDecisions`, `sup_creditNotes`, `sup_claimDecisions`, `sup_decideReturn`, `sup_invoices`), `pharmacyStock.js` (`stk_purchaseReturns`, `stk_claims`, `stk_decideClaim`, `stk_challans`).

## আপডেট ২০২৬-১১-১৫: অর্ডার নেওয়া সহজ

- **"আগের মতো":** দোকান বাছলে, তালিকা খালি থাকলে, ওপরে লেখা আসে "আগের মতো — শেষ অর্ডার ({তারিখ}): …"।
  - এক চাপে ওই দোকানের শেষ অর্ডারের ওষুধ আর পরিমাণ ভরে যায়, দাম আসে আজকের ক্যাটালগ থেকে।
  - ক্যাটালগে যে ওষুধ আর নেই, সেটা বাদ যায়।
- **"এখনই দিলাম" বাছলে টাকার জন্য তৈরি বোতাম:**
  - "পুরো"
  - "সীমার মধ্যে রাখতে": দোকানের বাকির সীমা পার হলে, সীমার মধ্যে থাকতে যতটা নিতে হবে।
  - "অর্ধেক"
  - "এখন না"
- কোনো কিছু নিজে থেকে পাঠানো হয় না। আগের মতোই MR দেখে নিয়ে সেভ করেন।

- **Bulk send (2026-11-15):** নতুন tab — tick orders (or "সব বাছুন", or an area chip = whole route) → **একসাথে পাঠান**: pick one carrier, all dispatched together with godown batches by FEFO. Orders over the credit limit or for shops not on the app get no tick (decide / memo one by one). পাঠানো tab — tick → **মনে করান (N)**.

## আপডেট ২০২৬-১১-১৬: "অর্ডার নিন" নতুন করে — দুই ধাপ, দোকান ধরে ছাড়, একক
মালিকের কথা: "১ ঘণ্টার কাজ ১ মিনিটে না হলে মানুষ খাতায় ফিরে যাবে।" কোড: `TakeOrder.jsx` + দামের নিয়ম `orderPrice.js`।

**ধাপ ১ — বাছুন (ক্যাটালগই পাতা):**
- ওপরে এক লাইনে দোকান (বাকি · খালি সীমা)। তারপর "আগের মতো" (শেষ অর্ডার এক চাপে; ফ্রি পরিমাণ বাদ দিয়ে ভরে)।
- খোঁজার ঘর (নাম বা জেনেরিক; Enter = প্রথমটা যোগ, ফর্ম পাঠায় না) আর এক সারি চিপ: **এই দোকান যা নেয় (N)** — দোকানের ইতিহাস থাকলে এটাই আগে খোলে, বেশি নেওয়া ওষুধ আগে · সব · স্টকে আছে · কোম্পানি ▾।
- সারিতে চাপ = ১টা যোগ। যোগ হলে সেই সারিতেই −/+ (১-এ − চাপলে বাদ, আলাদা ✕ নেই), **একক** (বক্স / স্ট্রিপ / পিস — শুধু যা "নিয়ম"-এ বিক্রি করেন), লাইনের মোট, আর "১০ বক্স = ১০০ স্ট্রিপ = ১,০০০ ট্যাবলেট"। স্কিম থাকলে "+১ বক্স ফ্রি"। স্টকে কম হলে হলুদ লেখা।
- একক আগে থেকে বাছা: এই দোকান গতবার যে এককে নিয়েছিল, নইলে ক্যাটালগের একক।
- নিচের বোতাম: **"দেখে পাঠান · ৫টা · ৳…"**। ৩০টা করে দেখায়, তারপর "আরও দেখুন"।

**ধাপ ২ — দেখে নিন:**
- "আরও ওষুধ যোগ করুন" দিয়ে ফেরা যায়। অ্যাপে আছে / নেই এক লাইনে (নেই হলে "অ্যাপে আসতে বলুন")।
- **এই দোকানের ছাড় (সবসময়):** সব ওষুধে নেই / ১ / ২ / ৩ / ৫%, আর এই অর্ডারের প্রতিটা কোম্পানির জন্য আলাদা ("দোকানের মতো" বা নিজের %)। বদলালে দোকানের খাতায় থাকে, পরের সব অর্ডারে নিজে বসে। শুধু মালিক / ম্যানেজার বদলাতে পারেন; MR শুধু দেখেন।
- **লাইনের দামে চাপ:** ঠিক দাম · −১% · −২% · −৫% · নিজে ৳ — শুধু এই অর্ডারে। পাশে "MRP থেকে কত % কম"। মালিক / ম্যানেজার চাইলে **"এই দোকানে এই ওষুধে সবসময় এই দাম"** — তখন সেই ওষুধে দোকানের নিজের দাম থাকে ("আলাদা দাম … · বাদ দিন")।
- **মোট থেকে কম:** নেই / ৳৫০ / ৳১০০ / ৳২০০ / নিজে।
- **সর্বনিম্ন দাম:** "নিয়ম"-এর সর্বনিম্ন (ঠিক দাম − floorPct%) — কিন্তু মালিকের বসানো দোকানের ছাড় বা অফার কখনো আটকায় না। MR তার নিচে দিলে লাল লেখা আর পাঠানো বন্ধ; মালিক / ম্যানেজার দিলে হলুদ সতর্কতা, পাঠানো যায়।
- তারপর আগের মতোই: মোট, টাকা দেওয়ার অভ্যাস, বাকির সীমা, এখনই দিলাম / পরে পাঠাব, কত নিলেন (পুরো / সীমার মধ্যে রাখতে / অর্ধেক / এখন না), কে নিলেন।

**দামের ক্রম (`orderPrice.js`):** ক্যাটালগ দর (বক্স) → ভাঙা এককে ÷ প্যাক + ভাঙানোর % → দোকানের ছাড় (**ওষুধের নিজের % → কোম্পানির % → দোকানের সাধারণ %**, `shopPctFor`) → চলতি % অফার → লাইনের নিজের কাটা। বক্সের মতো ৳৫০+ দাম পুরো টাকায় গোল, স্ট্রিপ / পিসে পয়সা থাকে।

**সেভ করলে:** "মোট থেকে কম" লাইনগুলোয় ভাগ হয়ে যায় (ইনভয়েস ঠিক থাকে); স্কিমের ফ্রি পরিমাণে যোগ হয় আর একক দাম সেই অনুযায়ী কমে (যেমন Napa ১০+১ = ১১ বক্স, ৳৮৩.৬৪)। লাইনে থাকে `listRate`, `shopPct`, `free`, `cut`।

**ডেমো:** Shifa-র সাধারণ ছাড় ২%, Square-এ ১%। Napa 500-এ "১০ বক্সে ১ ফ্রি" অফার চলছে। Store KEY v52।

**যাচাই (১৬ নভেম্বর):** Napa ২% ছাড়ে ৳৯৭, Seclo (Square) ১% ছাড়ে ৳৪৭০; Napa ১০ বক্স → "+১ বক্স ফ্রি", স্ট্রিপে বদলালে ৳৯.৮/স্ট্রিপ আর "১০ স্ট্রিপ = ১০০ ট্যাবলেট"; −৫% → হলুদ "সর্বনিম্ন দামের নিচে"; পাঠালে PO-তে Napa ১১ বক্স ৳৮৩.৬৪, Seclo ৳৪৬৬ (তখন Square-এর আলাদা ছাড় ছিল না); Napa-তে "সবসময় এই দাম" → পরে Beximco ৩% দিলেও Napa ৳৯২-ই থাকে। ফোনের মাপে (৩৭৫px) পাশে বেরোয় না। Build পাস। **MR হিসেবে লগইন করে "পাঠানো বন্ধ" ব্রাউজারে আলাদা করে দেখা হয়নি** (কোডে আছে)।

## আপডেট ২০২৬-১১-২৬: WhatsApp / SMS / ফোনের অর্ডার, মেয়াদ, পুরোনো বাকি, WhatsApp মেমো
মালিকের কথা: অনেক ফার্মেসি WhatsApp-এ, ফোনে বা SMS-এ জানায় কী লাগবে — সাপ্লায়ার যেন লেখা কপি করে সহজে অর্ডার বানাতে পারে। কোড: `PasteOrder.jsx` (নতুন) + `TakeOrder.jsx` + `supplierTrade.js`। Backend: [changes-2026-11-26.md §3](../backend/changes-2026-11-26.md)।

- **"অর্ডার নিন"-এর উপরে সবুজ লাইন "WhatsApp / SMS / ফোনের অর্ডার"** → মেসেজ পেস্ট (বা "কপি করা লেখা বসান"), অথবা 🎤 "বলুন" (ফোনে দোকান যা বলল)। POS-এর একই parser (`parseSpoken`) — দ্বিতীয় নিয়ম নেই।
- প্রতি লাইন: ✓ ক্যাটালগে আছে (একক: দোকান যা লিখেছে, না লিখলে এই দোকান যে এককে নেয়) · ? কাছাকাছি দুই নাম → এক চাপে বাছা · ✗ "আপনার ক্যাটালগে নেই" — একই জেনেরিকের নিজের ব্র্যান্ড চিপে, **নিজে বদলায় না** (দোকান রাজি হলে চাপ) · সালাম / ধন্যবাদ বাদ, এক লাইনে গোনা। স্টকে কম / নেই হলে লাইনেই বলে।
- **দোকান নিজে চেনে:** WhatsApp-এর মাথার লেখা ("[26/11, 10:05] Shifa Pharmacy:" বা "26/11/2026, 11:20 - +880 1822-000222:") বা লেখার ভেতরের মোবাইল নম্বর → খাতার দোকান। না মিললে "খাতায় পাওয়া যায়নি — উপরে দোকান বাছুন"।
- "Nটা ওষুধ অর্ডারে দিন" চাপার আগে কিছুই অর্ডারে যায় না; তারপর আগের মতো "দেখে নিন" → মেমো / পরে পাঠাব।
- **মেয়াদ:** ক্যাটালগের প্রতি সারিতে যে ব্যাচ আগে যাবে (FEFO) তার মেয়াদ ("মেয়াদ ০১/২৭")। ৯০ দিনের কম হলে হলুদ "৪০ দিন বাকি, দোকানকে বলুন" — ডেলিভারির পরে ঝগড়া নয়, অর্ডারের সময়েই বলা।
- **পুরোনো বাকি:** দোকানের বাকি তার শর্তের দিন পার হলে দোকান বাছার নিচেই "আগের বাকি ৳… — সবচেয়ে পুরোনোটা N দিনের। আজ কিছু টাকা চাইবেন" (`dueBuckets`, Finance-এর একই রঙ)।
- **অ্যাপের বাইরের দোকানে "মেমো যাবে: WhatsApp (ফ্রি) | SMS"** — অর্ডার মেসেজ থেকে এলে WhatsApp আগে থেকে বাছা; বদলালে দোকানের খাতায় মনে থাকে (`memoVia`), Orders-এর "পাঠান"-ও সেটাই মানে। WhatsApp হলে সাপ্লায়ারের নিজের WhatsApp লেখাসহ খোলে, SMS খরচ নেই।

**যাচাই (২৬ নভেম্বর):** নমুনা মেসেজে Napa ৫ বক্স · Seclo ২ বক্স (x2 → দোকানের একক) · Fexo ৩ বক্স ✓, Monas "ক্যাটালগে নেই", ২ লাইন কথা বাদ। বাংলায় "নাপা ৩ বক্স, সেকলো ২০ এক বক্স" ঠিক পড়ে; "+880 1822-000222" থেকে Popular নিজে বাছা হলো। মেমো ৳১,১৮০, নিলাম ৳৩৮০ → WhatsApp লেখায় "বাকি ৳৮০০ · মোট বাকি ৳১০,০০০", খাতায় Popular ৳৯,২০০ → ৳১০,০০০, SMS লগে কিছু নেই। Fexo সারিতে "মেয়াদ ০১/২৭ — ৪০ দিন বাকি"। Maa-তে পুরোনো বাকির লাইন। ফোনে (৩৭৫px) দেখা। Console-এ error নেই। ডেমো রিসেট। **দেখা হয়নি:** মাইক (built-in browser মাইক দেয় না — Chrome-এ দেখতে হবে); "একই জেনেরিক"-এর চিপ — ডেমো ক্যাটালগে (Beximco + Square) অন্য কোম্পানির কোনো ওষুধের একই জেনেরিক নেই।

### একই দিন পরে: চার পথে অর্ডার — লেখা · লিস্টের ছবি · ভয়েস মেসেজ · ফোন
মালিক নিশ্চিত করলেন: দোকানগুলো চারভাবেই পাঠায় — টাইপ করা লেখা, হাতে লেখা লিস্ট / খাতার পাতার ছবি, WhatsApp ভয়েস মেসেজ, ফোন কল। তাই একই বাক্সে চার বাটন (ফোনে ২×২): **লেখা বসান · লিস্টের ছবি · ভয়েস মেসেজ · ফোনের অর্ডার**।

- ছবি আর ভয়েস মেসেজ AI দিয়ে **লেখায়** বদলায় (`readOrder.js` — একমাত্র জায়গা; আসল বিল্ডে দুইটা API কল), তারপর পেস্ট করা লেখার মতো একই parser আর একই রিভিউ। চার পথ শেষে এক লিস্ট।
- ছবি / ভয়েস লাইনগুলোর পাশে থাকে (ছবি ছোট করে, চাপলে বড়; ভয়েস বাজানো যায়) — "AI পড়েছে, মিলিয়ে নিন"। AI কোনো ওষুধ আন্দাজ করে না, না চিনলে "চেনা যায়নি"।
- একবার পড়া = এক AI ব্যবহার (`ai:trade_chat`, চ্যাট থেকে অর্ডারের একই হিসাব; ছোট প্ল্যানে দিনে কয়েকটা ফ্রি, শেষ হলে "দেখে লিখে দিন")। টাইপ করা / পেস্ট করা লেখা নিয়মে পড়া হয় — ফ্রি।
- ফোন কল: কলের সময় ফোনের মাইক ব্যস্ত থাকে, তাই "ফোন রাখার পর বলুন" — লেখা আছে বাক্সেই।
- **parser ঠিক হলো (POS-ও পেল):** হাতের লেখার ছোট রূপ "bx / pkt / stp / pcs / tab / cap" একক হিসেবে; সংখ্যার ঠিক পরের একক নামের ভেতরের "tab"-কে হারায় ("Napa 500 tab 2 stp" → ২ স্ট্রিপ); মুখের কথার বাড়তি শব্দ বাদ ("ভাই, কাল সকালে … দিয়েন", শুরুর "আর") — আগে "কাল সকালে নাপা এক্সট্রা দুই বক্স" চেনা যেত না।
- প্রোটোটাইপে ছবি / শব্দ আসলে পড়া হয় না — একটা নমুনা লেখা বসে, হলুদে "নমুনা" লেখা থাকে।

**যাচাই:** ছবি দিলে থাম্বনেইল + "ছবি পড়ছি…" → Seclo ৩, Fexo ২ বক্স, Napa ৫ বক্স, Monas "ক্যাটালগে নেই"; ভয়েস দিলে প্লেয়ার + "শুনছি…" → Napa Extra ২ বক্স, Comet 500 ১ বক্স, Seclo 20 ৩ বক্স। parser-এ POS-এর পুরোনো নমুনাগুলো (নাপা দুই পাতা, ফেক্সো ১ পাতা, Seclo 20mg x1 box, Monas 10 3, নাপা ২পাতা) আগের মতোই। ফোনে (৩৭৫px) ভয়েস প্লেয়ার পুরো চওড়া, লেখা নিচে। নতুন করে খোলা পেজে console-এ error নেই। ডেমো রিসেট। ছবি / ভয়েস ফাইল ব্রাউজারে স্ক্রিপ্ট দিয়ে দেওয়া হয়েছে (আসল ফাইল-বাছাইয়ের জানালা চাপা হয়নি)।

### একই দিন পরে: POS-এর মতো এক লাইন (মালিক: POS-এর স্ক্রিনশট দেখিয়ে "avabe pos ar moto kora jai kina")
সবুজ আলাদা লাইন আর ২×২ বাটন বাদ। "অর্ডার নিন"-এর উপরে এখন POS-এর মতো **এক সারি: খোঁজার ঘর · 🎤 · 📷 · ⋯**।

- **খোঁজার ঘরই সব করে:** নাম লিখলে খোঁজে (আগের মতো) · **"napa 5 bx ⏎" / "3*seclo ⏎" / "সেকলো ২ বক্স ⏎"** লিখলে Enter-এ সেই পরিমাণ আর একক সহ সরাসরি যোগ হয় (নিচে লেখা থাকে "Enter চাপলে যোগ হবে: Napa 500 · ৫ বক্স"; একই ওষুধ আবার দিলে পরিমাণ বদলায়) · **পুরো WhatsApp মেসেজ পেস্ট করলে** খোঁজার বদলে নিজে অর্ডারের বাক্স খুলে লাইন বানায় (কয়েক লাইন, WhatsApp-এর মাথা, বা কমা দিয়ে কয়েকটা সংখ্যাসহ নাম = মেসেজ; একটা নাম = খোঁজা)।
- 🎤 = ফোনের অর্ডার মুখে বলা · 📷 = লিস্ট / খাতার ছবি · ⋯ = লেখা বসান (clipboard), WhatsApp ভয়েস মেসেজ, ছবি, মুখে বলা।
- বাক্স খোলার পর ভেতরে ছোট চিপ "আরও যোগ: লেখা · ছবি · ভয়েস · বলুন" — একটা অর্ডার কয়েক টুকরায় এলে (ছবি, তারপর ভয়েসে "আর Zimax") সব এক লিস্টে যোগ হয়।
- ফাইল বাছাই আর clipboard এখন খোঁজার সারিতে (ট্যাপের মধ্যেই খুলতে হয়), যা আনে তা `incoming` হয়ে PasteOrder-এ যায়।
- **ঠিক করা ২টা:** খুব দ্রুত টাইপ করে Enter দিলে আগের অবস্থা ধরে ভুল ওষুধ (তালিকার প্রথমটা) যোগ হতো → এখন Enter ঘরে যা লেখা আছে তা-ই পড়ে; পেস্ট করা লেখা dev-এ দুইবার বসত → একবার।

**ছাঁটাই (মালিক: "devil's advocate hoye decide korbe, complex kisu kora jabe na"):** একই কাজের দ্বিতীয় দরজা বাদ — বাক্সের ভেতরের "আরও যোগ" চিপ (উপরের সারি তো দেখাই যায়) আর ⋯ মেনুর ছবি / মুখে বলা (সারিতে 🎤 📷 আছে)। ⋯-এ এখন শুধু যার আইকন নেই: লেখা বসান, WhatsApp ভয়েস মেসেজ। বাক্সে বলার সময় শুধু "শুনছি… বলা শেষ হলে চাপুন"। **সিদ্ধান্ত:** অর্ডার নেওয়ার অংশে আর ফিচার নয় — আসল সাপ্লায়ার / SR ব্যবহার করে কী আটকায় দেখে তবেই বদল।

**যাচাই:** "napa 5 bx ⏎" → Napa ৫ বক্স ৳৪৮৫; "3*seclo ⏎" → Seclo ৩ বক্স; "সেকলো ২ বক্স ⏎" → Seclo ২-তে বদলাল; ভুল কিছু যোগ হয়নি। খোঁজার ঘরে Maa-র WhatsApp মেসেজ পেস্ট → বাক্স খুলল, একবারই লেখা, "মেসেজ এসেছে Maa Pharmacy থেকে"। 📷-এর ফাইল → নমুনা লেখা আগের লেখার নিচে যোগ। ফোনে (৩৭৫px) সারিতে খোঁজা + ৩টা আইকন ধরে। নতুন ট্যাবে console পরিষ্কার। ডেমো রিসেট।


## আপডেট ২০২৬-১১-২৭: অর্ডার কোথা থেকে এলো, দোকানের নিজের শব্দ, লিংকে "অর্ডার নিন", আজ অর্ডারের দিন

মালিক: "3ta fak ar #2 #3 sob koro" — যে দোকান অ্যাপে নেই, তার ফোন / WhatsApp অর্ডার রোজ সহজ করা।

- **দোকান আগে থেকে বাছা "অর্ডার নিন"** — আগেই ছিল: ফার্মেসি লিস্টের সারির বাটন, ফার্মেসির পাতার মাথা, peek। নতুন কিছু লাগেনি।
- **লিংকে খোলে:** `/supplier/orders?take=1[&shop=<outlet id>][&text=<দোকানের মেসেজ>]` — "অর্ডার নিন" নিজে খোলে; text থাকলে পেস্টের বক্স ভরা অবস্থায়, মেসেজের WhatsApp নাম / ফোন নম্বর দেখে দোকানও নিজে বাছে। একবার পড়ে URL পরিষ্কার হয় (রিফ্রেশে আবার খোলে না)। `take_order` অনুমতি ছাড়া খোলে না। পরে Android "Share → NK" এই লিংকেই আসবে।
- **অর্ডারের পাশে ছোট ট্যাগ — কোথা থেকে এলো:** অ্যাপে (দোকানের অ্যাপ) · মেসেজে (WhatsApp / SMS / লিস্টের ছবি / ভয়েস নোট) · ফোনে (ফোন রাখার পর 🎤) · নিজে নেওয়া (MR / অফিস হাতে বাছল)। `util.orderSource(po)` — পুরোনো সারি: MR নিলে "নিজে নেওয়া", নইলে "অ্যাপে"।
- **দোকানের নিজের শব্দ মনে রাখা:** মেসেজের কোনো লাইন সাপ্লায়ার হাতে বাছলে বা ঠিক করলে ("NE 10" → Napa Extra), "অর্ডারে দিন" চাপার সময় সেই দোকানের জন্য মনে থাকে; বোতামের উপরে লেখা থাকে "পরের বার নিজে চিনবে: “NE” → Napa Extra"। পরের বার লাইনটা নিজে বসে, পাশে "আগে শেখা" + "বদলান"। না-চেনা লাইনে লাইনের ভেতরেই ছোট খোঁজার ঘর ("“Xyzo” কোন ওষুধ?") — উপরে যেতে হয় না। আগে একই দোকানের শব্দ, না পেলে অন্য দোকানের। একই জেনেরিকের অন্য ব্র্যান্ড বদল শেখা হয় না (ওটা সেই অর্ডারের রাজি হওয়া, শব্দের মানে না)। নমুনা: Popular "NE" লেখে = Napa Extra।
- **আজ অর্ডারের দিন — এখনো আসেনি:** নিয়মিত দোকান (৩+ অর্ডারের দিন) যার আজ অর্ডার দেওয়ার কথা — নির্দিষ্ট বারে দেয় (৬০%+ অর্ডার একই বারে) আর আজ সেই বার, বা সাধারণ ফাঁক (দিন) পার হয়েছে — কিন্তু আজ কিছু আসেনি, আর "অর্ডার কমেছে"-তে নেই। হোমের কাজে উপরের দিকে (দোকানের অর্ডারে উত্তর আর মেসেজের পরেই), ফার্মেসি → "আজ অর্ডারের দিন" ট্যাব: প্রতি সারিতে "প্রতি শনিবার অর্ডার দেয় — আজ এখনো আসেনি" / "সাধারণত ৬ দিন পরপর দেয় — ৬ দিন হলো", কল, আর সারির বাটন "অর্ডার নিন" (ভেতরে "আগের মতো")। "অর্ডার কমেছে"-র সাথে একটাই হিসাব (`mrRoute.rhythmOf`)।
- দেখা (২০২৬-১১-২৭): হোমে Maa Pharmacy, Bismillah — ট্যাবে ২টা; লিংকে Popular-এর মেসেজ → NE = Napa Extra (আগে শেখা), Xyzo → Fexo 120 বাছলাম → শেখা হলো, মেমো দিলাম → PO-80 "মেসেজে"।
- ফাইল: `mock/slices/mrRoute.js` (rhythmOf, orderDueToday) · `mock/slices/supplierTrade.js` (sup_shopWords, sup_learnWords, sup_takeOrder source) · `portals/supplier/PasteOrder.jsx` (PickHere, আগে শেখা) · `TakeOrder.jsx` (initialText, source) · `Orders.jsx` (?take, ট্যাগ) · `Pharmacies.jsx` (today ট্যাব) · `Dashboard.jsx` (due কাজ) · `util.js` (orderSource) · `pharmacy/auto/voice.js` (parseSpoken → name)। KEY v120।

## আপডেট ২০২৬-১১-২৭ (২): "অর্ডার নিন" এখন আলাদা পেজ — আগে দোকান, খসড়া থাকে

মালিক: "pharmacy moto new page" · "order korar somoy pharmacy ageh naki osud" · "real life jeta sob theke easy setai koro"।

- **পেজ:** `/supplier/orders/new` (`NewOrder.jsx` + একই `TakeOrder.jsx` ফর্ম — ড্রয়ার মুছে ফেলা, দ্বিতীয় কপি নেই)। হোম, অর্ডার পেজ, ফার্মেসি লিস্ট / peek, ফার্মেসির পাতা, ভিজিটের লিস্ট, দোকানের চ্যাট — সবাই `useTakeOrder()` দিয়ে এখানে আসে, যা জানা আছে সাথে নিয়ে (দোকান, লাইন, মেসেজ, কে নিচ্ছে)। পাঠানো বা বাতিলের পর **যেখান থেকে এসেছিলেন সেখানে ফেরে**। ভিজিট থেকে এলে পাঠানোর পর ভিজিট "অর্ডারসহ" লেখা হয়; চ্যাট থেকে এলে সেই মেসেজগুলোতে অর্ডার নম্বর বসে।
- **আগে দোকান** (দাম, দোকানের ছাড়, "আগের মতো", একক, বাকি / সীমা, শর্ট লিস্ট — সব দোকানের উপর)। তবে বেশিরভাগ সময় দোকান আগে থেকেই বাছা থাকে। খালি খুললে একটা খোঁজার ঘর (নাম · ফোন · এলাকা, Enter = প্রথমটা) + চিপ: **আধা-নেওয়া** · **আজ অর্ডারের দিন** · **সম্প্রতি**। দোকান না বেছেও ওষুধ বাছা যায়; শুধু "দেখে পাঠান" দোকান ছাড়া চলে না ("উপরে দোকান বাছুন")। বাছার পর এক লাইন: নাম · এলাকা · বাকি · খালি · ছাড় · "দোকান বদলান" (লাইনগুলো সাথে যায়)।
- **ল্যাপটপ:** বাঁয়ে ক্যাটালগ, ডানে "এই অর্ডার" (লাইন, −/+, মোট) সবসময় চোখে। **ফোন:** একই দুই ধাপ, নিচে আটকানো বার (মেনুর উপরে)। ফোনের Back = দেখে নিন → বাছুন (`?step=review`)।
- **খসড়া:** আধা-নেওয়া অর্ডার এই ফোন / কম্পিউটারে দোকান ধরে থাকে (২ দিন) — ফোন কেটে গেল, অ্যাপ বন্ধ হলো, অন্য মেনুতে গেলেন; আবার সেই দোকান খুললে "আগের আধা-নেওয়া অর্ডার ফিরে এসেছে · নতুন করে শুরু"। পাঠালে বা "বাতিল" (লাইন থাকলে জিজ্ঞেস করে) মুছে যায়।
- **"আগের মতো" আর "এই দোকান যা নেয়" এখন পুরোনো মেমো থেকেও** (`mrRoute.historyOf`) — অ্যাপে না থাকা দোকানের ইতিহাস বেশিরভাগ মেমোতে; আগে শুধু অর্ডার দেখত, তাই Maa Pharmacy-র মতো দোকানে "আগের মতো" আসত না।
- পুরোনো লিংক `/supplier/orders?take=1&shop=&text=` নতুন পেজে চলে যায়; `?text=` একবার পড়ে URL থেকে সরে।
- দেখা: ল্যাপটপে খালি খুলে Maa বাছা → আগের মতো → ডানে Napa Extra ৬ বক্স; রিফ্রেশ → খসড়া ফিরে এলো; ফোনে Back দেখে নিন → বাছুন; ফার্মেসির পাতা (Maa) → অর্ডার নিন → মেমো → PO-81/82, ফিরল Maa-র পাতায়, খসড়া খালি; পুরোনো WhatsApp লিংক → Popular, NE = Napa Extra (আগে শেখা)।

## আপডেট ২০২৬-১১-২৮: "অর্ডার নিন" — বিক্রির POS-এর মতো

মালিক: "/pharmacy/buy-list/new … like as sale pos" → "Yes, build it"।

- **ওষুধ টাইল (কার্ড):** ছবি, নাম, কোম্পানি, স্টক, **এই দোকানের জন্য আমার দাম**/একক (বড়), দরকার হলে ব্যাজ — অফার, মেয়াদ কাছে (৯০ দিন), "এই দোকান নেয়", স্টকে নেই। চাপলে অর্ডারে যোগ; আবার চাপলে +১ (POS-এর মতো); অর্ডারে থাকলে কোণে "৬✓"। টাইলের মাপ জায়গা দেখে (ফোনে ২ কলাম, ল্যাপটপে যত ধরে)। (`SupTile`)
- **অর্ডার ডানে, মাথায় দোকান** — POS-এর কাস্টমারের জায়গায় (F4 = দোকান বদলান)। নিচে আধা-নেওয়া / পুরোনো বাকির কথা, তারপর লাইন: −/+, বক্স / পাতা (যা বিক্রি করি), লাইনের দাম, ✕ বাদ; মোট; "দেখে পাঠান (F10)"; বাতিল। (`CartLines`)
- **উপরে** খোঁজার ঘর (F2; `3*napa ⏎` / `napa 5 bx ⏎`; মেসেজ পেস্ট) + 🎤 📷 ⋯; তারপর **"আগের মতো … + সব তুলুন"** (buy-list-এর "কিনতে হবে · সব তুলুন"-এর মতো), এই দোকানের শর্ট লিস্ট, চিপ (এই দোকান যা নেয় · সব · স্টকে আছে · কোম্পানি)। ল্যাপটপে নিচে কি-লাইন: F2 · F4 · Enter · Esc · F10।
- **ফোন:** দোকান উপরে, টাইল ২ কলামে, নিচের বারে "৪টা ওষুধ · দেখুন ▴ · ৳…" — চাপলে অর্ডারের শিট (একই লাইন, −/+, একক, বাদ) আর "দেখে পাঠান"।
- সাইডবার থাকে (POS-এর মতো পুরো স্ক্রিন নয়) — সাপ্লায়ারের অফিসে এটা অনেক কাজের একটা।
- "দেখে নিন" ধাপ (দাম, ছাড়, টাকা, মেমো) আর খসড়া / ফেরা / WhatsApp / শেখা শব্দ আগের মতোই।
- দেখা (২০২৬-১১-২৮): ১০২৪ px — বাঁয়ে ২ কলাম টাইল, ডানে Maa + ৪ লাইন; F2 → `3*fexo` Enter → Fexo ৩ বক্স; F10 → দেখে নিন। ফোন — টাইল ২ কলাম, বার → শিট, মেমো → PO, খসড়া খালি।

## আপডেট ২০২৬-১১-২৮ (২): আরও সহজ — টাইলেই পরিমাণ, ফোনে ওষুধ উপরে, টাইল / লিস্ট

মালিক: "user friendly and best easy way hole koro"।

- **টাইলেই − পরিমাণ +:** অর্ডারে ওঠার পর টাইলের নিচে স্টেপার আর একক; সংখ্যায় চেপে সরাসরি "১০" লেখা যায় (দোকান "১০ বক্স" বলে — ১০ বার চাপ নয়)। প্রথম চাপ যোগ করে, তারপর টাইলের বাকি অংশে চাপলে +১।
- **ফোনে ওষুধ উপরে:** পুরোনো বাকির হলুদ বক্স ফোনে দোকানের লাইনেই লাল লেখা ("· পুরোনো বাকি ১২ দিনের"); শর্ট লিস্ট একটা চিপ ("চেয়েছিল ১টা ▾", চাপলে খোলে); আধা-নেওয়ার লাইন ছোট; ধাপের লেখা ফোনে লুকানো। প্রথম টাইল ~৬০০ px থেকে ~৪৫০ px-এ উঠেছে (৩৭৫×৮১২ ফোনে)। ল্যাপটপে বক্স আগের মতো ডানে।
- **টাইল / লিস্ট বাটন** (চিপের সারির ডানে): লিস্ট = এক লাইনে নাম · স্টক · কোম্পানি · দাম · ➕ (অর্ডারে থাকলে − পরিমাণ +, জায়গা কম হলে নিচের লাইনে)। প্রত্যেকের পছন্দ এই ফোন / কম্পিউটারে মনে থাকে (`localStorage['sup-order-layout']`, FE only)। বেশিরভাগ ওষুধের আসল ছবি নেই, তাই অফিসের বড় ক্যাটালগে লিস্ট দ্রুত।
- দেখা: ফোনে টাইলে Napa Extra → − ৪ +; লিস্টে "১০" লিখে বসলো, রিফ্রেশে লিস্টই থাকলো; সরু ফোনে স্টেপার নামের নিচে নামে।

## আপডেট ২০২৬-১১-২৮ (৩): রোজের ৪টা ফাঁক বন্ধ

মালিক: "user friendly and real life daily kaj a need hole koro"।

- **একই দোকানের দুইবার অর্ডার নয়:** দোকান বাছলে, তার অর্ডার এখনো পাঠানো না হলে (ordered / proposed) নীল লাইন: "এই দোকানের PO-80 এখনো পাঠানো হয়নি — তারিখ · কী কী" + **ওই অর্ডারে যোগ করুন** (তার লাইন + এখন বাছা লাইন, একই ওষুধ-একক হলে যোগফল) বা **আলাদা নতুন অর্ডার**।
- **পাঠানোর আগে অর্ডারে যোগ / বদলান:** অর্ডারের লিস্টে পাঠানো-না-হওয়া অর্ডারে "যোগ / বদলান" → একই পেজ, মাথায় "অর্ডার বদলান — PO-80", দোকান বদলানো যায় না, "দেখে নিন"-এ মেমো / টাকার অংশ নেই (পাঠানোর সময় হবে), বাটন "PO-80 বদলান · ৳…"। আগের লাইন `edits[]`-এ থাকে; লিস্টে "বদলানো ১ বার"। অ্যাপের দোকানে আবার "ঠিক আছে"-র অপেক্ষা। SMS নেই (দোকান নিজেই চেয়েছে)। লিংক: `/supplier/orders/new?edit=PO-80`।
- **বাকি বন্ধ দোকান:** দোকানের লাইনে লাল "বাকি বন্ধ — নগদ ছাড়া মাল নয়"। "দেখে নিন"-এ: এখনই দিলে পুরো টাকা নগদ — **MR পুরো টাকা না নিলে মেমো দিতে পারেন না**; মালিক / ম্যানেজার পারেন (সতর্কতা: "আপনার দায়িত্বে")। পরে পাঠালে: "মাল পাঠানোর সময় পুরো টাকা নগদ নিতে হবে"।
- **কবে মাল যাবে:** "দেখে নিন"-এ (পরে পাঠাব হলে) "মাল যাবে: কাল (রবিবার) · Kamrul Islam-এর রুট" — দোকানের এলাকা যে MR রুটে আছে তার পরের দিন (`mrRoute.nextRouteDay`); রুটে না থাকলে "দোকানকে নিজে বলুন"। অর্ডারে `deliverOn`, লিস্টে "যাবে ২৯/১১", অ্যাপে-না-থাকা দোকানের অর্ডার-খবরে "মাল যাবে ২৯/১১ তারিখে"।
- **যাচাই হলো (আগে বাকি ছিল):** ভিজিটের লিস্ট → অর্ডার নিন → লাইন ভরা ("লিস্ট থেকে ভরা") → পাঠানো → ভিজিটের লিস্টে ফেরা, ভিজিট "অর্ডারসহ" লেখা। চ্যাট → "দেখে অর্ডার বানান" → AI-র ৫টা লাইন → দোকানের অ্যাপে → চ্যাটে ফেরা, ৩টা মেসেজে অর্ডার নম্বর।
- দেখা: Maa — পরে পাঠাব → PO-80 "যাবে ২৯/১১"; আবার Maa → নীল লাইন → `2*seclo` + "ওই অর্ডারে যোগ" → PO-80-এ Napa + Seclo, "বদলানো ১ বার"; Popular-এ বাকি বন্ধ → মালিকের সতর্কতা (তারপর আগের মতো করা হলো)।

## ২০২৬-১১-২৮ — ChatGPT + Gemini মিলিয়ে বদল
দেখুন [backend/changes-2026-11-28.md](../backend/changes-2026-11-28.md) §FLOW-৮। এই পাতার জন্য: অর্ডার কার্ডে "দিতে পারব না — অর্ডার বাতিল" / "পরে দেব"-তে "বাকিটা দিতে পারব না" → কারণ বাছাই (`sup_cancelOrder`) → দোকানের বেল ও অর্ডারে কারণ।
