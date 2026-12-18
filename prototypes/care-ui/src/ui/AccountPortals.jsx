// "আমার NK অ্যাকাউন্ট": one account, every portal. Shows what is on (open / its community page) and turns on more
// portals for free with one or two fields — no second signup. Used on the community and patient "আমি" pages.

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { HeartPulse, Stethoscope, Sprout, Store, Truck, FlaskConical, Users, Plus, ArrowRight, BadgeCheck, Clock, X } from 'lucide-react';
import { useStore } from '../mock/store';
import { Button, Field, Input, confirmAsk } from './kit';
import { cx } from '../lib/format';
import { PORTALS, portalOf, accountOfKey, pageUrl, DOCTOR_TYPES, doctorType } from '../lib/account';

export const PORTAL_ICON = { patient: HeartPulse, doctor: Stethoscope, rural: Sprout, pharmacy: Store, supplier: Truck, lab: FlaskConical, partner: Users };
const PLAN_BN = { free: 'ফ্রি', trial: '১৪ দিন ফ্রি', starter: 'Starter', pro: 'Pro', enterprise: 'Enterprise' };
// English for the lib/account lists (UI only) — picked at render; lib/account keeps its Bangla.
const PORTAL_EN = {
    patient: { name: 'Patient & family', short: 'Patient', free: 'Serials, medicine search, reminders, family care — all free' },
    doctor: { name: 'Doctor', short: 'Doctor', free: 'Free: profile, serials, prescriptions, 20 SMS a month', check: 'Checked against the BM&DC number' },
    rural: { name: 'Healthcare provider', short: 'Healthcare provider', free: 'Free: refer patients, specialist advice, 20 SMS a month' },
    pharmacy: { name: 'Pharmacy', short: 'Pharmacy', free: '14 days of every feature free, then pick a plan', check: 'Checked from the drug licence' },
    supplier: { name: 'Supplier / company', short: 'Supplier', free: 'Free: catalogue, taking shop orders', check: 'Checked from the trade licence' },
    lab: { name: 'Lab & diagnostic', short: 'Lab', free: 'Free: show test prices, take bookings', check: 'Checked from the licence' },
    partner: { name: 'Area partner', short: 'Partner', free: 'Free: earn by adding shops' },
};
const DTYPE_EN = {
    mbbs: { name: 'MBBS / specialist', paper: 'prescription', check: 'Checked against the BM&DC number' },
    dental: { name: 'Dentist (BDS)', paper: 'prescription', check: 'Checked against the BM&DC number' },
    rural: { name: 'Healthcare provider', paper: 'advice sheet', check: 'Checked from the certificate' },
};
const FIELD_EN = { specialty: { label: 'Department', ph: 'Medicine / Child / Gynae' }, bmdc: { label: 'BM&DC number' }, org: { label: 'Name of the place' } };
const FIELD_EN_RURAL = { bmdc: { label: 'Training / certificate', ph: 'LMAF, RMP, paramedic…' }, org: { label: 'Chamber or shop name' } };
const PLAN_EN = { free: 'Free', trial: '14 days free', starter: 'Starter', pro: 'Pro', enterprise: 'Enterprise' };

/** forKey: whose account (a portal passes its own community key; default = the current community identity). */
export default function AccountPortals({ className, forKey }) {
    const st = useStore();
    const { L } = st;
    const navigate = useNavigate();
    const acc = accountOfKey(st, forKey || st.com_me);
    const [adding, setAdding] = useState(null);
    const [info, setInfo] = useState({});
    const [err, setErr] = useState(false);
    const [dtype, setDtype] = useState('mbbs');
    if (!acc) return null;

    const have = new Set(acc.roles.map((r) => r.portal));
    // one "ডাক্তার / চিকিৎসক" chip (the type is picked inside) — none once the account has either doctor role
    const isDoc = have.has('doctor') || have.has('rural');
    const more = PORTALS.filter((p) => p.key !== 'rural' && !have.has(p.key) && !(p.key === 'doctor' && isDoc));
    // the doctor chip + its type → real role, fields, checks, page kind
    const dt = adding === 'doctor' ? doctorType(dtype) : null;
    const PE = !adding ? null : dt ? { ...PORTAL_EN[dt.portal], name: DTYPE_EN[dt.k]?.name, check: DTYPE_EN[dt.k]?.check, ...(dt.k === 'rural' ? {} : { free: `Free: profile, serials, ${DTYPE_EN[dt.k]?.paper}, 20 SMS a month` }) } : PORTAL_EN[adding] || {};
    const fieldEn = (k) => ((dt?.k === 'rural' || adding === 'rural') && FIELD_EN_RURAL[k]) || FIELD_EN[k] || {};
    const P = !adding ? null : dt ? { ...portalOf(dt.portal), bn: dt.bn, ask: dt.ask, check: dt.check, page: dt.page, ...(dt.k === 'rural' ? {} : { free: `ফ্রি: প্রোফাইল, সিরিয়াল, ${dt.paper}, মাসে ২০ SMS` }) } : portalOf(adding);
    const open = (portal) => {
        const to = st.acc_use(acc.id, portal);
        if (to) navigate(to);
    };
    const add = (e) => {
        e.preventDefault();
        if (P.ask.some((f) => !String(info[f.k] || '').trim())) return setErr(true);
        st.acc_addPortal(acc.id, dt ? dt.portal : adding, { ...info, ...(dt ? { dtype: dt.k } : {}) });
        setAdding(null);
        setInfo({});
        setErr(false);
    };
    const name = acc.name || st.patients?.find((x) => `pt:${x.id}` === acc.personKey)?.name;

    return (
        <section className={cx('rounded-3xl bg-white p-4 ring-1 ring-line', className)} aria-labelledby="acc-h">
            <div className="flex items-baseline justify-between gap-2">
                <h2 id="acc-h" className="text-[17px] font-semibold">{L('আমার NK অ্যাকাউন্ট', 'My NK account')}</h2>
                <span className="text-xs tabular-nums text-muted">{acc.memberCode}</span>
            </div>
            <p className="mt-0.5 text-sm text-muted">{[name, acc.phone].filter(Boolean).join(' · ')} — {L('একটা অ্যাকাউন্টেই সব', 'everything on one account')}</p>

            <ul className="mt-3 space-y-2">
                {acc.roles.map((r) => {
                    const p = portalOf(r.portal);
                    const Icon = PORTAL_ICON[r.portal];
                    const on = st.com_me === r.comKey;
                    return (
                        <li key={r.portal} className={cx('flex items-center gap-3 rounded-2xl p-2.5 ring-1', on ? 'bg-brand-50 ring-brand-200' : 'ring-line')}>
                            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-brand-700 ring-1 ring-line"><Icon className="h-5 w-5" /></span>
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-[15px] font-medium">{r.dtype ? L(doctorType(r.dtype).bn, DTYPE_EN[doctorType(r.dtype).k]?.name) : L(p.bn, PORTAL_EN[r.portal]?.name)}</span>
                                <span className="flex items-center gap-1 text-xs text-muted">
                                    {r.status === 'checking' ? <><Clock className="h-3 w-3 text-amber-600" /> {L('যাচাই চলছে', 'Being checked')}</> : <><BadgeCheck className="h-3 w-3 text-emerald-600" /> {L('চালু', 'On')}</>}
                                    {' · '}{L(PLAN_BN[r.plan], PLAN_EN[r.plan]) || r.plan}
                                    {' · '}<Link to={pageUrl(r.comKey)} className="font-medium text-brand-700">{p.page ? L('পেজ', 'Page') : L('প্রোফাইল', 'Profile')}</Link>
                                </span>
                            </span>
                            <Button size="sm" variant={on ? 'primary' : 'soft'} onClick={() => open(r.portal)}>
                                {L('খুলুন', 'Open')} <ArrowRight className="h-4 w-4" />
                            </Button>
                        </li>
                    );
                })}
            </ul>

            {more.length > 0 && !adding && (
                <>
                    <div className="mt-4 text-sm font-medium">{L('আর কিছুও করেন? ফ্রিতে চালু করুন', 'Do something else too? Turn it on free')}</div>
                    <div className="mt-2 flex flex-wrap gap-2">
                        {more.map((p) => {
                            const Icon = PORTAL_ICON[p.key];
                            return (
                                <button key={p.key} type="button" onClick={() => setAdding(p.key)} className="press inline-flex min-h-11 items-center gap-1.5 rounded-full bg-canvas px-3.5 text-sm ring-1 ring-line hover:ring-brand-400">
                                    <Icon className="h-4 w-4 text-brand-700" /> {p.key === 'doctor' ? L('ডাক্তার / চিকিৎসক', 'Doctor / healthcare provider') : L(p.short, PORTAL_EN[p.key]?.short)} <Plus className="h-3.5 w-3.5 text-muted" />
                                </button>
                            );
                        })}
                    </div>
                </>
            )}

            {adding && (
                <form onSubmit={add} className="mt-4 rounded-2xl bg-canvas p-3 ring-1 ring-line">
                    <div className="flex items-start justify-between gap-2">
                        <div>
                            <div className="font-semibold">{L(`${P.bn} চালু করুন`, `Turn on ${PE.name || P.bn}`)}</div>
                            <div className="text-xs text-muted">{L(P.free, PE.free)}</div>
                        </div>
                        <button type="button" aria-label={L('বন্ধ', 'Close')} onClick={() => setAdding(null)} className="grid h-9 w-9 place-items-center rounded-full hover:bg-white"><X className="h-4 w-4" /></button>
                    </div>
                    {dt && (
                        <div role="radiogroup" aria-label={L('কোন ধরনের চিকিৎসক', 'Which kind of practitioner')} className="mt-3 flex flex-wrap gap-1.5">
                            {DOCTOR_TYPES.map((t) => (
                                <button key={t.k} type="button" role="radio" aria-checked={dtype === t.k} onClick={() => { setDtype(t.k); setInfo({}); setErr(false); }} className={cx('min-h-9 rounded-lg px-2.5 text-xs font-medium ring-1', dtype === t.k ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white ring-line')}>
                                    {L(t.bn, DTYPE_EN[t.k]?.name)}
                                </button>
                            ))}
                        </div>
                    )}
                    <div className="mt-3 space-y-2">
                        {P.ask.map((f) => (
                            <Field key={f.k} label={L(f.bn, fieldEn(f.k).label)}>
                                <Input value={info[f.k] || ''} placeholder={L(f.ph, fieldEn(f.k).ph)} onChange={(e) => { setErr(false); setInfo({ ...info, [f.k]: e.target.value }); }} />
                            </Field>
                        ))}
                        {err && <p className="text-sm text-rose-600">{L('ঘরগুলো লিখে দিন', 'Please fill in the fields')}</p>}
                        {!P.ask.length && <p className="text-sm text-muted">{L('নতুন কিছু লিখতে হবে না — আপনার নাম আর ফোন দিয়েই চলবে।', 'Nothing new to fill in — your name and phone are enough.')}</p>}
                    </div>
                    <p className="mt-2 text-xs text-muted">
                        {dt && L(`কাগজের নাম: ${dt.paper}। `, `Paper name: ${DTYPE_EN[dt.k]?.paper || dt.paper}. `)}
                        {P.page ? L('কমিউনিটিতে আপনার পেজ নিজে থেকে তৈরি হবে।', 'Your community page is made by itself.') : L('কমিউনিটিতে আপনার একই প্রোফাইল থাকবে।', 'Your same profile shows in the community.')}
                        {P.check ? L(` ${P.check}।`, ` ${PE.check || P.check}.`) : ''}
                    </p>
                    <Button type="submit" className="mt-3 w-full">{L('চালু করুন', 'Turn on')}</Button>
                </form>
            )}

            <DeleteAccount acc={acc} />
        </section>
    );
}

/**
 * "অ্যাকাউন্ট মুছে ফেলার অনুরোধ" (promised on the privacy page) — a quiet text button, a plain confirm, then the
 * pending line with "বাতিল করুন". Support deletes within 30 days; records the law makes us keep stay.
 */
function DeleteAccount({ acc }) {
    const st = useStore();
    const { L } = st;
    const pending = (st.acc_deleteRequests || []).find((r) => r.accountId === acc.id && r.status === 'pending');
    const ask = async () => {
        const yes = await confirmAsk({
            title: L('অ্যাকাউন্ট মুছে ফেলবেন?', 'Delete your account?'),
            tone: 'danger',
            confirmText: L('হ্যাঁ, অনুরোধ পাঠান', 'Yes, send the request'),
            cancelText: L('না, থাক', 'No, keep it'),
            body: (
                <ul className="list-disc space-y-1 pl-4">
                    <li>{L('৩০ দিনের মধ্যে আপনার অ্যাকাউন্ট, প্রোফাইল ও সব পোর্টাল মুছে ফেলা হবে।', 'Your account, profile and all portals are deleted within 30 days.')}</li>
                    <li>{L('আইনে যে হিসাব রাখতে হয় (যেমন কেনাবেচার রসিদ), শুধু সেটুকু থাকবে — আপনার নাম ছাড়া।', 'Only the records the law requires (such as sale receipts) stay — without your name.')}</li>
                    <li>{L('আগে দরকারি প্রেসক্রিপশন ও রিপোর্ট ফোনে নামিয়ে নিন।', 'Download the prescriptions and reports you need first.')}</li>
                    <li>{L('৩০ দিনের মধ্যে মত বদলালে এখান থেকেই বাতিল করা যাবে।', 'Change your mind within 30 days and cancel it right here.')}</li>
                </ul>
            ),
        });
        if (yes) st.acc_requestDelete(acc.id);
    };
    if (pending)
        return (
            <p className="mt-4 rounded-2xl bg-rose-50 p-3 text-sm text-rose-800 ring-1 ring-rose-100">
                {L('মোছার অনুরোধ পাঠানো হয়েছে · ৩০ দিনের মধ্যে মোছা হবে ·', 'Delete request sent · deleted within 30 days ·')}{' '}
                <button type="button" onClick={() => st.acc_cancelDelete(pending.id)} className="min-h-9 font-semibold underline underline-offset-2">
                    {L('বাতিল করুন', 'Cancel it')}
                </button>
            </p>
        );
    return (
        <button type="button" onClick={ask} className="mt-4 min-h-10 text-sm text-muted underline decoration-line underline-offset-2 hover:text-rose-700">
            {L('অ্যাকাউন্ট মুছে ফেলার অনুরোধ', 'Request account deletion')}
        </button>
    );
}
