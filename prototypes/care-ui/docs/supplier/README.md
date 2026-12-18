# Supplier portal (সাপ্লায়ার / ডিস্ট্রিবিউটর)
Route prefix `/supplier` · shell title "Supplier Portal" · demo tenant **Rahman Medicine Distribution** (supplier id 1, code SUP-000124, Pallabi/Mirpur) · user Mokhlesur Rahman · **mobile-first** (MRs in the field). Bottom nav: হোম · দাম চেয়েছে · অর্ডার · ফার্মেসি + আরও.

> **মেনুর নাম বদল (২০২৬-১১-২৬, মালিক: "confuse hoye jasse kothai ki korbo"):** চারটা লাইন "ফার্মেসি…" দিয়ে শুরু হতো বলে একই রকম লাগত। এখন কাজের নামে; শব্দ **"ফার্মেসি"** (মালিক: "ফার্মেসি name hobe dokan na"); পাতার শিরোনাম = মেনুর নাম। পুরোনো ডকে আগের নাম থাকলে এভাবে পড়ুন:
> | আগে | এখন | কী কাজ |
> |---|---|---|
> | ফার্মেসির চাহিদা | **দাম চেয়েছে — অফার দিন** | দোকান দাম জানতে চেয়েছে, অর্ডার এখনো হয়নি (সরাসরি অর্ডার → "ফার্মেসির অর্ডার ও দরদাম") |
> | দোকানের অর্ডার ও দরদাম | **ফার্মেসির অর্ডার ও দরদাম** | ফার্মেসি সরাসরি অর্ডার / দরদাম পাঠিয়েছে |
> | ফার্মেসি ও মাঠ (গ্রুপ) | **ফার্মেসি ও মাঠ** (একই) | |
> | আমার ফার্মেসি | **আমার ফার্মেসিগুলো** | যাদের মাল দেন — খাতা, সীমা, দাওয়াত |
> | ফার্মেসি খুঁজুন | **নতুন ফার্মেসি খুঁজুন** | নতুন কাস্টমার |
> | ফার্মেসির বাকি | **কার কাছে কত বাকি** | হিসাব-এর প্রথম লাইন |
> | নিচের বার: চাহিদা · ফার্মেসি | **দাম চেয়েছে · ফার্মেসি** | |
> সাথে: "হিসাব" = টাকা (বাকি, আদায়, ইনভয়েস, স্টেটমেন্ট, খাতা), "রিপোর্ট" = কেনা-বেচার হিসাব, লাভ-খরচ।

A supplier is a **tenant** (`organizations.type = supplier`). It sees only its own book: the pharmacies it serves (connected, on platform, unclaimed, invited), requests addressed to it or open in its zones, its offers, POs, invoices, collections, statements, returns/claims, deals, MRP feed, team and visits. It never sees a pharmacy's stock, cost or other suppliers' rates. Pharmacy-side counterparts: `pharmacy/suppliers.md`, `pharmacy/purchase-orders-grn.md`, `pharmacy/purchase-returns.md`, `pharmacy/expiry-claims.md`, `pharmacy/requests-lost-demand.md`.

## Roles
| Role | Can do |
|---|---|
| Owner | everything, claim profile, settings, team, credit terms |
| Office / Finance | invoices, collections, statements, returns decisions |
| Zone Manager | team, visits, demand, deals for their zone |
| MR / Sales Rep | demand feed, offers, visit log, collection entry (by = MR), pharmacy book (own territory) |
| Delivery | dispatch confirm (phase 2+) |

## Menu → modules
| Menu (bn / en) | Route | Doc | Phase |
|---|---|---|---|
| ড্যাশবোর্ড | `/supplier` | [dashboard.md](dashboard.md) | 2 |
| চাহিদা / Demand Feed | `/supplier/demand` | [demand-feed.md](demand-feed.md) | 2 |
| অফার / Offers | `/supplier/offers` | [offers.md](offers.md) | 2 |
| অর্ডার (নতুন / চলমান · পাঠানো · পৌঁছেছে · কম/ভাঙা দাবি · ফেরত) | `/supplier/orders?tab=` | [orders-deliveries.md](orders-deliveries.md) | 2 |
| ফার্মেসি / Pharmacies | `/supplier/pharmacies` | [pharmacies.md](pharmacies.md) | 2 |
| ফার্মেসি খুঁজুন + যুক্ত হতে চায় / Find pharmacies | `/supplier/find-pharmacies` | [find-pharmacies.md](find-pharmacies.md) | 2 |
| ক্যাটালগ / Product Catalog | `/supplier/catalog` | [catalog.md](catalog.md) | 2 |
| অফার ও দাম (হট ডিল / স্কিম · MRP বদলের খবর) | `/supplier/deals?tab=` | [deals-mrp.md](deals-mrp.md) | 2 |
| হিসাব (ইনভয়েস · টাকা আদায় · ফার্মেসির বাকি · খাতা · স্টেটমেন্ট) | `/supplier/finance?tab=` | [finance.md](finance.md) | 2 |
| এলাকা / Service Areas | `/supplier/areas` | [service-areas.md](service-areas.md) | 2 |
| টিম ও ভিজিট / Team & Visits | `/supplier/team` | [team-visits.md](team-visits.md) | 2 |
| চাহিদার বিশ্লেষণ / Demand Insights (Pro) | `/supplier/insights` | [insights.md](insights.md) | 3 |
| সেটিংস / Settings | `/supplier/settings` | [settings.md](settings.md) | 2 |
| হেলথ কমিউনিটি | `/community?as=sup` | [../community/](../community/) | 3 |

## Shared backend notes
- API group `/api/v1/supplier/*`, middleware `auth`, `tenant:supplier`.
- Supplier ↔ pharmacy link table `supplier_pharmacy_links` (= `supplierOutletBook`): one row per pharmacy in the supplier's book with status `unclaimed | invited | on_platform | requested | connected`, outstanding, credit terms; when connected it points at the pharmacy organization id and the pharmacy's local supplier row (`suppliers.central_supplier_id`).
- Money documents (invoices, collections, credit notes, statements) are **two-sided**: both parties see the same rows; the pharmacy confirms or disputes.
