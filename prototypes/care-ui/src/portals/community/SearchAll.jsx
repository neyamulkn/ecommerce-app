// "খুঁজুন" on the community home — ONE box for everything, so people find the answer that already exists instead of
// asking again: a medicine named → plain drug info (patient voice, lib/medInfo); matching questions (answered first);
// doctor-checked articles; courses; the directory (doctor / pharmacy / hospital) with the same words. Nothing found →
// "প্রশ্ন করুন" with the words already filled in.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, X, Pill, MessageCircle, BookOpenCheck, GraduationCap, MapPin, HelpCircle, CheckCircle2, ChevronRight } from 'lucide-react';
import { answerMedQuestion } from '../../lib/medInfo';
import { masterOf } from '../../lib/master';
import { coursesFor } from '../../mock/slices/learning';
import { C, bn, who } from './lib';
import { useCom, useComposer } from './ui';
import { useVisiblePosts } from './Feed';

// Question words and fillers never count as a match ("Napa কী কাজে লাগে" must not pull every question with "কী").
const STOP = new Set('কী কি কেন কোন কখন কোথায় কীভাবে কিভাবে কাজে কাজ লাগে করে করব করবো হয় হলে হবে আর এর এটা ওটা জন্য খাওয়া খাব যায় যাবে আছে নেই দাও দিন মানে আমার আমি আমাদের থেকে সাথে নিয়ে বা ও the is what how'.split(' '));
const words = (q) => String(q).toLowerCase().split(/[\s,।?!]+/).filter((w) => w.length > 1 && !STOP.has(w));
const score = (q, ...fields) => {
    const hay = fields.flat().join(' ').toLowerCase();
    return words(q).filter((w) => hay.includes(w)).length;
};
const SAMPLES = ['ডেঙ্গু', 'Napa কী কাজে লাগে', 'শিশুর জ্বর', 'ডায়াবেটিস'];

export default function SearchAll() {
    const { st } = useCom();
    const { compose } = useComposer();
    const posts = useVisiblePosts();
    const [q, setQ] = useState('');
    const s = q.trim();
    const res = useMemo(() => {
        if (s.length < 2) return null;
        const med = answerMedQuestion(s, masterOf(st), 'patient');
        const qs = posts
            .map((p) => ({ p, n: score(s, p.title, p.body, p.tags || []), answered: p.replies?.some((r) => r.accepted || who(r.author, st).kind === 'doctor') }))
            .filter((x) => x.n > 0)
            .sort((a, b) => Number(b.answered) - Number(a.answered) || b.n - a.n)
            .slice(0, 4);
        const arts = (st.com_articles || []).map((a) => ({ a, n: score(s, a.title, a.summary, a.tags || []) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 3);
        const courses = coursesFor('community').map((c) => ({ c, n: score(s, c.title, c.sub, c.tags) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 2);
        return { med: med && !med.notFound ? med : null, qs, arts, courses };
    }, [s, st.medicines, st.com_articles, posts]);
    const nothing = res && !res.med && !res.qs.length && !res.arts.length && !res.courses.length;

    return (
        <div data-tour="com-search" className="space-y-2">
            <div className="relative">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="খুঁজুন — রোগ, ওষুধ, ডাক্তার, আগের প্রশ্ন…"
                    aria-label="কমিউনিটিতে খুঁজুন"
                    className="h-13 w-full rounded-2xl bg-white pl-12 pr-12 text-[15px] ring-1 ring-line outline-none focus:ring-2 focus:ring-brand-300"
                />
                {q && (
                    <button type="button" onClick={() => setQ('')} aria-label="মুছুন" className="absolute right-2 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full text-slate-400 hover:bg-slate-100">
                        <X className="h-4 w-4" />
                    </button>
                )}
            </div>
            {!res && (
                <div className="flex flex-wrap gap-1.5">
                    {SAMPLES.map((x) => (
                        <button key={x} type="button" onClick={() => setQ(x)} className="min-h-9 rounded-full bg-white px-3 text-xs text-slate-600 ring-1 ring-line">
                            {x}
                        </button>
                    ))}
                </div>
            )}

            {res && (
                <div className="anim-rise space-y-2 rounded-3xl bg-white p-3 ring-1 ring-line">
                    {res.med?.rows?.slice(0, 1).map((r) => (
                        <div key={r.title} className="rounded-2xl bg-teal-50 p-3 text-sm text-teal-950">
                            <div className="flex items-center gap-1.5 font-semibold"><Pill className="h-4 w-4" /> {r.title}</div>
                            {r.sections?.slice(0, 2).map((x) => (
                                <div key={x.t} className="mt-1"><span className="text-xs font-medium opacity-80">{x.t}:</span> {x.l.join(', ')}</div>
                            ))}
                            {res.med.warn?.[0] && <div className="mt-1 font-medium text-amber-900">⚠ {res.med.warn[0]}</div>}
                            <Link to={`${C}/learn`} className="mt-1 inline-flex min-h-9 items-center text-xs font-medium text-teal-800 underline">আরও জানুন · ডোজ বদলানোর আগে ডাক্তার/ফার্মাসিস্ট</Link>
                        </div>
                    ))}

                    {res.qs.length > 0 && <div className="px-1 pt-1 text-xs font-medium text-muted">আগে যা জিজ্ঞেস করা হয়েছে</div>}
                    {res.qs.map(({ p, answered }) => (
                        <Link key={p.id} to={`${C}/post/${p.id}`} className="flex min-h-12 items-center gap-2.5 rounded-2xl px-2 py-2 hover:bg-slate-50">
                            <MessageCircle className="h-4 w-4 shrink-0 text-sky-600" />
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium">{p.title}</span>
                                <span className="block text-xs text-muted">{bn(p.replies?.length || 0)}টা উত্তর</span>
                            </span>
                            {answered && <span className="flex shrink-0 items-center gap-0.5 text-xs font-medium text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" /> উত্তর আছে</span>}
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
                        </Link>
                    ))}

                    {res.arts.map(({ a }) => (
                        <Link key={a.id} to={`${C}/articles/${a.id}`} className="flex min-h-12 items-center gap-2.5 rounded-2xl px-2 py-2 hover:bg-slate-50">
                            <BookOpenCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium">{a.title}</span>
                                <span className="block text-xs text-muted">ডাক্তার-যাচাইকৃত লেখা · {bn(a.readMin || 3)} মিনিট</span>
                            </span>
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
                        </Link>
                    ))}

                    {res.courses.map(({ c }) => (
                        <Link key={c.id} to={`${C}/learn`} className="flex min-h-12 items-center gap-2.5 rounded-2xl px-2 py-2 hover:bg-slate-50">
                            <GraduationCap className="h-4 w-4 shrink-0 text-violet-600" />
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium">{c.title}</span>
                                <span className="block text-xs text-muted">কোর্স · {c.by}</span>
                            </span>
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
                        </Link>
                    ))}

                    <div className="grid grid-cols-2 gap-2 border-t border-line pt-2">
                        <Link to={`${C}/find?q=${encodeURIComponent(s)}`} className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-slate-50 px-2 text-[13px] font-medium text-slate-700 ring-1 ring-line">
                            <MapPin className="h-4 w-4" /> ডাক্তার / ফার্মেসি খুঁজুন
                        </Link>
                        <button type="button" onClick={() => compose({ type: 'question', title: s })} className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-2 text-[13px] font-medium ${nothing ? 'bg-brand-700 text-white' : 'bg-sky-50 text-sky-800'}`}>
                            <HelpCircle className="h-4 w-4" /> {nothing ? 'কিছু পাইনি — প্রশ্ন করুন' : 'নতুন প্রশ্ন করুন'}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
