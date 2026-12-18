# বাড়িতে রোগী দেখা — rural provider home visit
**Portal:** Doctor (provider accounts only) · **Menu:** বাড়িতে রোগী দেখা · **Route:** `/doctor/visit` · **Who:** পল্লী চিকিৎসক · **MVP phase:** 2

## 1. What it does
One simple page for a provider at the patient's home, one step at a time: ১ কে রোগী (search / new) → ২ কী সমস্যা (chips or own words) → ৩ মাপ + ছবি (only what was measured; each reading coloured like স্বাস্থ্য মাপা) → ৪ ছোট প্রশ্ন (same red-flag questions as the pharmacy and the patient app; a thermometer reading answers the temperature question) → ৫ AI যা বলছে. The result shows ONE big button for the right path and the other two as small links (the provider decides):
- 🟢 **নিজে সামলান — পরামর্শপত্র** (opens the recommendation slip with the case; OTC / first-aid only)
- 🟠 **অনলাইনে বড় ডাক্তার (বিভাগ)** (opens বিশেষজ্ঞ with the case → book / request; then the shared call room with "তথ্য চাই")
- 🔴 **হাসপাতালে পাঠান** + ৯৯৯ + অ্যাম্বুলেন্স + nearest hospitals (case saved as referral)
Readings can raise the level (e.g. BP 150/95 → 🟠 even if all answers were "না"; BP 185/112 → 🔴).

## 4. Business rules
- Prescription-only medicines are blocked for providers in the slip ("MBBS ডাক্তার দেখান") — enforced in RxBuilder `addMed`.
- AI shows possible causes ("সম্ভাব্য কারণ — নিশ্চিত নয়") for the provider only; never a final diagnosis.
- The case is saved once (first action) with complaint, answers, reasons, vitals, photos, specialty route, AI summary (notes if readings raised the level).

## 11. Prototype reference
`src/portals/doctor/HomeVisit.jsx`, `src/ui/VitalsInputs.jsx` (`blankReading`), `doctor/routes.jsx` (provider menu + route), `doctor/RxBuilder.jsx` (Rx-only block), reuses `pharmacy/Vitals.jsx WhoPicker`, `lib/careEngine` (provider mode), `lib/vitals` (rateReading, vitalsForCase), `lib/aiSearch rankHospitals`, `doctor/common AiPanel`.

## Related: patient "মাপা নেই?"
- New AI cases (chat or step form) automatically include the patient's latest pharmacy reading from the last 7 days (`lib/vitals recentReading`).
- The result card suggests the readings that would help (জ্বর for fever, প্রেশার for 40+/high BP, সুগার for diabetes — `missingReadings`) with "কাছের ফার্মেসি"; booking is never blocked; the doctor can still ask later with "তথ্য চাই".
