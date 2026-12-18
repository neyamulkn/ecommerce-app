// NKPharmix glossary — the ONE place for the words we show people.
// Rule: write what people actually SAY in Bangladeshi pharmacies & clinics (see GLOSSARY.md).
//   1) English loanwords in Bangla script (স্টক, অর্ডার, বিল, পেমেন্ট …)
//   2) Latin as-is: POS, Rx, OTP, QR, SMS, MRP, VAT, PDF, Excel, bKash, Nagad, Rocket, BMDC, DGDA, IDs, brand names
//   3) Plain everyday Bangla (বাকি, ফেরত, কেনা, বিক্রি, খরচ, লাভ, মেয়াদ, ছাড়, দাম …)
// Each entry: { bn, en, note } — `bn` is the preferred label, `note` lists words we do NOT use.
// Usage:  import { T } from '../lib/glossary';   T('stock', lang)  → 'স্টক' | 'Stock'
//         T('stock.adjust', lang) works too (dotted keys are plain keys here).

export const GLOSSARY = {
    // ---- stock
    stock: { bn: 'স্টক', en: 'Stock', note: 'not মজুদ / মজুত' },
    'stock.adjust': { bn: 'স্টক ঠিক করুন', en: 'Adjust stock', note: 'not সমন্বয়; noun: স্টক ঠিক করা' },
    'stock.movement': { bn: 'স্টকের হিসাব', en: 'Stock movements', note: 'not আসা-যাওয়া' },
    'stock.count': { bn: 'স্টক গোনা', en: 'Stock count', note: 'mismatch = গরমিল' },
    quarantine: { bn: 'বিক্রি বন্ধ', en: 'Quarantine', note: 'button: বিক্রি বন্ধ রাখুন; not আলাদা রাখা' },
    release: { bn: 'আবার বিক্রি চালু', en: 'Release', note: 'not বিক্রিযোগ্য করুন' },
    reserve: { bn: 'তুলে রাখুন', en: 'Reserve', note: 'set aside for a customer / order' },
    receive: { bn: 'মাল বুঝে নিন', en: 'Receive goods', note: 'noun: মাল বুঝে নেওয়া; not মাল গ্রহণ' },
    transfer: { bn: 'ট্রান্সফার', en: 'Transfer', note: '' },
    batch: { bn: 'ব্যাচ', en: 'Batch', note: '' },
    expiry: { bn: 'মেয়াদ', en: 'Expiry', note: '' },
    expired: { bn: 'মেয়াদ শেষ', en: 'Expired', note: 'not মেয়াদোত্তীর্ণ' },
    expiring: { bn: 'মেয়াদ শেষের পথে', en: 'Expiring soon', note: '' },
    'expiry.claim': { bn: 'মেয়াদ শেষের ক্লেইম', en: 'Expiry claim', note: '' },
    lowStock: { bn: 'কম স্টক', en: 'Low stock', note: '' },
    outOfStock: { bn: 'স্টক নেই', en: 'Out of stock', note: '' },
    value: { bn: 'দাম', en: 'Value', note: 'not মূল্য; স্টকের দাম' },
    price: { bn: 'দাম', en: 'Price', note: 'MRP stays Latin' },
    cost: { bn: 'কেনা দাম', en: 'Cost', note: '' },
    // ---- buying
    purchase: { bn: 'কেনা', en: 'Purchase', note: 'menu may say পারচেজ; not ক্রয়' },
    order: { bn: 'অর্ডার', en: 'Order', note: '' },
    'order.accept': { bn: 'অর্ডার নিন', en: 'Accept order', note: 'not গ্রহণ করুন' },
    supplier: { bn: 'সাপ্লায়ার', en: 'Supplier', note: 'not সরবরাহকারী' },
    challan: { bn: 'চালান', en: 'Challan', note: 'kept — supplier challan is common' },
    offer: { bn: 'অফার', en: 'Offer', note: '' },
    quote: { bn: 'দাম পাঠানো', en: 'Quote', note: 'not দর' },
    // ---- selling
    sale: { bn: 'বিক্রি', en: 'Sale', note: 'not বিক্রয়' },
    bill: { bn: 'বিল', en: 'Bill', note: '' },
    invoice: { bn: 'ইনভয়েস', en: 'Invoice', note: 'invoice numbers stay Latin' },
    receipt: { bn: 'রসিদ', en: 'Receipt', note: '' },
    return: { bn: 'ফেরত', en: 'Return', note: 'not রিটার্ন' },
    refund: { bn: 'টাকা ফেরত', en: 'Refund', note: 'not রিফান্ড' },
    discount: { bn: 'ছাড়', en: 'Discount', note: '' },
    customer: { bn: 'কাস্টমার', en: 'Customer', note: 'not ক্রেতা / গ্রাহক' },
    walkIn: { bn: 'সাধারণ কাস্টমার', en: 'Walk-in', note: '' },
    patient: { bn: 'রোগী', en: 'Patient', note: '' },
    // ---- money
    cash: { bn: 'ক্যাশ', en: 'Cash', note: '' },
    payment: { bn: 'পেমেন্ট', en: 'Payment', note: '' },
    pay: { bn: 'টাকা দিন', en: 'Pay', note: 'not পরিশোধ করুন' },
    collect: { bn: 'টাকা নিন', en: 'Collect', note: '' },
    paid: { bn: 'পেইড', en: 'Paid', note: 'sentence: টাকা দেওয়া হয়েছে; not পরিশোধিত' },
    partial: { bn: 'কিছু বাকি', en: 'Partly paid', note: 'not আংশিক' },
    due: { bn: 'বাকি', en: 'Due', note: 'not পাওনা (customer & supplier context)' },
    dueBook: { bn: 'বাকির খাতা', en: 'Due book', note: '' },
    credit: { bn: 'ক্রেডিট', en: 'Credit', note: 'patient credit = ফেরত টাকা থেকে' },
    expense: { bn: 'খরচ', en: 'Expense', note: '' },
    profit: { bn: 'লাভ', en: 'Profit', note: '' },
    dayClose: { bn: 'দিনশেষ', en: 'Day close', note: '' },
    fee: { bn: 'ফি', en: 'Fee', note: '' },
    plan: { bn: 'প্ল্যান', en: 'Plan', note: '' },
    // ---- care
    prescription: { bn: 'প্রেসক্রিপশন', en: 'Prescription', note: 'short: Rx; not ব্যবস্থাপত্র' },
    appointment: { bn: 'অ্যাপয়েন্টমেন্ট', en: 'Appointment', note: '' },
    followUp: { bn: 'ফলো-আপ', en: 'Follow-up', note: '' },
    videoCall: { bn: 'ভিডিও কল', en: 'Video call', note: '' },
    delivery: { bn: 'ডেলিভারি', en: 'Delivery', note: 'not বিতরণ' },
    // ---- app
    dashboard: { bn: 'ড্যাশবোর্ড', en: 'Dashboard', note: '' },
    report: { bn: 'রিপোর্ট', en: 'Report', note: '' },
    settings: { bn: 'সেটিং', en: 'Settings', note: '' },
    profile: { bn: 'প্রোফাইল', en: 'Profile', note: '' },
    staff: { bn: 'স্টাফ', en: 'Staff', note: '' },
    account: { bn: 'অ্যাকাউন্ট', en: 'Account', note: '' },
    login: { bn: 'লগইন', en: 'Log in', note: '' },
    password: { bn: 'পাসওয়ার্ড', en: 'Password', note: '' },
    register: { bn: 'রেজিস্টার', en: 'Register', note: 'not নিবন্ধন (জন্ম নিবন্ধন kept — official name)' },
    registration: { bn: 'রেজিস্ট্রেশন', en: 'Registration', note: '' },
    list: { bn: 'লিস্ট', en: 'List', note: 'not তালিকা (owner 2026-11-23)' },
    shortList: { bn: 'শর্ট লিস্ট', en: 'Short list', note: 'the আনতে হবে notebook (out / low / customer / need); not চাওয়া ওষুধ / রিকোয়েস্ট' },
    button: { bn: 'বাটন', en: 'Button', note: 'not বোতাম' },
    auto: { bn: 'অটো', en: 'Auto', note: 'label: not নিজে থেকে (fine inside a sentence)' },
    search: { bn: 'খুঁজুন', en: 'Search', note: 'not অনুসন্ধান' },
    edit: { bn: 'বদলান', en: 'Edit', note: 'or এডিট; not সম্পাদনা / পরিমার্জন' },
    save: { bn: 'সেভ করুন', en: 'Save', note: 'not সংরক্ষণ করুন' },
    send: { bn: 'পাঠান', en: 'Send', note: '' },
    cancel: { bn: 'বাতিল', en: 'Cancel', note: 'not প্রত্যাখ্যান' },
    approve: { bn: 'অনুমতি দিন', en: 'Approve', note: 'status: অনুমোদিত is fine' },
    agree: { bn: 'মেনে নিন', en: 'Accept', note: 'accept a claim / return; not গ্রহণ করুন' },
    print: { bn: 'প্রিন্ট', en: 'Print', note: '' },
    scan: { bn: 'স্ক্যান', en: 'Scan', note: '' },
    upload: { bn: 'আপলোড', en: 'Upload', note: '' },
    download: { bn: 'ডাউনলোড', en: 'Download', note: '' },
    failed: { bn: 'হয়নি', en: 'Failed', note: 'not ব্যর্থ' },
    done: { bn: 'শেষ', en: 'Done', note: 'not সম্পন্ন' },
    change: { bn: 'বদল', en: 'Change', note: 'not পরিবর্তন' },
};

/** T('due', lang) → 'বাকি' / 'Due'. Unknown keys come back as the key itself so a typo is visible, not blank. */
export function T(key, lang = 'bn') {
    const g = GLOSSARY[key];
    if (!g) return key;
    return lang === 'en' ? g.en : g.bn;
}

export default GLOSSARY;
