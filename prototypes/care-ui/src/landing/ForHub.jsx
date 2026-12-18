// /for — "কার জন্য কী আছে" (owner, 2026-11-17): before anyone signs up, one page that answers for every role
// what they can do here, how they earn (or what they gain), what it costs and what they need — then a door to the
// role's own page (/for/:role) and to the one signup (/join?as=<role>). Copy: ROLE_HUB + ROLES in content.js.
// Providers come first (they are the ones deciding whether to join); a chip row jumps to a card and lights it up.

import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Wallet, Sparkles, BadgeCheck, Receipt, MessageCircle, Compass } from 'lucide-react';
import { LandingShell, Kicker, useT } from './parts';
import { ROLES, ROLE_HUB } from './content';
import { supportWhatsApp } from '../lib/support';
import { cx } from '../lib/format';

const ORDER = ['pharmacy', 'doctor', 'supplier', 'partner', 'lab', 'rural', 'patient'];

export default function ForHub() {
    const { t, L } = useT();
    const roles = ORDER.map((k) => ROLES.find((r) => r.key === k)).filter(Boolean);
    const [lit, setLit] = useState(null);
    const timer = useRef(null);
    useEffect(() => {
        window.scrollTo(0, 0);
        return () => clearTimeout(timer.current);
    }, []);
    const jump = (key) => {
        document.getElementById(`hub-${key}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setLit(key);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setLit(null), 1800);
    };

    return (
        <LandingShell bottomPad>
            <section aria-labelledby="hub-h" className="border-b border-line/70 bg-canvas">
                <div className="mx-auto max-w-6xl px-4 pb-8 pt-8 sm:pt-12">
                    <Kicker>{L('সেবা নিন · সেবা দিন', 'Get care · give care')}</Kicker>
                    <h1 id="hub-h" className="font-display mt-3 text-[2.1rem] leading-tight text-ink sm:text-[2.8rem]">{L('কার জন্য কী আছে', 'What’s here for you')}</h1>
                    <p className="mt-3 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
                        {L('আপনি কে বাছুন — এখানে কী করতে পারবেন, কীভাবে আয় বা লাভ, খরচ কত আর কী লাগবে, এক নজরে।', 'Pick who you are — what you can do here, how you earn or gain, what it costs and what you need, at a glance.')}
                    </p>
                    <div className="no-scrollbar -mx-4 mt-5 flex gap-2 overflow-x-auto px-4 pb-1 sm:flex-wrap" role="group" aria-label={L('আপনি কে?', 'Who are you?')}>
                        {roles.map((r) => (
                            <button key={r.key} type="button" onClick={() => jump(r.key)} className="press inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-white px-4 text-[14px] font-medium text-ink ring-1 ring-line hover:ring-brand-300">
                                <r.icon className="h-4 w-4 text-brand-700" /> {t(r.label)}
                            </button>
                        ))}
                    </div>
                </div>
            </section>

            <section aria-label={L('ভূমিকা অনুযায়ী', 'By role')} className="mx-auto max-w-6xl px-4 py-8 sm:py-12">
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {roles.map((r) => (
                        <RoleCard key={r.key} r={r} hub={ROLE_HUB[r.key]} lit={lit === r.key} />
                    ))}
                </div>
            </section>

            <section aria-label={L('সাহায্য', 'Help')} className="mx-auto max-w-6xl px-4 pb-14">
                <div className="flex flex-col gap-3 rounded-3xl bg-brand-50 p-5 ring-1 ring-brand-100 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                        <div className="text-[17px] font-semibold text-brand-900">{L('কোনটা আপনার জন্য, বুঝতে পারছেন না?', 'Not sure which is for you?')}</div>
                        <p className="text-sm text-brand-800">{L('WhatsApp-এ লিখুন — বাংলায় বুঝিয়ে দেব, সেটআপও করে দেব।', 'Message us on WhatsApp — we’ll explain in Bangla and set it up for you.')}</p>
                    </div>
                    <div className="flex gap-2">
                        <a href={supportWhatsApp(L('আসসালামু আলাইকুম। NKPharmix-এ কোনটা আমার জন্য, জানতে চাই।', 'Hello, I’d like to know which NKPharmix option fits me.'))} target="_blank" rel="noreferrer" className="press inline-flex h-12 flex-1 items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 px-4 font-semibold text-white hover:bg-emerald-700 sm:flex-none">
                            <MessageCircle className="h-4.5 w-4.5" /> WhatsApp
                        </a>
                        <Link to="/tour" className="press inline-flex h-12 flex-1 items-center justify-center gap-1.5 rounded-2xl bg-white px-4 font-semibold text-brand-800 ring-1 ring-brand-200 sm:flex-none">
                            <Compass className="h-4.5 w-4.5" /> {L('ডেমো ট্যুর', 'Demo tour')}
                        </Link>
                    </div>
                </div>
            </section>
        </LandingShell>
    );
}

function RoleCard({ r, hub, lit }) {
    const { t, L } = useT();
    if (!hub) return null;
    const earn = hub.earnKind === 'earn';
    return (
        <article id={`hub-${r.key}`} aria-labelledby={`hub-${r.key}-h`} className={cx('flex scroll-mt-24 flex-col rounded-3xl bg-white p-5 shadow-card ring-1 transition-shadow', lit ? 'ring-2 ring-brand-500' : 'ring-line')}>
            <div className="flex items-start gap-3">
                <span className={cx('grid h-12 w-12 shrink-0 place-items-center rounded-2xl ring-4', r.tone)}>
                    <r.icon className="h-6 w-6" />
                </span>
                <div className="min-w-0">
                    <h2 id={`hub-${r.key}-h`} className="text-[19px] font-bold leading-snug">{t(r.label)}</h2>
                    <p className="text-[13px] leading-snug text-muted">{t(r.promise)}</p>
                </div>
            </div>

            <div className="mt-4 text-xs font-semibold text-slate-500">{L('যা করতে পারবেন', 'What you can do')}</div>
            <ul className="mt-1.5 space-y-1.5 text-[14px] text-slate-700">
                {hub.do.map((x) => (
                    <li key={x[0]} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> {t(x)}
                    </li>
                ))}
            </ul>

            <div className={cx('mt-4 rounded-2xl p-3', earn ? 'bg-emerald-50 ring-1 ring-emerald-200' : 'bg-sky-50 ring-1 ring-sky-200')}>
                <div className={cx('flex items-center gap-1.5 text-xs font-semibold', earn ? 'text-emerald-800' : 'text-sky-800')}>
                    {earn ? <Wallet className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
                    {earn ? L('কীভাবে আয় বাড়বে', 'How you earn') : L('যা লাভ', 'What you gain')}
                </div>
                <p className={cx('mt-1 text-[14px] leading-snug', earn ? 'text-emerald-900' : 'text-sky-900')}>{t(hub.earn)}</p>
            </div>

            <dl className="mt-3 grid grid-cols-2 gap-2 text-[13px]">
                <div className="rounded-2xl bg-canvas p-2.5">
                    <dt className="flex items-center gap-1 text-xs font-semibold text-slate-500"><Receipt className="h-3.5 w-3.5" /> {L('খরচ', 'Cost')}</dt>
                    <dd className="mt-0.5 leading-snug text-ink">{t(hub.cost)}</dd>
                </div>
                <div className="rounded-2xl bg-canvas p-2.5">
                    <dt className="flex items-center gap-1 text-xs font-semibold text-slate-500"><BadgeCheck className="h-3.5 w-3.5" /> {L('যা লাগবে', 'You need')}</dt>
                    <dd className="mt-0.5 leading-snug text-ink">{t(hub.need)}</dd>
                </div>
            </dl>

            <div className="mt-auto grid grid-cols-[1fr_auto] gap-2 pt-4">
                <Link to={`/join?as=${r.key}`} className="press flex h-12 items-center justify-center gap-1.5 rounded-2xl bg-brand-700 px-3 text-[15px] font-semibold text-white hover:bg-brand-800">
                    {t(hub.join)} <ArrowRight className="h-4 w-4 shrink-0" />
                </Link>
                <Link to={`/for/${r.key}`} className="press flex h-12 items-center justify-center rounded-2xl px-3.5 text-sm font-semibold text-brand-800 ring-1 ring-brand-200 hover:bg-brand-50">
                    {L('বিস্তারিত', 'Details')}
                </Link>
            </div>
        </article>
    );
}
