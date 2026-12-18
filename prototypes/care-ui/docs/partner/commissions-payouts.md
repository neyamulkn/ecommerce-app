# কমিশন ও টাকা তোলা / Commissions & payouts
**Portal:** Partner · **Menu:** কমিশন · টাকা তোলা · **Routes:** `/partner/commissions`, `/partner/payouts` · **Who:** partner (assistants see none) · **Plan/add-on:** — · **MVP phase:** 2

## 1. What it does
"আপনার আনা ফার্মেসি টাকা দিলে কমিশন": a commission row is created when an attributed pharmacy pays (pending → admin approves → paid), plus renewal bonuses. "অনুমোদিত কমিশন bKash-এ তুলুন": the partner requests a payout of the available balance to their verified bKash number; Finance verifies and sends.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Commissions KPIs | অনুমোদিত, অপেক্ষায়, হাতে পেয়েছেন | — |
| Commissions table | ফার্মেসি, প্ল্যান, তারিখ, কমিশন, অবস্থা (অ্যাডমিনের অনুমোদন বাকি / অনুমোদিত / হাতে পেয়েছেন), bonus badge | — |
| Payouts | balance, history: নম্বর, টাকা, কোথায় (bKash), status | "টাকা তোলার অনুরোধ" FormPopover (amount ≤ balance) → `ptn_requestPayout` |

## 3. User flows
1. Shapla Pharmacy pays Starter → PC-16 ৳240 pending → admin approves → balance +240.
2. Partner requests ৳480 → PO-P-… requested → Finance pays bKash, enters txn id → paid → SMS "৳480 পাঠানো হয়েছে".
3. Renewal of Bogura Health Pharmacy → bonus ৳120 (approved).

## 4. Business rules
- Commission only after a **paid** conversion (never on trial).
- Amount (owner decisions 2026-11-17) — three kinds of row (`kind`), ONE rule file `src/lib/partnerEarnings.js`:
  - `first`: **30% of the shop's first month plan payment**, once (Starter ৳500 → ৳150). Admin rule cm4.
  - `monthly`: **10% of every later monthly plan payment of that shop for its first 12 months** (৳50/month on Starter); stops when the shop stops paying. Admin rule cm5. One row per invoice (idempotent by `invoiceId`).
  - `target`: in one calendar month, 5 first payments → ৳500, 10 → ৳1,500 in all (only the missing part is added when a slab is reached).
  - Base = plan part of the invoice (`planAmount`, else `amount`); add-ons excluded. Assistants' shops pay the main partner in full (no team cut). Prototype: `partnerOnPayment()` in `mock/slices/business.js`, UI `portals/partner/IncomeCard.jsx`, public calculator `landing/role/Partner.jsx`.
- Balance = Σ(approved + paid) − Σ(payouts requested or paid); request ≤ balance; minimum payout (open, e.g. ৳200).
- Payout only to KYC-verified bKash number; KYC incomplete (agreement pending) → payouts blocked.
- Refund/chargeback of the pharmacy's payment within 30 days → commission reversed.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `partner_commissions` (= `ptn_commissions`) | id (PC-…), partner_id, lead_id, organization_id, plan, amount, kind (base/renewal_bonus), status (pending/approved/paid/reversed), at, approved_by | |
| `partner_payouts` (= `ptn_payouts`) | id (PO-P-…), partner_id, amount, method (bKash), to (masked), status (requested/paid/rejected), txn_ref, at, paid_at, by | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/partner/commissions` | — | list + totals | partner |
| GET | `/api/v1/partner/payouts` | — | list + balance | partner |
| POST | `/api/v1/partner/payouts` | `{ amount }` | payout requested | partner, KYC verified (`ptn_requestPayout`) |
| PATCH | `/api/v1/admin/partner-commissions/{id}` | `{ status }` | row | Finance |
| PATCH | `/api/v1/admin/partner-payouts/{id}` | `{ status, txn_ref }` | row | Finance |

## 7. Backend responsibilities (not visible on screen)
- Commission creation in the `SaasInvoicePaid` listener (transaction, idempotent per invoice).
- Payout request transaction with balance lock (partner row FOR UPDATE).
- `PartnerPayoutPaid` → SMS; audit approvals and payouts.

## 8. Integrations with other modules
Billing (invoices), leads, admin organizations → পার্টনার, marketplace commission rules.

## 9. Edge cases
- Two payout requests at once → second fails if balance insufficient.
- Pharmacy downgrades/cancels in month 1 → reverse? (open).

## 10. Open questions
- Final commission formula and minimum payout.

## 11. Prototype reference
`src/portals/partner/Earnings.jsx` (`Commissions`, `Payouts`), `util.js` (`payoutBalance`), `business.js` (`ptn_commissions`, `ptn_payouts`, `ptn_requestPayout`, `adm_commissionRules.cm4`).
