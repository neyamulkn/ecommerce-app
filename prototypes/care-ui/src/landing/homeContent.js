// Owner: Agent H. Copy for the public homepage (/). Every text is a [bangla, english] pair → t(pair).
// No named rivals anywhere: generic search is described as "সাধারণ খোঁজ", never by company.
// Anything that looks like a figure or a testimonial is labelled "নমুনা" where it is rendered.

export const HOME_HERO = {
    place: ['মিরপুর ১০, ঢাকা', 'Mirpur 10, Dhaka'],
    titleA: ['ওষুধের জন্য আর দোকানে দোকানে', 'No more walking shop to shop'],
    titleB: ['ঘুরবেন না', 'for a medicine'],
    sub: [
        'কাছের কোন ফার্মেসিতে ওষুধটা আছে, দাম কত, কত দূরে — বাসা থেকে বেরোনোর আগেই জেনে নিন। সাথে ডাক্তারের সিরিয়াল, জরুরি রক্ত আর পরিবারের সবার ওষুধের হিসাব।',
        'Which nearby pharmacy has it, the price and the distance — know before you leave home. Plus doctor serials, urgent blood and the whole family’s medicines.',
    ],
    tryIt: ['লিখে দেখুন — এটা আসল ডেমো', 'Try it — this is a working demo'],
    also: ['অথবা', 'or'],
    ticker: ['এখন মিরপুরে খোঁজা হচ্ছে', 'Being searched in Mirpur now'],
};

/** Hero secondary actions — plain links, not pills. */
export const HERO_LINKS = [
    { label: ['ডাক্তার খুঁজুন', 'Find a doctor'], to: '/patient/doctors?tab=find' },
    { label: ['রক্ত দরকার', 'Need blood'], to: '/community/blood' },
    { label: ['স্বাস্থ্য প্রশ্ন', 'Ask a health question'], to: '/community/qa' },
];

/** "আপনি কে?" switcher. `tour` → ?tour=<id>; `for` → /for/:role. */
export const WHO = {
    title: ['আপনি কে?', 'Who are you?'],
    sub: ['একটা বাছুন — আপনার রোজকার ঝামেলাগুলো আর এখানে কী সমাধান আছে, দেখুন।', 'Pick one — see your everyday problems and what this site does about them.'],
    roles: [
        {
            key: 'patient', tour: 'patient',
            tab: ['রোগী ও পরিবার', 'Patient & family'],
            line: ['পরিবারের সবার ওষুধ, ডাক্তার আর রিপোর্ট — এক জায়গায়, ফ্রি।', 'The whole family’s medicines, doctors and reports — in one place, free.'],
            note: ['ওষুধ শেষের ৩ দিন আগেই জানায়', 'Warns 3 days before it runs out'],
            cta: ['রোগী ও পরিবারের জন্য দেখুন', 'See what’s in it for families'],
            problems: [
                { said: ['“মায়ের প্রেশারের ওষুধ শেষ, তিনটা দোকান ঘুরেও পাইনি।”', '“Mum’s BP medicine ran out and three shops didn’t have it.”'], fix: ['বের হওয়ার আগেই দেখুন কাছের কোন দোকানে আছে, দাম কত — রিজার্ভ করে রাখুন।', 'See which nearby shop has it and the price before you leave — and reserve it.'] },
                { said: ['“বাবা গ্রামে থাকেন। ওষুধ খেলেন কিনা, রোজ ফোন করে জানতে হয়।”', '“Dad lives in the village. I call every day to check he took his medicine.”'], fix: ['ডোজের সময় বাবার ফোনে রিমাইন্ডার; খেলে আপনার ফোনেও টিক পড়ে।', 'Dad gets a dose reminder; when he takes it, you see a tick too.'] },
                { said: ['“পুরনো প্রেসক্রিপশন আর রিপোর্ট দরকারের সময় খুঁজে পাই না।”', '“I can never find the old prescription or report when it matters.”'], fix: ['সবার Rx আর রিপোর্ট ফোনে, সহজ বাংলায় — কখন, কীভাবে, কত দিন।', 'Everyone’s Rx and reports on your phone, in plain Bangla — when, how, how long.'] },
            ],
        },
        {
            key: 'pharmacy', tour: 'owner',
            tab: ['ফার্মেসি', 'Pharmacy'],
            line: ['বিক্রি, স্টক, মেয়াদ আর বাকি — এক ফোনে। খাতা লাগবে না।', 'Sales, stock, expiry and dues — on one phone. No khata.'],
            note: ['আজকের আসল লাভ — কেনা দাম ধরে', 'Today’s real profit — cost included'],
            cta: ['ফার্মেসির জন্য দেখুন', 'See it for pharmacies'],
            problems: [
                { said: ['“সারাদিন বিক্রি হয়, কিন্তু মাস শেষে আসল লাভ কত — বুঝি না।”', '“We sell all day, but I can’t tell the real profit at month end.”'], fix: ['প্রতিটা বিক্রিতে কেনা দাম ধরে আজকের লাভ — দোকান বন্ধের আগেই ফোনে।', 'Each sale counts its cost, so today’s profit is on your phone before closing.'] },
                { said: ['“মেয়াদ পেরিয়ে প্রতি মাসে হাজার টাকার ওষুধ ফেলে দিতে হয়।”', '“Every month I throw away thousands in expired medicine.”'], fix: ['মেয়াদ শেষের ৯০ দিন আগে সতর্কতা, আগে-মেয়াদ-আগে-বিক্রি, সাপ্লায়ারকে ফেরতের ক্লেইম।', 'Alerts 90 days ahead, first-expiry-first-out, and return claims to the supplier.'] },
                { said: ['“বাকির খাতা বাড়ছেই, আর ওষুধ না পেয়ে কাস্টমার পাশের দোকানে চলে যায়।”', '“Dues keep growing, and customers walk next door when we’re out.”'], fix: ['বাকির ভদ্র SMS রিমাইন্ডার; ওষুধ না থাকলে কাছের দোকান থেকে আনান বা আজই অর্ডার।', 'Polite SMS reminders for dues; if out of stock, borrow nearby or order today.'] },
            ],
        },
        {
            key: 'doctor', tour: 'doctor', alt: 'rural',
            tab: ['ডাক্তার', 'Doctor'],
            altTab: ['পল্লী চিকিৎসক', 'Rural provider'],
            line: ['১ মিনিটে পরিষ্কার প্রেসক্রিপশন, আর রোগী ফলো-আপে ফেরে।', 'A clear prescription in a minute — and patients come back.'],
            altLine: ['কঠিন রোগীতে আর একা নন — গ্রামে বসেই বিশেষজ্ঞের সাহায্য।', 'Never alone with a hard case — specialist help from the village.'],
            note: ['কে ফলো-আপে আসবেন, আগেই জানেন', 'Know who’s due for follow-up'],
            altNote: ['বিশেষজ্ঞের লিখিত উত্তর এসেছে', 'A specialist replied in writing'],
            cta: ['ডাক্তারদের জন্য দেখুন', 'See it for doctors'],
            altCta: ['পল্লী চিকিৎসকের জন্য দেখুন', 'See it for rural providers'],
            problems: [
                { said: ['“রোগী একবার আসেন, ফলো-আপে আর ফেরেন না।”', '“Patients come once and never return for follow-up.”'], fix: ['ফলো-আপের দিন রোগী নিজেই রিমাইন্ডার পান, আপনি লিস্ট দেখেন।', 'Patients get a reminder on the day; you see the list.'] },
                { said: ['“হাতে লেখা Rx দোকানে ভুল পড়ে, রোগী ওষুধ কিনলেন কিনা জানি না।”', '“Pharmacies misread my handwriting, and I never know what was bought.”'], fix: ['১ মিনিটে ছাপা-পরিষ্কার ডিজিটাল Rx — দোকান মিলিয়ে দিলে দেখবেন কোনটা কেনা হয়নি।', 'A clean digital Rx in a minute — when a shop dispenses it, you see what wasn’t bought.'] },
                { said: ['“গ্রামে কঠিন রোগী এলে কাকে জিজ্ঞেস করব?” — পল্লী চিকিৎসক', '“Who do I ask when a hard case walks in?” — rural provider'], fix: ['রোগীর লক্ষণ, ছবি আর রিপোর্ট দিয়ে বিশেষজ্ঞকে পাঠান — লিখিত পরামর্শ ফেরত আসে।', 'Send symptoms, photos and reports to a specialist — a written reply comes back.'] },
            ],
        },
        {
            key: 'supplier', tour: 'supplier',
            tab: ['সাপ্লায়ার', 'Supplier'],
            line: ['কোন দোকানে কী লাগবে — SR যাওয়ার আগেই জানুন।', 'Know what each shop needs — before your SR visits.'],
            note: ['দোকান নিজেই চাহিদা পাঠিয়েছে', 'The shop sent this demand itself'],
            cta: ['সাপ্লায়ারের জন্য দেখুন', 'See it for suppliers'],
            problems: [
                { said: ['“SR সারাদিন ঘুরে অর্ডার আনে — অর্ধেক দোকানে কিছুই লাগে না।”', '“My SRs walk all day — half the shops need nothing.”'], fix: ['দোকান নিজেই চাহিদা পাঠায় — SR যায় যেখানে সত্যি দরকার।', 'Shops send their demand — SRs go where they’re actually needed.'] },
                { said: ['“বাকির হিসাব নিয়ে প্রতি মাসে দোকানের সাথে তর্ক।”', '“Every month, an argument with shops over dues.”'], fix: ['দুই পক্ষ একই চালান ও স্টেটমেন্ট দেখে — মাল রিসিভ হলেই হিসাব ওঠে।', 'Both sides see the same challan and statement — posted on goods receipt.'] },
                { said: ['“কোন এলাকায় কোন ওষুধের চাহিদা বাড়ছে, টের পাই দেরিতে।”', '“I find out late which medicine is rising in which area.”'], fix: ['এলাকাভিত্তিক আসল চাহিদা — কোন ওষুধ, কোথায়, এই সপ্তাহে কত।', 'Real area-wise demand — which medicine, where, how much this week.'] },
            ],
        },
    ],
    tour: ['২ মিনিটে দেখে নিন', 'See it in 2 minutes'],
    yourWords: ['আপনার কথায়', 'In your words'],
    fixLabel: ['এখানে যা হয়', 'What happens here'],
};

/** One question, two kinds of answers. Generic side never names a company. */
export const ANSWERS = {
    kicker: ['একটা প্রশ্ন, দুই রকম উত্তর', 'One question, two kinds of answer'],
    title: ['সাধারণ তথ্য নয় — আপনার এলাকার আসল উত্তর', 'Not general information — the real answer, near you'],
    genericLabel: ['সাধারণ খোঁজে যা পান', 'What a general search gives you'],
    oursLabel: ['এখানে যা পান', 'What you get here'],
    tabs: [
        {
            key: 'medicine',
            tab: ['ওষুধ', 'Medicine'],
            q: ['“বাবার প্রেশারের ওষুধ Bislol 2.5 মিরপুরে কোথায় পাবো?”', '“Where in Mirpur can I get Dad’s BP medicine, Bislol 2.5?”'],
            generic: [
                { h: ['Bisoprolol কী? ব্যবহার, ডোজ ও পার্শ্বপ্রতিক্রিয়া', 'What is Bisoprolol? Uses, dose and side effects'], p: ['Bisoprolol একটি বিটা-ব্লকার, যা উচ্চ রক্তচাপ ও হৃদ্‌রোগে ব্যবহৃত হয়…', 'Bisoprolol is a beta blocker used for high blood pressure and heart…'] },
                { h: ['প্রেশারের সেরা ১০টি ওষুধের লিস্ট', 'The 10 best blood pressure medicines'], p: ['নিচের লিস্ট শুধু তথ্যের জন্য। কোথায় পাবেন তা এলাকাভেদে…', 'The list below is for information only. Availability varies…'] },
                { h: ['ফার্মেসির ঠিকানা ও ফোন নম্বর (২০১৯)', 'Pharmacy addresses and phone numbers (2019)'], p: ['অনেক নম্বর এখন বন্ধ থাকতে পারে…', 'Many of these numbers may no longer work…'] },
            ],
            missing: ['কোন দোকানে আছে? এখন খোলা? দাম কত? — এর কোনোটার উত্তর নেই।', 'Which shop has it? Open now? Price? — none of it is answered.'],
        },
        {
            key: 'doctor',
            tab: ['রাতে ডাক্তার', 'A doctor tonight'],
            q: ['“রাত ১০টা, বাচ্চার জ্বর ১০২° — এখন কোন শিশু-ডাক্তার দেখবেন?”', '“10 pm, my child has a 102° fever — which paediatrician can see us now?”'],
            generic: [
                { h: ['শিশুর জ্বর হলে করণীয় — ১০টি ঘরোয়া টিপস', 'Child fever — 10 home tips'], p: ['বেশি করে পানি খাওয়ান, হালকা কাপড় পরান…', 'Give plenty of water, use light clothes…'] },
                { h: ['ঢাকার সেরা শিশু বিশেষজ্ঞদের লিস্ট', 'Top paediatricians in Dhaka'], p: ['চেম্বারের সময় বদলাতে পারে, ফোন করে নিশ্চিত হোন…', 'Chamber hours may change, call to confirm…'] },
                { h: ['জ্বর কখন বিপজ্জনক?', 'When is a fever dangerous?'], p: ['নিচের লক্ষণগুলো দেখা দিলে দ্রুত হাসপাতালে…', 'If these signs appear, go to a hospital…'] },
            ],
            missing: ['কে আজ রাতে বসছেন? সিরিয়াল আছে? ফি কত? যাচাই করা ডাক্তার তো? — জানা যায় না।', 'Who’s seeing patients tonight? Any serial left? Fee? Verified? — unknown.'],
        },
        {
            key: 'blood',
            tab: ['জরুরি রক্ত', 'Urgent blood'],
            q: ['“কাল সকালে মিরপুরে সিজার — B+ রক্ত লাগবে ২ ব্যাগ।”', '“C-section tomorrow morning in Mirpur — need 2 bags of B+.”'],
            generic: [
                { h: ['রক্তদাতা খুঁজছি — শেয়ার করুন প্লিজ', 'Looking for a donor — please share'], p: ['৩০০টা শেয়ার, ১২০টা কমেন্ট — “ইনবক্স চেক করুন”…', '300 shares, 120 comments — “check your inbox”…'] },
                { h: ['ঢাকার ব্লাড ব্যাংকের ফোন নম্বর', 'Blood bank numbers in Dhaka'], p: ['২৪ ঘণ্টা খোলা থাকার কথা, কিন্তু…', 'Supposed to be open 24 hours, but…'] },
                { h: ['রক্তদানের নিয়ম ও যোগ্যতা', 'Rules and eligibility for donating'], p: ['শেষ দানের ৯০ দিন পর আবার দেওয়া যায়…', 'You can give again 90 days after…'] },
            ],
            missing: ['কাছে কে আছেন? এখন দিতে পারবেন? শেষ কবে দিয়েছেন? — কেউ নিশ্চিত করে না।', 'Who is nearby? Able to give now? Last donated when? — nobody confirms.'],
        },
    ],
};

/** Situations, not modules. `to` = the real route. `tone` = a design variant used by the grid. */
export const MOMENTS = {
    title: ['জীবনের যে মুহূর্তে কাজে লাগে', 'The moments it’s there for'],
    sub: ['মডিউলের নাম মনে রাখতে হবে না — শুধু কী হয়েছে, সেটা ভাবুন।', 'No feature names to remember — just think of what happened.'],
    items: [
        { when: ['মাসের শেষ সপ্তাহ', 'Last week of the month'], title: ['মায়ের ওষুধ শেষ হয়ে আসছে', 'Mum’s medicine is running low'], does: ['শেষ হওয়ার ৩ দিন আগে রিমাইন্ডার, এক ট্যাপে কাছের দোকান থেকে রিফিল।', 'A reminder 3 days before it runs out, one-tap refill from a nearby shop.'], go: ['রিফিল রিমাইন্ডার', 'Refill reminders'], to: '/patient/reminders', tone: 'feature' },
        { when: ['রাত ১১টা', '11 pm'], title: ['রাতে বাচ্চার জ্বর', 'A child’s fever at night'], does: ['আজ রাতে কোন যাচাই করা ডাক্তার বসছেন, ভিডিওতে সিরিয়াল।', 'Which verified doctor is on tonight, with a video serial.'], go: ['কাছের ডাক্তার ও সিরিয়াল', 'Doctors & serials'], to: '/patient/doctors?tab=find', tone: 'night' },
        { when: ['অপারেশনের আগের রাত', 'The night before surgery'], title: ['জরুরি রক্ত দরকার', 'Blood, urgently'], does: ['এলাকার রক্তদাতা, কে এখন দিতে পারবেন — সরাসরি অনুরোধ।', 'Donors nearby and who can give now — request directly.'], go: ['রক্তের খোঁজ', 'Find blood'], to: '/community/blood', tone: 'warm' },
        { when: ['মোড়ক দেখে সন্দেহ', 'The packet looks off'], title: ['এই ওষুধ আসল তো?', 'Is this medicine genuine?'], does: ['ব্যাচ নম্বর মিলিয়ে দেখুন, সন্দেহ হলে নাম গোপন রেখে রিপোর্ট।', 'Check the batch, and report anonymously if in doubt.'], go: ['নকল ওষুধ যাচাই', 'Check for fakes'], to: '/community/safety', tone: 'plain' },
        { when: ['আপনি ঢাকায়, ওনারা গ্রামে', 'You’re in Dhaka, they’re in the village'], title: ['বাবা-মা দূরে থাকেন', 'Parents live far away'], does: ['Care Circle — ডোজ, রিপোর্ট আর ডাক্তারের ভিজিট পরিবারের সবাই দেখেন।', 'Care Circle — the whole family sees doses, reports and visits.'], go: ['Care Circle', 'Care Circle'], to: '/community/circles', tone: 'tint' },
        { when: ['চেম্বার থেকে বেরিয়ে', 'Just out of the chamber'], title: ['নতুন প্রেসক্রিপশন হাতে', 'A new prescription in hand'], does: ['কাগজের ছবি তুলুন — কাছের দোকান ওষুধ রেডি করে রাখবে।', 'Snap the paper — a nearby shop gets it ready.'], go: ['ছবি তুলে অর্ডার', 'Order with a photo'], to: '/patient/medicines?photo=1', tone: 'plain' },
        { when: ['কাউন্টারে দাঁড়িয়ে', 'At the counter'], title: ['দোকানে ওষুধটা নেই', 'The shop doesn’t have it'], does: ['আশেপাশের কোন দোকানে আছে দেখুন, না থাকলে রিকোয়েস্ট — এলে জানাবে।', 'See which shop nearby has it, or request it — you’ll hear when it arrives.'], go: ['কাছের দোকান / রিকোয়েস্ট', 'Nearby / request'], to: '/community/demand', tone: 'tint' },
        { when: ['কাউকে বলা যায় না', 'Can’t ask anyone'], title: ['প্রশ্ন আছে, কিন্তু লজ্জা লাগে', 'A question you’re shy to ask'], does: ['নাম গোপন রেখে প্রশ্ন করুন — যাচাই করা ডাক্তার উত্তর দেন।', 'Ask anonymously — verified doctors answer.'], go: ['নাম গোপন রেখে প্রশ্ন', 'Ask anonymously'], to: '/community/qa', tone: 'warm' },
    ],
};

/** Morning-to-night story. `who` matches a role so the dot colour can follow it. */
export const DAY = {
    kicker: ['একটা সাধারণ বুধবার', 'An ordinary Wednesday'],
    title: ['একটা দিন, NKPharmix-এর সাথে', 'A day with NKPharmix'],
    sub: ['একজনের কাজে আরেকজনের সময় বাঁচে — কেউ কারও প্রতিযোগী নয়।', 'One person’s work saves the next one time — nobody competes with anybody.'],
    steps: [
        { time: ['সকাল ৮টা', '8 am'], who: 'patient', name: ['নাসরিন, মিরপুর', 'Nasrin, Mirpur'], text: ['রংপুরে বাবার ফোনে রিমাইন্ডার বাজে — "Comet 500, খাবারের পরে"। বাবা খেলেন, নাসরিনের ফোনে টিক পড়ল।', 'Dad’s phone in Rangpur rings — “Comet 500, after food”. He takes it; Nasrin sees the tick.'], ui: ['বাবা ওষুধ খেয়েছেন · ৮:০৪', 'Dad took his medicine · 8:04'] },
        { time: ['সকাল ১০টা', '10 am'], who: 'doctor', name: ['ডা. মাহমুদুল হাসান', 'Dr. Mahmudul Hasan'], text: ['চেম্বারে ১ মিনিটে ডিজিটাল প্রেসক্রিপশন লেখেন। রোগী SMS-এ কোড পান, কাগজ হারানোর ভয় নেই।', 'Writes a digital prescription in a minute. The patient gets a code by SMS — no paper to lose.'], ui: ['Rx পাঠানো হয়েছে · RX-7Q2K', 'Rx sent · RX-7Q2K'] },
        { time: ['সকাল ১১টা', '11 am'], who: 'pharmacy', name: ['শিফা ফার্মেসি, পাড়ার দোকান', 'Shifa Pharmacy, round the corner'], text: ['কোড মিলিয়ে ওষুধ প্যাক করে রাখে। রোগী এসে শুধু নিয়ে যান — হাতের লেখা পড়ার ঝামেলা নেই।', 'Matches the code and packs it. The patient just picks it up — no handwriting to decode.'], ui: ['ওষুধ রেডি · কাউন্টার ২', 'Ready · counter 2'] },
        { time: ['দুপুর ২টা', '2 pm'], who: 'supplier', name: ['রহমান মেডিসিন ডিস্ট্রিবিউশন', 'Rahman Medicine Distribution'], text: ['শিফার Azithrocin স্টক কমতেই চাহিদা আসে। SR আজ শুধু সেই দোকানগুলোতে যায়, যেখানে সত্যি দরকার।', 'Shifa’s Azithrocin runs low and the demand arrives. Today the SR only visits shops that need something.'], ui: ['নতুন চাহিদা · Azithrocin 500 × ৪ বক্স', 'New demand · Azithrocin 500 × 4 box'] },
        { time: ['বিকেল ৪টা', '4 pm'], who: 'rural', name: ['আবদুর রহিম, পল্লী চিকিৎসক, মিঠাপুকুর', 'Abdur Rahim, rural provider, Mithapukur'], text: ['৬ বছরের শিশুর ৩ দিনের জ্বর। লক্ষণ লিখে শিশু-বিশেষজ্ঞকে পাঠান — সন্ধ্যার আগে লিখিত পরামর্শ আসে।', 'A 6-year-old with 3 days of fever. He sends the case to a paediatrician — written advice arrives before evening.'], ui: ['বিশেষজ্ঞের উত্তর এসেছে', 'Specialist replied'] },
        { time: ['রাত ১০টা', '10 pm'], who: 'pharmacy', name: ['শিফার মালিক, বাসায় ফিরে', 'Shifa’s owner, back home'], text: ['খাতা নিয়ে বসতে হয় না। ফোনে আজকের বিক্রি, কেনা দাম বাদে আসল লাভ, আর কার কাছে কত বাকি — সব দেখা।', 'No khata tonight. Today’s sales, real profit after cost, and who owes what — all on the phone.'], ui: ['আজকের লাভ ৳২,৯৬০', 'Profit today ৳2,960'], sample: true },
    ],
};

/** Dark business band. Numbers + quotes are SAMPLE and rendered with a "নমুনা" label. */
export const BUSINESS = {
    kicker: ['যাঁরা স্বাস্থ্যসেবা চালান', 'For those who run healthcare'],
    title: ['দোকান, চেম্বার আর ডিস্ট্রিবিউশন — হিসাবটা পরিষ্কার', 'Shop, chamber, distribution — with clear numbers'],
    sub: ['আগে নিজের কাজ সহজ হয়। এলাকায় যত মানুষ যুক্ত হন, লাভ তত বাড়ে।', 'Your own work gets easier first. The more people join nearby, the more you gain.'],
    cols: [
        { key: 'pharmacy', label: ['ফার্মেসি', 'Pharmacy'], num: ['৳২,৯৬০', '৳2,960'], numNote: ['এক দিনের আসল লাভ, এক নজরে', 'A day’s real profit, at a glance'], outcomes: [['দোকান বন্ধের আগেই আজকের লাভ', 'Today’s profit before you close'], ['মেয়াদ-লস আর বাকি কমে', 'Less expiry loss and fewer dues'], ['প্রতি ক্যাশিয়ারের ক্যাশ এক ট্যাপে মেলে', 'Each cashier’s till closes in one tap']], cta: ['১৪ দিন ফ্রি — ফার্মেসি', '14 days free — pharmacy'] },
        { key: 'doctor', label: ['ডাক্তার ও পল্লী চিকিৎসক', 'Doctors & rural providers'], num: ['৫ জন', '5'], numNote: ['আজকের ফলো-আপ — রিমাইন্ডার নিজে গেছে', 'Follow-ups today — reminders sent for you'], outcomes: [['১ মিনিটে পরিষ্কার Rx', 'A clear Rx in a minute'], ['রোগী ফলো-আপে ফেরেন', 'Patients come back'], ['কোন ওষুধ কেনা হয়নি, জানেন', 'Know which medicine wasn’t bought']], cta: ['ফ্রি প্রোফাইল — ডাক্তার', 'Free profile — doctors'] },
        { key: 'supplier', label: ['সাপ্লায়ার', 'Suppliers'], num: ['↑২৪%', '↑24%'], numNote: ['Napa Extra-র চাহিদা, মিরপুর ১০–১১, এই সপ্তাহ', 'Napa Extra demand, Mirpur 10–11, this week'], outcomes: [['চাহিদা আসে দোকান থেকে', 'Demand comes from the shops'], ['বাকি নিয়ে তর্ক নেই — একই চালান', 'No dues disputes — one challan'], ['এলাকার আসল চাহিদা আগে জানেন', 'See area demand early']], cta: ['ডেমো দেখুন — সাপ্লায়ার', 'See the demo — suppliers'] },
    ],
    quotes: [
        { text: ['আগে মাস শেষে খাতা মেলাতে দুই রাত লাগত। এখন দোকান বন্ধের আগেই জানি আজ কত লাভ হলো।', 'Closing the khata used to take two nights. Now I know the day’s profit before I lock up.'], by: ['ফার্মেসি মালিক, মিরপুর', 'Pharmacy owner, Mirpur'] },
        { text: ['ফলো-আপের দিন রোগী নিজেই মেসেজ পান। ফেরত আসা রোগী চোখে পড়ার মতো বেড়েছে।', 'Patients get a message on their follow-up day. Far more of them come back.'], by: ['মেডিসিন বিশেষজ্ঞ, ঢাকা', 'Medicine specialist, Dhaka'] },
        { text: ['SR এখন জানে কোন দোকানে আজ কী লাগবে। খালি হাতে ফেরা কমেছে।', 'My SRs know what each shop needs today. Far fewer empty trips.'], by: ['ডিস্ট্রিবিউটর, রংপুর', 'Distributor, Rangpur'] },
    ],
};

export const HOME_FAQ = [
    { q: ['এটা কি ফ্রি?', 'Is it free?'], a: ['রোগী, পরিবার আর ডাক্তারদের জন্য মূল সব কাজ ফ্রি। ফার্মেসির জন্য প্রথম ১৪ দিন ফ্রি, তারপর ছোট মাসিক প্যাকেজ।', 'All core features are free for patients, families and doctors. Pharmacies get 14 days free, then a small monthly plan.'] },
    { q: ['আপনারা কি নিজেরা ওষুধ বিক্রি করেন?', 'Do you sell medicine yourselves?'], a: ['না। ওষুধ আসে আপনার পাড়ার দোকান থেকেই। আমরা দোকান, ডাক্তার আর রোগীকে যুক্ত করি — কাস্টমার দোকানেরই থাকে।', 'No. Medicine comes from your neighbourhood shop. We connect shops, doctors and patients — the customer stays the shop’s.'] },
    { q: ['দোকানের স্টক যে ঠিক, বুঝব কীভাবে?', 'How do I know a shop’s stock is right?'], a: ['যে দোকান লাইভ যুক্ত, তার স্টক বিক্রির সাথে সাথে বদলায়। বাকিরা কতক্ষণ আগে আপডেট দিয়েছে তা লেখা থাকে; নিশ্চিত না হলে "ফোন করে জানুন" দেখায়।', 'Live-connected shops update with every sale. Others show when they last updated; if unsure, we say “call to check”.'] },
    { q: ['আমার এলাকায় কি আছে?', 'Is it in my area?'], a: ['এই ডেমোতে মিরপুর (ঢাকা) আর মিঠাপুকুর (রংপুর) এলাকার নমুনা দোকান ও ডাক্তার আছে। চূড়ান্ত অ্যাপে এলাকা ধাপে ধাপে বাড়বে।', 'This demo has sample shops and doctors around Mirpur (Dhaka) and Mithapukur (Rangpur). The real app grows area by area.'] },
    { q: ['জরুরি অবস্থায় কী করব?', 'What about emergencies?'], a: ['জরুরি অবস্থায় অ্যাপের ওপর ভরসা করবেন না — সরাসরি ৯৯৯-এ ফোন করুন বা কাছের হাসপাতালে যান।', 'In an emergency, don’t rely on an app — call 999 or go to the nearest hospital.'] },
];
