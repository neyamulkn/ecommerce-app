// Report photo → values ("AI পড়ছে…"). Prototype: a demo reader that knows the common Bangladeshi lab panels and returns
// realistic sample numbers; the patient then checks them against the photo ("ঠিক আছে") and can fix a wrong one.
// Real build: POST /patients/{id}/reports (photo/PDF) → vision model + OCR → { test, date, lab, values[{k,v,unit,ref,lo,hi}],
// confidence } — low-confidence lines come back marked; nothing counts as "checked" until the patient (or the lab feed) confirms.

/** Ready names for the upload form — one tap instead of typing (non-tech users). */
export const COMMON_TESTS = ['CBC', 'সুগার (FBS)', 'HbA1c', 'Lipid Profile', 'Creatinine', 'TSH', 'X-ray', 'আল্ট্রাসনো', 'ECG'];
/** Image tests: no numbers to read — the doctor reads the radiologist's written report (photo); the film only when they ask. */
export const isImaging = (name) => /x-?ray|এক্স-?রে|আল্ট্রা|ultra|usg|ecg|ইসিজি|\bct\b|mri|echo/i.test(String(name || ''));

const PANELS = [
    { re: /cbc|blood count|রক্ত/i, name: 'CBC (Complete Blood Count)', values: [['Hemoglobin', 11.6, 'g/dL', 12, 15.5], ['WBC', 8.1, '×10⁹/L', 4, 11], ['Platelet', 240, '×10⁹/L', 150, 450], ['ESR', 18, 'mm/1st hr', 0, 20]] },
    { re: /hba1c|a1c/i, name: 'HbA1c', values: [['HbA1c', 7.1, '%', null, 6.5]] },
    { re: /fbs|rbs|sugar|সুগার|glucose/i, name: 'Blood Sugar (FBS)', values: [['FBS', 6.8, 'mmol/L', 3.9, 6.1]] },
    { re: /lipid|cholesterol|কোলেস্টেরল/i, name: 'Lipid Profile', values: [['Total Cholesterol', 198, 'mg/dL', null, 200], ['LDL', 112, 'mg/dL', null, 100], ['HDL', 46, 'mg/dL', 40, null], ['Triglyceride', 152, 'mg/dL', null, 150]] },
    { re: /creatinine|kidney|কিডনি/i, name: 'Serum Creatinine', values: [['Creatinine', 1.1, 'mg/dL', 0.6, 1.2]] },
    { re: /tsh|thyroid|থাইরয়েড/i, name: 'TSH', values: [['TSH', 3.2, 'mIU/L', 0.4, 4.5]] },
];

const refText = (lo, hi) => (lo != null && hi != null ? `${lo}–${hi}` : hi != null ? `< ${hi}` : `> ${lo}`);
/** low / high / ok from the range the lab printed (lo / hi kept on the value so a fixed number re-flags itself). */
export const flagOf = (v, lo, hi) => (lo != null && v < lo ? 'low' : hi != null && v > hi ? 'high' : 'ok');

/** The demo "AI read". Unknown test → no values (the photo is kept; the patient or doctor can still see it). */
export function readReport(name) {
    const p = PANELS.find((x) => x.re.test(String(name || '')));
    if (!p) return { name, values: [] };
    return { name: p.name, values: p.values.map(([k, v, unit, lo, hi]) => ({ k, v, unit, lo, hi, ref: refText(lo, hi), flag: flagOf(v, lo, hi) })) };
}
