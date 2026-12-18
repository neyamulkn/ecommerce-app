# কোম্পানির হিসাব / Company accounts (distributor ↔ manufacturer depot)
**Portal:** Supplier · **Menu:** কোম্পানির হিসাব · **Routes:** `/supplier/companies` · **Who:** owner, office (accounts) · **Plan/add-on:** free · **MVP phase:** 2

## 1. What it does
Replaces the distributor's company ledger book. One card per company the distributor carries (from the profile: Beximco, Square …):
- **কোম্পানির পাওনা** = কেনা (every "গুদামের স্টক → মাল তুলুন", with "কোম্পানিকে এখন কত দিলেন") − টাকা দেওয়া ("কোম্পানিকে টাকা দিলাম": amount, DD / cheque ref, ব্যাংক / নগদ / bKash) − দাবির ক্রেডিট.
- **Claims without a list on paper:** every credit note the distributor already gave a pharmacy (accepted return, expiry claim, return challan — from the shared book or its own decisions) carries the medicine's company. Not-yet-claimed ones show on that company's card ("৩টা ফেরত/মেয়াদের ক্রেডিট দাবি করা হয়নি · ৳…") → **"Beximco-এ দাবি পাঠান"** bundles them into one claim → when the company answers: **ক্রেডিট পেলাম** (full or part amount) lowers the payable, or **বাতিল** (loss).
- Ledger rows newest first (+ কেনা, − দেওয়া, − ক্রেডিট), "সব দেখুন".
- Dashboard task "কোম্পানিতে ফেরত/মেয়াদের দাবি পাঠান" while anything is unclaimed.

## 4. Business rules
- A credit note belongs to the company of its medicine (`medicineId → company`); challans use the first line's medicine (backend: split per company).
- A note is claimed once (`sup_companyClaims.notes`); part credit is allowed, the rest is the distributor's loss.
- Paying the company never touches pharmacy books.

## 6. API (proposed)
`GET /api/v1/supplier/companies` (books) · `POST /api/v1/supplier/companies/{company}/payments` (`sup_payCompany`) · `POST /api/v1/supplier/companies/{company}/claims` (`sup_claimCompany`) · `POST /api/v1/supplier/company-claims/{id}/answer` `{ credit }` (`sup_companyAnswer`).

## 11. Prototype reference
`src/portals/supplier/Companies.jsx`; `supplierTrade.js` (`companyBook`, seeds `sup_buys` SBUY-12/13 with part payment, `sup_companyPays` CPAY-4, `sup_companyClaims`); credit notes get `medicineId` + `company` in `supplierSync.supCredit` and `business.sup_decideReturn`; seed note CN-S-07 (Beximco, ৳612).
