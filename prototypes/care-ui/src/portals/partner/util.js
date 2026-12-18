// Partner-portal constants and selectors.

export const STEPS = [
    { value: 'discovered', label: 'খুঁজে পেয়েছি', en: 'Discovered' },
    { value: 'contacted', label: 'কথা হয়েছে', en: 'Contacted' },
    { value: 'demo', label: 'ডেমো দেখানো', en: 'Demo' },
    { value: 'trial', label: 'ট্রায়ালে', en: 'Trial' },
    { value: 'paid', label: 'টাকা দিয়েছে', en: 'Paid' },
];

export const STEP_TONE = { discovered: 'slate', contacted: 'blue', demo: 'violet', trial: 'amber', paid: 'green' };

/** StatusBadge map for lead stages (Bangla first). */
export const STEP_STATUS = Object.fromEntries(STEPS.map((s) => [s.value, { bn: s.label, en: s.en, tone: STEP_TONE[s.value] }]));

/** Pharmacy setup checklist — in order; the first unticked one is "পরের ধাপ". */
export const ONBOARDING = { catalog: 'ওষুধের লিস্ট সাজানো', stock: 'শুরুর স্টক তোলা', staff: 'কর্মী যোগ করা', firstSale: 'প্রথম বিক্রি করা' };
export const ONBOARDING_HINT = {
    catalog: 'দোকানের ওষুধগুলো লিস্ট থেকে বেছে নিতে সাহায্য করুন — ১০ মিনিট।',
    stock: 'তাকে যা আছে তার সংখ্যা তুলে দিন — বারকোড বা ছবি দিয়েও হয়।',
    staff: 'যারা বিক্রি করে তাদের মোবাইল নম্বর দিয়ে যোগ করুন।',
    firstSale: 'সামনে দাঁড়িয়ে একটা আসল বিক্রি করিয়ে দিন — এরপর তারা নিজেরাই পারবে।',
};

const thisMonth = (iso) => iso && new Date(iso).getMonth() === new Date().getMonth() && new Date(iso).getFullYear() === new Date().getFullYear();
export { thisMonth };

/** Earned = approved + paid commissions; balance = earned − payouts (requested or paid). */
export function payoutBalance(s) {
    const earned = s.ptn_commissions.filter((c) => c.status !== 'pending').reduce((a, c) => a + c.amount, 0);
    const out = s.ptn_payouts.reduce((a, p) => a + p.amount, 0);
    return Math.max(0, earned - out);
}
