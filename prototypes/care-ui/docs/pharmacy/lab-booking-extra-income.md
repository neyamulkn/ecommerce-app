# ল্যাব টেস্ট বুকিং + ওষুধের বাইরে আয়
**Portal:** Pharmacy · **Menu:** ল্যাব টেস্ট বুকিং (after স্বাস্থ্য মাপা) · Dashboard card "ওষুধের বাইরে আয়" · **Routes:** `/pharmacy/lab`, `/pharmacy` · **Who:** sellers (booking); owner/managers (card) · **Plan/add-on:** every plan · **MVP phase:** 1

## 1. What it does
**Lab booking.** Patients bring prescriptions with tests to the pharmacy first and ask where and for how much. One screen: who → tests (the doctor's tests from the patient's prescriptions are already ticked) → lab (price, rating, area, home-collection fee) → at the lab / from home (60+ years default home) → day + slot → book. The patient pays the **lab** (at collection or at the lab); the pharmacy never holds that money. The lab pays the pharmacy a **fixed booking fee per completed booking** under an agreement — shown openly, never a % of the tests, never added to the patient's price. Report lands in the patient's Health Records and reaches their doctor (same booking record as the patient app).

**ওষুধের বাইরে আয়.** A dashboard card that only adds up what already happens this month: lab booking fees, পরামর্শ সেবা ফি, স্বাস্থ্য মাপা fee, home-delivery charges, doctor chamber rent. Sources the owner hasn't switched on show one quiet "বন্ধ আছে — চালু করা যায়" line. Doctor visit fees are the doctor's money and are never counted. Purpose: the owner sees in taka why the software pays for itself.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| কার টেস্ট | phone/name search or new patient (shared `WhoPicker` with স্বাস্থ্য মাপা; no walk-in — a report needs a record) | pick |
| টেস্ট | 12 common tests with price; "ডাক্তার লিখেছেন" on prescribed ones | tick |
| ল্যাব / কোথায় / কবে | 3 partner labs · ল্যাবে গিয়ে / বাসা থেকে (disabled for X-ray, ECG) · আজ/কাল/পরশু + slot | choose |
| Total card | "রোগী ল্যাবকে দেবেন" total, fasting note, "ল্যাব ফার্মেসিকে ৳X দেয় — রোগীর দাম বাড়ে না" | — |
| Done card | summary + SMS preview | পরের জন |
| সাম্প্রতিক বুকিং | counter bookings with status; demo "পরের ধাপ" | — |
| Dashboard card | total this month, earning rows (tap → source page), switched-off sources | open |

## 3. User flows
1. Abul Kashem (68) brings Dr. Mahmudul's Rx → search "Abul" → HbA1c already ticked, home collection on → Popular, কাল ৭–৯ → "বুক করুন · ৳১,৩০০" → SMS: lab, time, amount to pay the lab.
2. Lab collects → processing → ready → report appears in his Health Records; Dr. sees it on the patient page.
3. Owner opens dashboard → "ওষুধের বাইরে আয় ৳৩,২৭০" → sees lab ৳১৯০ (4 bookings), delivery ৳৮০, chamber rent ৳৩,০০০, and "স্বাস্থ্য মাপা: বন্ধ আছে".

## 4. Business rules
- Fasting tests (FBS, Lipid) → fasting note in screen and SMS.
- Home collection only when every picked test allows it; patient ≥ 60 → home pre-selected.
- Pharmacy fee per lab = `LABS.pharmacyFee` (agreement), counted for non-cancelled bookings booked by this pharmacy; settled monthly by the lab (real build: count only `ready`).
- Extra income = service lines `care_fee` + `vitals_fee` (non-voided sales), delivered orders' `deliveryCharge`, lab fees, `pc_doctorCredit` rent rows; from the 1st of the month.
- Never counted: medicine margin (shown in P&L), doctor visit fees (doctor's money), platform fees.
- Legal note: a fixed, disclosed coordination fee from an accredited lab — no referral % to anyone; lawyer review before launch.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `lab_bookings` | `id`, `patient_id`, `lab_id`, `tests json`, `home`, `address`, `date`, `slot`, `total`, `payment`, `status`, `booked_by_pharmacy_id null`, `report_id` | shared with patient app |
| `lab_partners` | `id`, `name`, `area`, `home_fee`, `rating`, `pharmacy_fee`, `agreement_id` | admin-managed |
| `lab_fee_settlements` | `lab_id`, `pharmacy_id`, `month`, `count`, `amount`, `paid_at` | monthly |
| (read only) sales service lines, orders, doctor credit | — | for the income card |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/labs?tests=` | — | labs with totals | sellers |
| POST | `/api/v1/pharmacy/lab-bookings` | `{ patient_id\|new_patient, lab_id, tests[], home, address?, date, slot }` | booking | sellers |
| GET | `/api/v1/pharmacy/lab-bookings?recent=1` | — | list | sellers |
| GET | `/api/v1/pharmacy/income/extra?month=` | — | `{ total, rows[] }` | owner/manager |

## 7. Backend responsibilities (not visible on screen)
- Lab webhook / partner portal updates status; report file → patient record; notify patient (SMS) and linked doctor.
- Monthly `lab:settle-pharmacy-fees` job → statement per pharmacy; income card reads settled + pending.
- `ExtraIncomeService` (same sources as `money.js extraIncome`) — one place for the number.
- Audit: bookings by user; fee agreement versions.

## 8. Integrations with other modules
Prescriptions (tests), Patient app Lab (same bookings; shows "Shifa Pharmacy থেকে বুক"), Health Records, Doctor patient page, SMS, স্বাস্থ্য মাপা (`WhoPicker`), Care Desk / service fee, Online orders (delivery), Doctor Network (chamber rent), Dashboard.

## 9. Edge cases
- Patient cancels → booking `cancelled`, fee not counted.
- Lab can't collect at home that day → lab reschedules; status stays `booked`.
- Same tests booked twice the same day → real build warns.

## 10. Open questions
- Lab fee amount and settlement terms per partner; lawyer review.
- Should the pharmacy also take payment at the counter for the lab (needs a "ল্যাবের টাকা" liability ledger, like doctor fees)?
- More labs per area; price differences per lab.

**Update:** labs, prices, home fee and the pharmacy booking fee now come from the facility portal (`docs/facility/facility-portal.md`, `lib/facilities.js labOptions`) — the counter shows every partner that does all picked tests, cheapest first, with verified ratings.

## 11. Prototype reference
`src/portals/pharmacy/LabBooking.jsx`, `src/portals/pharmacy/money.js` (`extraIncome`, `labFeeOf`, `drawerExpected`, `shiftRange`), `Dashboard.jsx` (`ExtraIncomeCard`, `RegisterCard` now uses `drawerExpected`), `Vitals.jsx` (exported `WhoPicker`), `src/mock/slices/patient.js` (`LABS.pharmacyFee`, seeds LB-15…17 `bookedBy: 'shifa'`), `src/mock/care.js` (ORD-493/490 delivered with charge), `patient/Lab.jsx` (shows "Shifa Pharmacy থেকে বুক"); menu + route. Store KEY v20.
