# হোমপেজ / Public landing (homepage + live medicine search)
**Portal:** Public · **Menu:** — · **Routes:** `/`, `/portals` (portal chooser) · **Who:** anyone (patients, owners, doctors, suppliers) · **Plan/add-on:** — · **MVP phase:** 1 (marketing + sign-up links), 2 (live medicine search on network stock)

## 1. What it does
The public front door, Bangla first with one-tap English. Hero with a **live medicine search** ("which nearby shop has it, at what price") using the pharmacy network's shared stock, an "আপনি কে?" switcher (রোগী / পরিবার, ফার্মেসি মালিক, ডাক্তার, পল্লী চিকিৎসক, সাপ্লায়ার / কোম্পানি) leading to role pages, then story sections: moments, a day with the network, business band, trust & safety, community teaser, FAQ, and "ফোনে অ্যাপ হিসেবে রাখুন" (PWA install). No named competitors; any figure or testimonial is labelled "নমুনা".

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Hero + `MedicineSearch` | type a medicine (Bangla/English) → top 3 nearby shops with availability per sharing level, distance (fmtKm), open now, delivery | open shop / call / patient app |
| Popular medicine chips | quick searches (POPULAR_MEDICINES) | search |
| "আপনি কে?" (WHO) | role cards with one-line promise | → `/for/:role` |
| ANSWERS | one question, two answers per role | — |
| Moments / DayStory / BusinessBand | product story (sample numbers labelled) | CTA |
| TrustSafety (TRUST) | verified badge after checks, your data stays yours, not a doctor replacement, basic phones & weak net, a real person in Bangla | — |
| CommunityTeaser | Health Community preview | → `/community` |
| HomeFaq | common questions | expand |
| Install sheet | Android Chrome "Install app", iPhone Safari "Add to Home Screen" | — |
| `/portals` | demo portal chooser (prototype) | open a portal |

## 3. User flows
1. Visitor types "নাপা" → `searchMeds` → Napa 500 → `useNearbyStock(medId, 3)` → "Shifa Pharmacy — আছে ✓ · ৮০০ মিটার · খোলা" → tap → patient find-medicine page (or call / map link).
2. Owner taps "ফার্মেসি মালিক" → `/for/pharmacy` → "শুরু করুন" → `/login`.
3. Visitor installs the PWA from the install sheet.

## 4. Business rules
- Search results respect each pharmacy's sharing level (`none` hidden, `availability` "আছে ✓", `approximate` "অনেক/অল্প আছে", `quantity` "N strip আছে") and freshness (> 120 min old → "maybe").
- Visitor location: browser geolocation with consent, else area picker (demo default Mirpur 10); never stored server-side without consent.
- Distance straight-line in the prototype (haversine); road distance optional later.
- Prices shown only as MRP from the global master (no shop's private price) unless the shop publishes prices (open).
- Offline selling is described as "শীঘ্রই" in TRUST/FAQ text — keep copy in sync with the actual release.
- SEO: server-rendered landing (Laravel Blade or prerender) with Bangla meta; hreflang bn/en.

## 5. Data (tables & key columns)
Reads `network_profiles`, `outlet_stock_summary` (shared view only), `global_medicines`, `locations`. Writes `search_events` (anonymous: query normalised, area, found bool, at) feeding "searched but not found" demand.

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/public/medicines/search?q=` | — | ranked global medicines | public, rate limited |
| GET | `/api/v1/public/nearby-stock?medicine_id=&lat=&lng=&limit=3` | — | shops with view label, km, open, delivery | public |
| GET | `/api/v1/public/plans?audience=pharmacy` | — | plan cards with prices | public |
| GET | `/api/v1/public/content/home?lang=` | — | copy blocks (optional CMS) | public |

## 7. Backend responsibilities (not visible on screen)
- `NetworkStockService::nearby()` = geo query (bounding box + haversine) over public network profiles + sharing-level projection; cache 60 s per (medicine, area cell).
- Log anonymous search events; nightly aggregation into area demand (community / supplier insights).
- Rate limit public endpoints (60/min/IP); bot protection on search.
- Service worker + manifest for install; landing assets cached.

## 8. Integrations with other modules
Pharmacy stock network & sharing settings, patient find medicine, role pages, login, community, plans (fees).

## 9. Edge cases
- No location permission → area picker.
- No shop in 10 km (`NEARBY_KM`) → "কাছে পাওয়া যায়নি — রিকোয়েস্ট রাখুন" (lost demand capture, open).

## 10. Open questions
- Should the public search show shop prices?
- CMS for landing copy or keep in code (`homeContent.js`, `content.js`)?

## 11. Prototype reference
`src/landing/Landing.jsx`, `LandingStory.jsx` (Moments, DayStory, BusinessBand, TrustSafety, CommunityTeaser, HomeFaq), `MedicineSearch.jsx` (`useNearbyStock`), `homeContent.js` (HOME_HERO, WHO, ANSWERS, MOMENTS, DAY, BUSINESS, HOME_FAQ), `content.js` (BRAND, POPULAR_MEDICINES, DEMO_AREA, NEARBY_KM, ROLES, TRUST, COMMUNITY, INSTALL, PRICE_NOTE), `parts.jsx` (LandingShell, StickyCta, useT), `Previews.jsx`, `src/PortalHome.jsx`, `network.js` (`nearbyView`), `src/lib/geo.js`.
