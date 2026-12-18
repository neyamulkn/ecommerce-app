# NKPharmix — words we use (Glossary)

Single source of truth in code: `src/lib/glossary.js` (`GLOSSARY` object + `T(key, lang)` helper).
The Laravel build should copy the same table into its `lang/bn` files — same keys, same words.

Our users are shop owners, cashiers, doctors, rural providers and patients — not tech people.
**Write the words they actually say in a Bangladeshi pharmacy or clinic**, not formal / Sanskritised Bangla.

## The three kinds of words

| Kind | Rule | Examples |
| --- | --- | --- |
| 1. English loanwords, **Bangla script** | People say them every day — write them in Bangla | স্টক, অর্ডার, বিল, ক্যাশ, রিপোর্ট, সেটিং, প্রোফাইল, লগইন, ডেলিভারি, অফার, পেমেন্ট, ইনভয়েস, কাস্টমার, সাপ্লায়ার, স্ট্রিপ, ট্যাবলেট, সিরাপ, বক্স, ড্যাশবোর্ড, প্ল্যান, রেজিস্টার, রেজিস্ট্রেশন, ট্রান্সফার, স্ক্যান, প্রিন্ট, আপলোড, ডাউনলোড, অ্যাকাউন্ট, পাসওয়ার্ড, ভিডিও কল, অ্যাপয়েন্টমেন্ট, ফলো-আপ |
| 2. Keep **Latin script** | Codes, brands, acronyms people read as Latin | POS, Rx, OTP, QR, SMS, MRP, VAT, PDF, Excel, bKash, Nagad, Rocket, BMDC, DGDA, invoice / ID numbers, medicine & brand names |
| 3. Plain **everyday Bangla** | Short native words everyone uses | বাকি, দিনশেষ, ফেরত, কেনা, বিক্রি, খরচ, লাভ, মেয়াদ, ছাড়, দাম, টাকা নিন, টাকা দিন |

Prefer: লিস্ট (not তালিকা — owner 2026-11-23: "english word banglai … jeh gula porichito"), বাটন (not বোতাম), অটো (label; not নিজে থেকে), পেজ (not পাতা for a screen — but a medicine strip stays পাতা), টাকা ফেরত (not রিফান্ড), ফেরত (not রিটার্ন).

## Tone rules

- Short sentences. One idea per line.
- Always "আপনি".
- Buttons are verbs: "সেভ করুন", "টাকা নিন", "পাঠান", "মাল বুঝে নিন", "অর্ডার নিন".
- Errors say **what happened + what to do now**: "নেট নেই — বিক্রি চলছে, নেট এলে মিলবে".
- Empty states explain the next step: "এখনো স্টক ঠিক করা হয়নি" + what to tap.
- No jargon. Numbers always through the `fmt*` / `taka` / `digits` helpers (Bangla digits).
- Status badges come from `STATUS_LABELS` in `src/ui/kit.jsx`, which reads this glossary.

## Do / don't

| Concept | Use | Don't use |
| --- | --- | --- |
| Stock | স্টক | মজুদ, মজুত |
| Adjust stock | স্টক ঠিক করুন / স্টক ঠিক করা | সমন্বয় |
| Stock movements | স্টকের হিসাব | আসা-যাওয়া |
| Stock count mismatch | গরমিল | পার্থক্য সমন্বয় |
| Quarantine | বিক্রি বন্ধ (button: বিক্রি বন্ধ রাখুন) | আলাদা রাখা |
| Release from quarantine | আবার বিক্রি চালু | বিক্রিযোগ্য করুন |
| Reserve for a customer | তুলে রাখুন | আলাদা রাখুন |
| Receive goods | মাল বুঝে নিন / মাল বুঝে নেওয়া | মাল গ্রহণ |
| Accept online order | অর্ডার নিন | গ্রহণ করুন |
| Accept claim / return | মেনে নিন | গ্রহণ করুন |
| Expired | মেয়াদ শেষ | মেয়াদোত্তীর্ণ |
| Value / price | দাম (স্টকের দাম) | মূল্য |
| Supplier | সাপ্লায়ার | সরবরাহকারী |
| Supplier challan | চালান (kept) | — |
| Customer | কাস্টমার (walk-in: সাধারণ কাস্টমার) | ক্রেতা, গ্রাহক |
| Due (customer / supplier) | বাকি | পাওনা |
| Pay | টাকা দিন | পরিশোধ করুন |
| Paid (badge) | পেইড (sentence: টাকা দেওয়া হয়েছে) | পরিশোধ, পরিশোধিত |
| Partly paid | কিছু বাকি | আংশিক |
| Refund | টাকা ফেরত | রিফান্ড |
| Return | ফেরত | রিটার্ন |
| Register / registration | রেজিস্টার / রেজিস্ট্রেশন | নিবন্ধন |
| Delivery | ডেলিভারি | বিতরণ |
| Search | খুঁজুন | অনুসন্ধান |
| Edit | বদলান / এডিট | সম্পাদনা, পরিমার্জন |
| Change | বদল | পরিবর্তন |
| Reject | বাতিল / না | প্রত্যাখ্যান |
| Approve (button) | অনুমতি দিন / ঠিক আছে | — (status "অনুমোদিত" is fine) |
| Failed | হয়নি / আটকে গেছে | ব্যর্থ |
| Done | শেষ | সম্পন্ন |
| Storage | কীভাবে রাখবেন | সংরক্ষণ |
| Prescription | প্রেসক্রিপশন (short: Rx) | ব্যবস্থাপত্র |
| Settings | সেটিং | — |
| Day close | দিনশেষ | — |
| Cash / count difference | গরমিল | পার্থক্য |
| Business net worth | ব্যবসার মোট ভ্যালু | মূল্য |
| Accept a booking | বুকিং নিন | গ্রহণ করুন |
| Accept a proposal / agreement | মেনে নিন | গ্রহণ করুন |
| Partly (arrived / missing) | কিছু এসেছে / কিছু ওষুধ নেই | আংশিক |
| Doctor / nurse registration | রেজিস্ট্রেশন (BMDC রেজিস্ট্রেশন) | নিবন্ধন (except "জন্ম নিবন্ধন") |

**Rule (owner 2026-11-23): every title, label, button, tab and badge on every page uses these standard names.** New text is checked against the "Don't use" column before it is saved.

Deliberately kept: **চালান** (supplier challan), **জন্ম নিবন্ধন** (official document name),
**পাওনা** where it means a doctor's/partner's earnings ("আপনার পাওনা") or the accounting phrase "পাওনা-দেনা",
**ধ্বংস** (DGDA destruction register), clinical **মূল্যায়ন** (assessment) in doctor/provider forms.

## Checking

Scan for discouraged words before a release (prototype): a Node script that walks `src/**/*.{js,jsx}`
and lists every occurrence of the "Don't use" column. Fix each by meaning — never blind-replace.
