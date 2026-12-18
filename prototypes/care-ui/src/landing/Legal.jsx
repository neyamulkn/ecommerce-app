// Company & legal pages — /legal/:page (about | privacy | terms | contact), linked from the footer. Plain Bangla, short
// sections. Every page says at the top that it is a DRAFT until a lawyer checks it — never shown as final.
// Real build: same copy from GET /api/v1/public/pages/{slug} (admin-edited, versioned; terms version saved on signup).

import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, MessageCircle, Phone, Clock, MapPin, ArrowRight } from 'lucide-react';
import { LandingShell, useT } from './parts';
import { Crumbs } from './publicUi';
import { BRAND } from './content';
import { SUPPORT, supportWhatsApp } from '../lib/support';
import { cx } from '../lib/format';

const TABS = [
    ['about', 'আমাদের কথা'],
    ['privacy', 'প্রাইভেসি নীতি'],
    ['terms', 'ব্যবহারের শর্ত'],
    ['contact', 'যোগাযোগ'],
];

/** One page = a title, a one-line intro and short sections [heading, [lines]]. */
const PAGES = {
    about: {
        title: 'আমাদের কথা',
        intro: `${BRAND.name} — এলাকার ফার্মেসি, ডাক্তার, ল্যাব আর পরিবারকে এক অ্যাপে জোড়ার চেষ্টা।`,
        sections: [
            ['আমরা কী করি', ['কাছের কোন দোকানে ওষুধ আছে দেখাই, ডাক্তারের সিরিয়াল নিতে দিই, প্রেসক্রিপশন ফোনে রাখি।', 'ফার্মেসিকে হিসাব, স্টক আর বিক্রির সহজ খাতা দিই।', 'গ্রামের মানুষ যেন শহরের বিশেষজ্ঞের পরামর্শ পান — পল্লী চিকিৎসক আর ফার্মেসির মাধ্যমে।']],
            ['আমরা কী নই', ['আমরা নিজেরা ডাক্তার বা ফার্মেসি নই — চিকিৎসা দেন ডাক্তার, ওষুধ দেয় দোকান।', 'টাকা নিয়ে কাউকে লিস্টের উপরে দেখাই না।']],
            ['যাচাই', ['ডাক্তারের পাশে টিক = BM&DC নম্বর মিলিয়ে দেখা হয়েছে। ফার্মেসির টিক = ড্রাগ লাইসেন্স দেখা হয়েছে।', 'যাচাই শেষ না হলে লেখা থাকে "যাচাই চলছে"।']],
        ],
    },
    privacy: {
        title: 'প্রাইভেসি নীতি',
        intro: 'আপনার কোন তথ্য রাখি, কে দেখে, আর কীভাবে মুছবেন — সোজা কথায়।',
        sections: [
            ['যা রাখি', ['মোবাইল নম্বর, নাম, এলাকা — অ্যাকাউন্ট চালাতে।', 'সিরিয়াল, অর্ডার আর বিলের হিসাব।', 'প্রেসক্রিপশন ও রিপোর্ট — শুধু আপনি রাখতে দিলে বা ডাক্তার আপনার জন্য লিখলে।', 'bKash / Nagad পিন বা কার্ডের নম্বর আমরা দেখি না, রাখি না।']],
            ['কে কী দেখে', ['আপনার ডাক্তার — যে সিরিয়াল বা পরামর্শ আপনি নিয়েছেন, শুধু সেটুকু।', 'ফার্মেসি — যে প্রেসক্রিপশন আপনি দেখান বা পাঠান, আর আপনার অর্ডার।', 'পরিবার — আপনি যাদের যোগ করেছেন, তারা যতটুকু আপনি খুলে দিয়েছেন।', 'আমাদের সাপোর্ট টিম — শুধু আপনার সমস্যা মেটাতে, আপনার অনুমতি নিয়ে।']],
            ['যা করি না', ['আপনার তথ্য কারো কাছে বিক্রি করি না।', 'বিজ্ঞাপনের জন্য আপনার রোগের তথ্য ব্যবহার করি না।', 'দরকার ছাড়া SMS পাঠাই না।']],
            ['অ্যাকাউন্ট মুছতে', ['অ্যাপের "আমি" পাতায় "আমার NK অ্যাকাউন্ট" কার্ডের নিচে "অ্যাকাউন্ট মুছে ফেলার অনুরোধ" চাপুন।', '৩০ দিনের মধ্যে মোছা হবে। আইনে যে হিসাব রাখতে হয় (যেমন বিক্রির রসিদ), শুধু সেটুকু থাকবে।', 'মোছার আগে দরকারি প্রেসক্রিপশন ও রিপোর্ট নামিয়ে নিন।']],
        ],
        links: [
            ['/community/me', 'কমিউনিটি — আমি'],
            ['/patient/me', 'রোগী অ্যাপ — আমি'],
        ],
    },
    terms: {
        title: 'ব্যবহারের শর্ত',
        intro: 'অ্যাপ ব্যবহার করলে এই নিয়মগুলো মানছেন বলে ধরা হবে।',
        sections: [
            ['আমরা মাধ্যম', [`${BRAND.name} নিজে ডাক্তার বা ফার্মেসি নয়। চিকিৎসার দায় ডাক্তারের, ওষুধের দায় দোকানের।`, 'জরুরি অবস্থায় অ্যাপের অপেক্ষা না করে ৯৯৯-এ ফোন করুন বা কাছের হাসপাতালে যান।']],
            ['AI সহকারী', ['AI কখনো রোগ নির্ণয় করে না, ওষুধ লিখে দেয় না।', 'AI শুধু তথ্য খুঁজতে আর লেখা সহজ করতে সাহায্য করে — সিদ্ধান্ত ডাক্তারের।']],
            ['টাকা দেওয়া', ['অনলাইনে দেখানোর ফি আগে bKash / Nagad-এ দিতে হয়। চেম্বারের ফি চেম্বারেই।', 'দাম ও ফি যা দেখানো হয়, তার বাইরে লুকানো চার্জ নেই।']],
            ['টাকা ফেরত', ['ডাক্তার অনলাইনে যোগ না দিলে পুরো টাকা ফেরত — যেভাবে দিয়েছিলেন, সেভাবে।', 'অর্ডার দোকান বাতিল করলে বা ভুল ওষুধ এলে টাকা ফেরত বা বদলে দেওয়া হবে।']],
            ['পার্টনারদের নিয়ম', ['ডাক্তার, ফার্মেসি, ল্যাব — সত্য তথ্য ও বৈধ লাইসেন্স দিতে হবে।', 'নকল বা মেয়াদ শেষ ওষুধ, প্রেসক্রিপশন ছাড়া নিষিদ্ধ ওষুধ বিক্রি করলে অ্যাকাউন্ট বন্ধ হবে।', 'রোগীর তথ্য শুধু সেবার কাজে, অন্য কোথাও না।']],
        ],
    },
    contact: { title: 'যোগাযোগ', intro: 'সমস্যা হলে বা কিছু জানতে চাইলে — আমরা আছি।', sections: [] },
};

export default function Legal() {
    const { page } = useParams();
    const { t } = useT();
    const p = PAGES[page];

    if (!p)
        return (
            <LandingShell title={['পাতা পাওয়া যায়নি', 'Page not found']}>
                <div className="mx-auto max-w-md px-4 py-20 text-center">
                    <p className="text-lg">এই লিংকে কোনো পাতা নেই।</p>
                    <Link to="/legal/about" className="press mt-5 inline-flex h-12 items-center gap-2 rounded-xl bg-brand-700 px-5 font-medium text-white">
                        আমাদের কথা <ArrowRight className="h-4 w-4" />
                    </Link>
                </div>
            </LandingShell>
        );

    return (
        <LandingShell>
            <div className="mx-auto max-w-3xl px-4 pb-12 pt-4 sm:pt-6">
                <Crumbs items={[['হোম', '/'], [p.title]]} />

                {/* honest: not final until a lawyer reads it */}
                <p role="note" className="mt-3 flex items-start gap-2 rounded-2xl bg-amber-50 p-3 text-sm font-medium text-amber-900 ring-1 ring-amber-200">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> খসড়া — আইনজীবী দেখে চূড়ান্ত হবে
                </p>

                <h1 className="font-display mt-4 text-[2rem] leading-tight text-ink sm:text-[2.4rem]">{p.title}</h1>
                <p className="mt-1 text-[15px] text-slate-600">{p.intro}</p>

                {/* the four pages as tabs — short pages, not one long one */}
                <nav aria-label="অন্য পাতা" className="no-scrollbar -mx-1 mt-4 flex gap-2 overflow-x-auto px-1 pb-1">
                    {TABS.map(([k, label]) => (
                        <Link key={k} to={`/legal/${k}`} aria-current={k === page ? 'page' : undefined} className={cx('inline-flex h-10 shrink-0 items-center rounded-xl px-3.5 text-sm font-medium ring-1', k === page ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white text-slate-700 ring-line hover:bg-slate-50')}>
                            {label}
                        </Link>
                    ))}
                </nav>

                {page === 'contact' ? (
                    <ContactCard hours={t(BRAND.supportHours)} />
                ) : (
                    <div className="mt-5 space-y-3">
                        {p.sections.map(([h, lines]) => (
                            <section key={h} className="rounded-3xl bg-white p-5 shadow-card ring-1 ring-line">
                                <h2 className="text-lg font-semibold">{h}</h2>
                                <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed text-slate-700">
                                    {lines.map((l) => (
                                        <li key={l}>{l}</li>
                                    ))}
                                </ul>
                            </section>
                        ))}
                        {p.links && (
                            <div className="flex flex-wrap gap-2">
                                {p.links.map(([to, label]) => (
                                    <Link key={to} to={to} className="press inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-white px-3.5 text-sm font-medium text-brand-700 ring-1 ring-brand-200">
                                        {label} <ArrowRight className="h-4 w-4" />
                                    </Link>
                                ))}
                            </div>
                        )}
                        {page === 'privacy' && (
                            <p className="text-sm text-muted">
                                প্রশ্ন থাকলে: <Link to="/legal/contact" className="font-medium text-brand-700 underline underline-offset-2">যোগাযোগ</Link>
                            </p>
                        )}
                    </div>
                )}
            </div>
        </LandingShell>
    );
}

/** Contact: WhatsApp is real (owner); the phone is still a sample number; address + trade licence come with the final app. */
function ContactCard({ hours }) {
    return (
        <section className="mt-5 rounded-3xl bg-white p-5 shadow-card ring-1 ring-line">
            <a href={supportWhatsApp('আসসালামু আলাইকুম, একটু সাহায্য দরকার')} target="_blank" rel="noreferrer" className="press flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-700 font-semibold text-white hover:bg-brand-800">
                <MessageCircle className="h-5 w-5" /> WhatsApp-এ লিখুন · {SUPPORT.whatsapp}
            </a>
            <ul className="mt-4 space-y-3 text-[15px] text-slate-700">
                <li className="flex items-start gap-2.5">
                    <Phone className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" />
                    <span>
                        ফোন: {BRAND.supportPhone} <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">নমুনা</span>
                    </span>
                </li>
                <li className="flex items-start gap-2.5">
                    <Clock className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" /> <span>{hours}</span>
                </li>
                <li className="flex items-start gap-2.5">
                    <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" /> <span className="text-muted">প্রতিষ্ঠানের ঠিকানা ও ট্রেড লাইসেন্স — চূড়ান্ত অ্যাপে</span>
                </li>
            </ul>
        </section>
    );
}
