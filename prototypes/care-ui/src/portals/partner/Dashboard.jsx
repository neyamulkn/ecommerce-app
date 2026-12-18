// Partner dashboard — leads, conversions, commission this month, target progress, next visits.

import { Link } from 'react-router-dom';
import { UserPlus, Coins, TrendingUp, CalendarDays, ChevronRight, Plus, Phone, Banknote } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Card, EmptyState, LinkButton, PageHeader, SectionTitle, StatusBadge } from '../../ui/kit';
import GlanceCards from '../../ui/GlanceCards';
import { taka, fmtDate, fmtNum, daysFromNow, localDay } from '../../lib/format';
import { STEPS, STEP_STATUS, ONBOARDING, ONBOARDING_HINT, thisMonth, payoutBalance } from './util';
import IncomeCard from './IncomeCard';

const todayKey = () => localDay();
const lastTouch = (l) => [l.at, ...(l.notes || []).map((x) => x.at)].filter(Boolean).sort().pop();
const daysSince = (iso) => (iso ? Math.floor((Date.now() - new Date(iso)) / 864e5) : 99);

/**
 * আজকের কাজ — the field partner's day in one list, most money-moving first:
 *   ট্রায়ালের দোকান → setup বাকি (a shop that sells on day 1 pays) · আজকের / পেরিয়ে যাওয়া ভিজিট · ৭ দিন চুপ থাকা লিড ·
 *   তোলা যাবে এমন কমিশন. Each row: call, "পরের ধাপে →", open.
 */
function TodayWork({ s }) {
    const { ptn_leads: leads, ptn_setLeadStatus, ptn_addNote, bizUpdate, L } = s;
    const rows = [];
    // "পরের ধাপে" = the visit is done: stage moves, a note is written (counts as done today), next visit in 3 days.
    const moveOn = (l, to) => {
        ptn_setLeadStatus(l.id, to);
        ptn_addNote(l.id, `ধাপ বদল: ${STEP_STATUS[to]?.bn}`);
        if (to !== 'paid') bizUpdate('ptn_leads', l.id, { nextVisit: daysFromNow(3) });
    };
    leads
        .filter((l) => l.status === 'trial' && l.onboarding)
        .forEach((l) => {
            const next = Object.keys(ONBOARDING).find((k) => !l.onboarding[k]);
            if (next) rows.push({ key: `ob-${l.id}`, l, pri: 0, tone: 'amber', t: `${l.name} — ${ONBOARDING[next]} বাকি`, sub: ONBOARDING_HINT[next] });
        });
    leads
        .filter((l) => l.status !== 'paid' && l.nextVisit && l.nextVisit <= todayKey() && !rows.some((r) => r.l.id === l.id))
        .forEach((l) => rows.push({ key: `v-${l.id}`, l, pri: 1, tone: l.nextVisit < todayKey() ? 'red' : 'brand', t: `${l.name} — ${l.nextVisit < todayKey() ? 'ভিজিটের দিন পেরিয়ে গেছে' : 'আজ ভিজিট'}`, sub: `${l.area} · ${STEP_STATUS[l.status]?.bn}`, step: true }));
    leads
        .filter((l) => ['contacted', 'demo'].includes(l.status) && daysSince(lastTouch(l)) >= 7 && !(l.nextVisit && l.nextVisit <= todayKey()))
        .forEach((l) => rows.push({ key: `s-${l.id}`, l, pri: 2, tone: 'slate', t: `${l.name} — ${daysSince(lastTouch(l))} দিন কথা হয়নি`, sub: `${l.area} · একটা ফোন করে খোঁজ নিন`, step: true }));
    rows.sort((a, b) => a.pri - b.pri);
    const bal = payoutBalance(s);
    const doneToday = leads.filter((l) => (l.notes || []).some((x) => String(x.at).slice(0, 10) === todayKey())).length;
    const pct = rows.length + doneToday ? Math.round((doneToday / (rows.length + doneToday)) * 100) : 100;
    const nextOf = (st) => STEPS[Math.min(STEPS.length - 1, STEPS.findIndex((x) => x.value === st) + 1)]?.value;
    return (
        <Card data-tour="ptn-today" className="anim-rise mb-4 p-4">
            <div className="flex items-center justify-between gap-3">
                <div>
                    <h2 className="font-semibold">{L('আজকের কাজ', "Today's work")}</h2>
                    <p className="text-xs text-muted">{rows.length ? `${fmtNum(rows.length)}টা বাকি · আজ ${fmtNum(doneToday)}টা দোকানে কথা হয়েছে` : 'আজকের সব কাজ শেষ — নতুন দোকান খুঁজুন'}</p>
                    <Link to="/partner/today" className="inline-flex min-h-9 items-center text-xs font-medium text-brand-700">
                        আজ কী হলো · কাল কী আছে →
                    </Link>
                </div>
                <div className="text-lg font-semibold tabular-nums text-brand-700">{fmtNum(pct)}%</div>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                <div className="progress-fill h-full rounded-full bg-brand-600" style={{ width: `${pct}%` }} />
            </div>
            <ul className="mt-3 space-y-2">
                {rows.slice(0, 3).map((r, i) => (
                    <li key={r.key} className={`rounded-xl p-3 ring-1 ${i === 0 ? 'bg-amber-50 ring-amber-200' : 'ring-line'}`}>
                        <div className="flex items-start gap-2">
                            <div className="min-w-0 flex-1">
                                {i === 0 && <div className="text-[11px] font-semibold text-amber-800">আগে এটা</div>}
                                <div className="text-sm font-medium">{r.t}</div>
                                <div className="text-xs text-muted">{r.sub}</div>
                            </div>
                            <StatusBadge status={r.l.status} map={STEP_STATUS} />
                        </div>
                        <div className="mt-2 flex flex-wrap gap-2">
                            <a href={`tel:${String(r.l.phone || '').replace(/\D/g, '')}`} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-white px-3 text-sm ring-1 ring-line">
                                <Phone className="h-4 w-4" /> কল
                            </a>
                            {/* "টাকা দিয়েছে" comes from the shop's payment, never from this button */}
                            {r.step && nextOf(r.l.status) !== r.l.status && nextOf(r.l.status) !== 'paid' && (
                                <button type="button" onClick={() => moveOn(r.l, nextOf(r.l.status))} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-brand-700 px-3 text-sm font-medium text-white">
                                    পরের ধাপে: {STEP_STATUS[nextOf(r.l.status)]?.bn} <ChevronRight className="h-4 w-4" />
                                </button>
                            )}
                            <Link to={r.l.status === 'trial' ? '/partner/pharmacies' : `/partner/leads?open=${r.l.id}`} className="inline-flex min-h-10 items-center rounded-xl px-3 text-sm text-brand-700">
                                খুলুন
                            </Link>
                        </div>
                    </li>
                ))}
            </ul>
            {/* home shows the first 3 (call / next step right here); the whole day lives on its own page */}
            {rows.length > 3 && (
                <Link to="/partner/today" className="mt-2 inline-flex min-h-10 items-center text-sm font-medium text-brand-700">
                    আরও {fmtNum(rows.length - 3)}টা কাজ — আজকের পাতায় →
                </Link>
            )}
            {bal > 0 && (
                <Link to="/partner/payouts" className="mt-3 flex min-h-12 items-center gap-2 rounded-xl bg-emerald-50 px-3 text-sm text-emerald-900 ring-1 ring-emerald-200">
                    <Banknote className="h-5 w-5 shrink-0" />
                    <span className="min-w-0 flex-1"><b>{taka(bal)}</b> কমিশন তোলা যাবে — bKash-এ নিন</span>
                    <ChevronRight className="h-4 w-4" />
                </Link>
            )}
        </Card>
    );
}

export default function Dashboard() {
    const s = useStore();
    const { ptn_leads: leads, ptn_commissions, ptn_profile: p, L } = s;
    const paidThisMonth = leads.filter((l) => l.status === 'paid' && thisMonth(l.paidAt)).length;
    const commMonth = ptn_commissions.filter((c) => thisMonth(c.at)).reduce((a, c) => a + c.amount, 0);
    const pendingComm = ptn_commissions.filter((c) => c.status === 'pending').reduce((a, c) => a + c.amount, 0);
    const open = leads.filter((l) => l.status !== 'paid');
    const visits = leads.filter((l) => l.nextVisit && l.status !== 'paid').sort((a, b) => a.nextVisit.localeCompare(b.nextVisit));
    const n = (v) => fmtNum(v);
    const linkCls = 'rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500';

    return (
        <div>
            <PageHeader title={L(`সালাম, ${p.name.split(' ')[0]} ভাই`, `Hello ${p.name}`)} en="Partner home" subtitle={`${p.code} · ${p.territory}`} primary={{ label: 'নতুন লিড', icon: Plus, to: '/partner/leads?add=1' }} />

            <TodayWork s={s} />

            {/* the month's money + the next bonus to aim for (replaces the old plain target bar) */}
            <IncomeCard link />

            {/* the month in four numbers — each opens its page */}
            <GlanceCards
                items={[
                    { key: 'open', to: '/partner/leads', icon: UserPlus, tone: 'brand', n: open.length, label: 'খোলা লিড', sub: `${n(visits.length)}টায় ভিজিট ঠিক করা` },
                    { key: 'paid', to: '/partner/leads?tab=paid', icon: TrendingUp, tone: 'green', n: paidThisMonth, label: 'টাকা দিয়েছে (মাস)', sub: 'এই মাসে প্ল্যান নিয়েছে' },
                    { key: 'comm', to: '/partner/commissions', icon: Coins, tone: 'violet', value: taka(commMonth), label: 'কমিশন (মাস)', sub: pendingComm ? `${taka(pendingComm)} অনুমোদন বাকি` : 'সব অনুমোদিত' },
                    { key: 'payout', to: '/partner/payouts', icon: Banknote, tone: 'green', value: taka(payoutBalance(s)), label: 'তোলা যাবে', sub: 'bKash-এ নিন' },
                ]}
            />

            <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <Card className="p-4">
                    <SectionTitle>লিড কোন ধাপে</SectionTitle>
                    <div className="space-y-1">
                        {STEPS.map((st) => {
                            const c = leads.filter((l) => l.status === st.value).length;
                            return (
                                <Link key={st.value} to={`/partner/leads?tab=${st.value}`} className="flex min-h-11 items-center gap-3 rounded-xl px-1 hover:bg-slate-50">
                                    <span className="w-28 shrink-0 text-sm">{st.label}</span>
                                    <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand-600" style={{ width: `${(c / Math.max(1, leads.length)) * 100}%` }} /></div>
                                    <span className="w-6 text-right text-sm tabular-nums">{n(c)}</span>
                                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                                </Link>
                            );
                        })}
                    </div>
                </Card>
                <Card className="p-4">
                    <SectionTitle action={<LinkButton to="/partner/leads" arrow>সব লিড</LinkButton>}>
                        <span className="flex items-center gap-1.5"><CalendarDays className="h-4 w-4" /> পরের ভিজিট</span>
                    </SectionTitle>
                    {visits.length === 0 && <EmptyState compact tone="slate" icon={CalendarDays} title="কোনো ভিজিট ঠিক করা নেই" text="লিড খুলে “পরের ভিজিট” তারিখ দিন — এখানে মনে করিয়ে দেবে।" />}
                    <div className="divide-y divide-line">
                        {visits.map((l) => (
                            <Link key={l.id} to={`/partner/leads?open=${l.id}`} className="flex min-h-12 items-center gap-2 py-2.5 text-sm">
                                <div className="min-w-0 flex-1">
                                    <div className="truncate font-medium">{l.name}</div>
                                    <div className="text-xs text-muted">{l.area} · {fmtDate(l.nextVisit)}</div>
                                </div>
                                <StatusBadge status={l.status} map={STEP_STATUS} />
                                <ChevronRight className="h-4 w-4 text-slate-400" />
                            </Link>
                        ))}
                    </div>
                </Card>
            </div>
            <p className="mt-4 text-xs text-muted">ফার্মেসি টাকা দেওয়ার পরেই কমিশন — ট্রায়ালে কমিশন নেই। পুরস্কার শুধু প্ল্যাটফর্মে সাইনআপ/সাবস্ক্রিপশনের জন্য, রোগী ভিজিট প্রতি কখনো নয়।</p>
        </div>
    );
}
