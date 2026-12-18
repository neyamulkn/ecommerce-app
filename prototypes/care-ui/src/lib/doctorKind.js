// What kind of doctor — the same answer on every page (owner 2026-11-18: "doctor type wise doctor details change hote
// pare patient portal or other pages a"). Types: MBBS (physician / specialist), dentist (BDS), rural provider.
//   bn       — the short label patients see ("দন্ত চিকিৎসক (BDS)")
//   reg      — how the registration reads (BM&DC for doctors and dentists, the certificate for rural providers)
//   public   — shown in the patient's doctor search (rural providers are not: they write পরামর্শপত্র, refer to doctors)
//   priced   — has a treatment price list (dentist)
// Display only (computed per call, never saved): `bn` / `label` / `reg` / `paper` follow the app language; `en` is always English.

import { lx } from './format';

const kind = (key, bn, en, rest) => ({ key, bn: lx(bn, en), en, label: lx(bn, en), ...rest });

export function doctorKind(d = {}) {
    const rx = lx('প্রেসক্রিপশন', 'Prescription');
    if (d.type === 'provider' || d.dtype === 'rural') return kind('rural', 'পল্লী চিকিৎসক', 'Rural provider', { reg: d.bmdc ? lx(`সার্টিফিকেট ${d.bmdc}`, `Certificate ${d.bmdc}`) : lx('পল্লী চিকিৎসক সার্টিফিকেট', 'Rural provider certificate'), public: false, paper: lx('পরামর্শপত্র', 'Advice slip') });
    if (d.dtype === 'dental' || /dental/i.test(d.specialty || '')) return kind('dental', 'দন্ত চিকিৎসক (BDS)', 'Dentist (BDS)', { reg: lx(`BM&DC (ডেন্টাল) ${d.bmdc || ''}`, `BM&DC (Dental) ${d.bmdc || ''}`).trim(), public: true, priced: true, paper: rx });
    if (d.type === 'specialist') return kind('specialist', 'বিশেষজ্ঞ ডাক্তার', 'Specialist doctor', { reg: `BMDC ${d.bmdc || ''}`.trim(), public: true, paper: rx });
    return kind('mbbs', 'MBBS ডাক্তার', 'MBBS doctor', { reg: `BMDC ${d.bmdc || ''}`.trim(), public: true, paper: rx });
}
