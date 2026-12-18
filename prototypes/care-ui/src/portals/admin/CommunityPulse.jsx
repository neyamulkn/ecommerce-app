// Admin → Community Pulse (owner: Agent Q). Anonymous aggregates only — no names, no person-level rows.
// Reads com_posts / com_reports / com_recs / cp_searches; nothing here is stored.

import { Link } from 'react-router-dom';
import { Activity, HelpCircle, Timer, Users, Flag, ShieldCheck, TrendingUp, MapPin, MessagesSquare } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Card, PageHeader, Stat, SectionTitle } from '../../ui/kit';
import { fmtNum } from '../../lib/format';
import { AREA_GROUPS, areaDemand } from '../../mock/slices/communityPlus';
import { Bars, Columns, Note } from './common';

const GENERIC_TAGS = new Set([
    'Doctor Recommendation', 'Pharmacy Recommendation', 'Medicine Availability', 'Medicine Discussion', 'Hospital Review', 'Experience', 'Awareness',
    'Doctor Answer', 'Health Camp', 'Fake Medicine', 'Medicine', 'Poll', 'Health Journey', 'Need Support', 'Mirpur', 'Pallabi', 'Rangpur', 'Dhaka', 'Uttara', 'Kazipara',
]);
const TAG_BN = {
    Diabetes: 'ডায়াবেটিস', Child: 'শিশুর স্বাস্থ্য', Fever: 'জ্বর', Dengue: 'ডেঙ্গু', "Women's Health": 'নারীর স্বাস্থ্য', Gynecology: 'গাইনি',
    'Mental Wellness': 'মানসিক স্বাস্থ্য', Sleep: 'ঘুমের সমস্যা', Senior: 'প্রবীণ', 'Blood Pressure': 'প্রেশার', Gastric: 'গ্যাস্ট্রিক', Antibiotic: 'অ্যান্টিবায়োটিক',
    Nutrition: 'পুষ্টি', Pediatrics: 'শিশু চিকিৎসা',
};
const WEEK = 7 * 864e5;
const MIN_GROUP = 3; // groups smaller than this are not shown (could identify a family)

const fmtMins = (m) => (m < 60 ? `${Math.round(m)} মিনিট` : `${(m / 60).toFixed(1)} ঘণ্টা`);

export default function CommunityPulse() {
    const st = useStore();
    const now = Date.now();
    const posts = (st.com_posts || []).filter((p) => p.status === 'live');
    const recent = posts.filter((p) => now - new Date(p.at) < WEEK);

    // Trending conditions — tag weight = posts + helpful + replies×2 (last 7 days).
    const tagScore = {};
    for (const p of recent) {
        for (const t of p.tags || []) {
            if (GENERIC_TAGS.has(t)) continue;
            tagScore[t] = (tagScore[t] || 0) + 1 + (p.helpful?.length || 0) + (p.replies?.length || 0) * 2;
        }
    }
    const trending = Object.entries(tagScore).map(([t, value]) => ({ label: TAG_BN[t] || t, value })).filter((x) => x.value >= MIN_GROUP).sort((a, b) => b.value - a.value).slice(0, 6);

    // Area demand — total "searched but not found" per area + the top medicine.
    const areas = AREA_GROUPS.map((g) => {
        const d = areaDemand(st, g.id);
        const total = d.medicines.reduce((a, r) => a + r.count, 0);
        return { label: `${g.bn}${d.medicines[0] ? ` — ${d.medicines[0].name}` : ''}`, value: total };
    }).filter((x) => x.value >= MIN_GROUP).sort((a, b) => b.value - a.value);

    const questions = posts.filter((p) => p.type === 'question');
    const unanswered = questions.filter((p) => !(p.replies || []).length).length;

    const firsts = posts
        .filter((p) => (p.replies || []).length)
        .map((p) => (Math.min(...p.replies.map((r) => new Date(r.at).getTime())) - new Date(p.at).getTime()) / 60000)
        .filter((m) => m > 0);
    const avgFirst = firsts.length ? firsts.reduce((a, b) => a + b, 0) / firsts.length : st.cp_pulse?.firstAnswerBaseMins || 0;

    const active = new Set();
    for (const p of posts) {
        if (now - new Date(p.at) < WEEK) active.add(p.author);
        for (const r of p.replies || []) if (now - new Date(r.at) < WEEK) active.add(r.author);
    }
    for (const r of st.com_recs || []) if (now - new Date(r.at) < WEEK) active.add(r.by);
    const activeMembers = (st.cp_pulse?.activeBase || 0) + active.size;

    // Reports per day — last 7 days (seeded history + live reports).
    const base = st.cp_pulse?.reportsBase || [0, 0, 0, 0, 0, 0, 0];
    const days = Array.from({ length: 7 }, (_, i) => {
        const d = new Date();
        d.setHours(0, 0, 0, 0);
        d.setDate(d.getDate() - (6 - i));
        const end = d.getTime() + 864e5;
        const live = (st.com_reports || []).filter((r) => { const t = new Date(r.at).getTime(); return t >= d.getTime() && t < end; }).length;
        return { label: i === 6 ? 'আজ' : d.toLocaleDateString('bn-BD', { weekday: 'short' }), value: (base[i] || 0) + live };
    });
    const reportsWeek = days.reduce((a, d) => a + d.value, 0);

    const byType = {};
    for (const p of recent) byType[p.type] = (byType[p.type] || 0) + 1;

    return (
        <div>
            <PageHeader
                title="কমিউনিটির হালচাল"
                en="Community pulse"
                subtitle="কমিউনিটিতে কী চলছে — শুধু মোট সংখ্যা, কারো নাম নয়"
                actions={<Link to="/admin/community" className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-line bg-white px-4 text-sm font-medium"><MessagesSquare className="h-4 w-4" /> মডারেশনে যান</Link>}
            />
            <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Stat label="উত্তর পায়নি এমন প্রশ্ন" value={fmtNum(unanswered)} hint={`মোট ${fmtNum(questions.length)}টি প্রশ্নের মধ্যে`} icon={HelpCircle} tone={unanswered ? 'amber' : 'green'} />
                <Stat label="প্রথম উত্তর আসতে গড়ে" value={fmtMins(avgFirst)} icon={Timer} tone="brand" />
                <Stat label="সক্রিয় সদস্য (৭ দিন)" value={fmtNum(activeMembers)} icon={Users} />
                <Stat label="রিপোর্ট (৭ দিন)" value={fmtNum(reportsWeek)} hint={`গড়ে দিনে ${fmtNum(Math.round((reportsWeek / 7) * 10) / 10)}টি`} icon={Flag} />
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
                <Card className="p-4">
                    <SectionTitle><span className="inline-flex items-center gap-1.5"><TrendingUp className="h-4 w-4 text-rose-600" /> যে রোগ নিয়ে বেশি কথা হচ্ছে</span></SectionTitle>
                    <p className="mb-3 text-xs text-muted">গত ৭ দিন · পোস্ট, Helpful ও উত্তর মিলিয়ে</p>
                    {trending.length ? <Bars data={trending} tone="bg-rose-500" /> : <p className="py-6 text-center text-sm text-muted">যথেষ্ট তথ্য নেই</p>}
                </Card>
                <Card className="p-4">
                    <SectionTitle><span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4 text-indigo-600" /> এলাকার চাহিদা — খুঁজে পাওয়া যায়নি</span></SectionTitle>
                    <p className="mb-3 text-xs text-muted">এই সপ্তাহে কতবার ওষুধ খুঁজে পায়নি · পাশে সবচেয়ে বেশি খোঁজা ওষুধ</p>
                    {areas.length ? <Bars data={areas} tone="bg-indigo-500" /> : <p className="py-6 text-center text-sm text-muted">যথেষ্ট তথ্য নেই</p>}
                    <Link to="/community/demand" className="mt-3 inline-flex h-11 items-center text-sm font-medium text-brand-700">এলাকা ধরে বিস্তারিত দেখুন →</Link>
                </Card>
                <Card className="p-4">
                    <SectionTitle><span className="inline-flex items-center gap-1.5"><Flag className="h-4 w-4 text-amber-600" /> প্রতিদিন কতগুলো রিপোর্ট</span></SectionTitle>
                    <Columns data={days} />
                </Card>
                <Card className="p-4">
                    <SectionTitle><span className="inline-flex items-center gap-1.5"><Activity className="h-4 w-4 text-brand-700" /> এই সপ্তাহের পোস্ট</span></SectionTitle>
                    <div className="grid grid-cols-2 gap-2 text-sm">
                        <div className="rounded-xl bg-slate-50 p-3"><div className="text-xs text-muted">নতুন পোস্ট</div><div className="text-xl font-semibold">{recent.length}</div></div>
                        <div className="rounded-xl bg-slate-50 p-3"><div className="text-xs text-muted">প্রশ্ন</div><div className="text-xl font-semibold">{byType.question || 0}</div></div>
                        <div className="rounded-xl bg-slate-50 p-3"><div className="text-xs text-muted">ওষুধ খোঁজা</div><div className="text-xl font-semibold">{byType.med_avail || 0}</div></div>
                        <div className="rounded-xl bg-slate-50 p-3"><div className="text-xs text-muted">নকল ওষুধ রিপোর্ট</div><div className="text-xl font-semibold">{(byType.fake_med || 0) + (st.cp_fakeMeds || []).filter((r) => now - new Date(r.at) < WEEK).length}</div></div>
                    </div>
                </Card>
            </div>

            <div className="mt-4">
                <Note tone="green">
                    <span className="inline-flex items-start gap-2">
                        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>সব সংখ্যা নাম ছাড়া মোট হিসাব। {MIN_GROUP}-এর কম হলে দেখানো হয় না, যাতে কোনো পরিবার চেনা না যায়। ব্যক্তিগত স্বাস্থ্য তথ্য সদস্যের অনুমতি ছাড়া কোথাও যায় না; এই রিপোর্ট বাইরে কাউকে বিক্রি বা দেওয়া হয় না।</span>
                    </span>
                </Note>
            </div>
        </div>
    );
}
