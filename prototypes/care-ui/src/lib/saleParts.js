// One bill, three separate money parts (patient pays once, the books stay apart):
//   medicine     — the pharmacy's sale: profit, VAT, discount, loyalty live here
//   ownService   — the pharmacy's own fees (পরামর্শ সেবা ফি, স্বাস্থ্য মাপা …): pharmacy income, not medicine sales
//   doctorFee    — doctor visit fee taken at the counter: the DOCTOR's money held by the shop (paid out per agreement),
//                  never sales, never income, no discount / VAT / points
// Every screen that shows "বিক্রি", "লাভ" or "টাকা পেয়েছি" reads these instead of sale.total.
// Real build: sale_service_lines(kind) + a "doctor payable" liability ledger; reports use the same split server-side.

const sum = (list) => list.reduce((a, v) => a + (Number(v.amount) || 0), 0);

export const doctorFeeOf = (s) => sum((s?.services || []).filter((v) => v.kind === 'visit_fee'));
// 'adhoc' = a medicine sold from POS "তবু বিক্রি করুন" (not in the shop list yet) — it is a medicine sale, not a service
export const ownServiceOf = (s) => sum((s?.services || []).filter((v) => v.kind !== 'visit_fee' && v.kind !== 'adhoc'));
export const medicineOf = (s) => Math.max(0, (s?.total || 0) - doctorFeeOf(s) - ownServiceOf(s));
/** What the pharmacy itself earned on this bill (medicine + its own service fees) — no doctor money. */
export const pharmacyTotalOf = (s) => Math.max(0, (s?.total || 0) - doctorFeeOf(s));
/** Money the pharmacy collected for itself (doctor fee is assumed paid first — it is never sold on due). */
export const pharmacyPaidOf = (s) => Math.max(0, (s?.paid || 0) - doctorFeeOf(s));
