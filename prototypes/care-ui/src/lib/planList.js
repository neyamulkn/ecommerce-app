// Every portal's plans as ONE editable list (owner 2026-11-17: "2, 3, 4 joto icche plan" — add / edit / reorder / remove
// from Admin → ফি ও প্ল্যান → প্ল্যান ও মেনু). The ORDER is the size: a plan gets everything of the plans before it.
//
//   plan_list { [portal]: [{ id, name, tag, limits, lines: [], auto, popular, button, users?, perUser?, connectPerMonth? }] }
//   price / SMS stay in adm_fees (prices[`${portal}_${id}`], smsIncluded[…]) so the fee log keeps "কে, কখন, কী বদলেছে"
//   menus / free AI refer to plan ids (plan_menus, sup_planFeatures, use_free) — a new plan starts like the one below it
// Removing a plan: its users move to a plan Admin picks; nobody's data is touched.
// Real build: portal_plans (portal, plan_key, sort, name, tag, limits_text, lines json, popular, button_text, …).

export const PLAN_PORTALS = {
    pharmacy: { bn: 'ফার্মেসি', sms: true, seats: true }, // seats: how many people (owner too) may sign in
    doctor: { bn: 'ডাক্তার', sms: true },
    provider: { bn: 'পল্লী চিকিৎসক', sms: true },
    supplier: { bn: 'সাপ্লায়ার', sms: false, team: true },
    patient: { bn: 'রোগী', sms: false, family: true }, // family: how many family members one account may add
};

export const DEFAULT_PLAN_LIST = {
    pharmacy: [
        // limits = নমুনা (sample) — Admin → ফি ও প্ল্যান changes them; the real build reads portal_plans
        { id: 'starter', name: 'Starter', tag: 'ছোট দোকানের জন্য', limits: '১টা দোকান · ২ জন লগইন · বিক্রি সীমাহীন', lines: [], auto: true, users: 2, outlets: 1 },
        { id: 'pro', name: 'Pro', tag: 'বাড়তে থাকা দোকানের জন্য', limits: '১টা দোকান · ৮ জন লগইন · অটো অর্ডার ও বাকির SMS', lines: [], auto: true, popular: true, users: 8, outlets: 1 },
        { id: 'enterprise', name: 'Enterprise', tag: 'কয়েকটা আউটলেট আর গুদাম', limits: '৫টা আউটলেট + গুদাম · ২০ জন লগইন', lines: [], auto: true, users: 20, outlets: 5 }, // outlets / users empty = no limit
    ],
    doctor: [
        // chambers: physical chambers allowed (null = any number) — নমুনা: free 1, pro any
        { id: 'free', name: 'ফ্রি', tag: 'ফ্রিতে শুরু করুন', limits: '১টা চেম্বার · সিরিয়াল ও প্রেসক্রিপশন', lines: [], auto: true, chambers: 1 },
        { id: 'pro', name: 'ডাক্তার প্রো', tag: 'অনলাইন রোগী, বেশি আয়', limits: 'যতগুলো চেম্বার · অনলাইন রোগী · সহকারী', lines: [], auto: true, popular: true, chambers: null },
    ],
    provider: [
        { id: 'free', name: 'ফ্রি', tag: 'ফ্রিতে শুরু করুন', limits: 'পরামর্শপত্র · বড় ডাক্তারের কাছে পাঠানো', lines: [], auto: true },
        { id: 'plus', name: 'প্রোভাইডার প্লাস', tag: 'রেফার করলে কোনো ফি নেই', limits: 'রেফারে ফি নেই · বাড়িতে রোগী দেখা', lines: [], auto: true, popular: true },
    ],
    supplier: [
        { id: 'starter', name: 'স্টার্টার', tag: 'এক জন সাপ্লায়ার', lines: ['একজন — ফার্মেসির সাথে অর্ডার, মেমো, বাকি, টাকা, স্টক', 'অফার / কোটেশন আর কোম্পানির হিসাব'], auto: true, users: 1, perUser: 0, connectPerMonth: 20 },
        { id: 'business', name: 'বিজনেস', tag: 'টিম আছে — MR, ডেলিভারি', lines: ['টিম — স্টাফ ও অনুমতি, MR-ডেলিভারি, গুদাম, পুরো হিসাব, লাভ-লোকসান'], auto: true, popular: true, users: 5, perUser: 150, connectPerMonth: 100 },
        { id: 'pro', name: 'প্রো', tag: 'কয়েক জেলা জুড়ে', lines: ['কয়েক জেলা / শাখা, চাহিদার বিশ্লেষণ, AI, বেশি খোঁজ ও অফার'], auto: true, users: 20, perUser: 120, connectPerMonth: 0 },
    ],
    patient: [
        { id: 'free', name: 'Free', tag: 'সবার জন্য', lines: ['ডিজিটাল Rx ও রিমাইন্ডার', 'ওষুধ খোঁজা ও অর্ডার', 'পরিবারের ১ জন যোগ'], auto: true, family: 1 },
        { id: 'plus', name: 'Plus', tag: 'নিয়মিত ডাক্তার দেখান যাঁরা', lines: ['রিপোর্টের AI ব্যাখ্যা', 'SMS / WhatsApp রিমাইন্ডার'], auto: true, popular: true },
        { id: 'care', name: 'Care', tag: 'পুরো পরিবার একসাথে', lines: ['Caregiver alert — ওষুধ বাদ পড়লে পরিবার জানে'], auto: true, family: 5 },
    ],
};

/** A portal's plans, smallest first. */
export const planListOf = (st, portal) => st?.plan_list?.[portal] || DEFAULT_PLAN_LIST[portal] || [];
export const planIdsOf = (st, portal) => planListOf(st, portal).map((p) => p.id);
/** 0 = smallest. An unknown id counts as the smallest plan. */
export const planRankOf = (st, portal, id) => Math.max(0, planIdsOf(st, portal).indexOf(id));
export const planOf = (st, portal, id) => planListOf(st, portal).find((p) => p.id === id);
/** adm_fees key of a plan's price / SMS. */
export const feeKey = (portal, id) => `${portal}_${id}`;

/** Who is on each plan now (live demo accounts) — removing a plan needs them moved first. */
export function usersOnPlan(st, portal, id) {
    if (portal === 'pharmacy') return (st.stk_plan?.current || 'starter') === id ? 1 : 0;
    if (portal === 'supplier') return (st.sup_package || 'business') === id ? 1 : 0;
    if (portal === 'patient') return (st.pat_membership || 'free') === id ? 1 : 0;
    const type = portal === 'provider' ? 'provider' : null;
    return (st.doctors || []).filter((d) => (type ? d.type === type : d.type !== 'provider') && (st.doc_plans?.[d.id] || 'free') === id).length;
}
