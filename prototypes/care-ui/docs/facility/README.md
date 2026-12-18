# Facility portal (প্রতিষ্ঠান) — lab · diagnostic · ambulance (clinic · hospital later)

One portal for every health facility. The facility TYPE decides which menus show (`src/lib/facilities.js` → `FACILITY_TYPES[type].features`), so a new type is added by listing its features — not by building a new portal.

| Type | Ready | Features |
|---|---|---|
| ল্যাব (lab) | ✅ | tests, bookings, reviews, statement |
| ডায়াগনস্টিক সেন্টার | ✅ | tests, bookings, reviews, statement |
| অ্যাম্বুলেন্স | ✅ | call, fleet, reviews |
| ক্লিনিক | শীঘ্রই | + doctor visit fees, packages |
| হাসপাতাল | শীঘ্রই | + cabin / bed estimate, packages (e.g. delivery) |

| Module | File | Route |
|---|---|---|
| Whole portal (dashboard, bookings, prices, reviews, statement, profile) + where it shows up (patient app, pharmacy counter, Find) | [facility-portal.md](facility-portal.md) | `/facility/*` |
