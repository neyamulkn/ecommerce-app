// Blood & emergency help, local health alerts, events & health camps, medically reviewed articles.

import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Droplet, Siren, CalendarDays, BookOpenCheck, BadgeCheck, HandHeart, Plus, Phone, Clock, MapPin, Users, CheckCircle2, Send, ChevronDown, ChevronUp, Video, Tent, ShieldCheck, Share2 } from 'lucide-react';
import { Badge, Button, Field, FormDrawer, Input, Select, QtyStepper } from '../../ui/kit';
import { cx, localDay } from '../../lib/format';
import { C, AREAS, BLOOD_GROUPS, matchDonors, who, ago, until, bn, dateBn } from './lib';
import { useCom, Switch, EmptyHint } from './ui';

const Textarea = (p) => <textarea {...p} className="min-h-24 w-full rounded-xl border border-line p-3 text-[15px] outline-none focus:border-brand-500" />;

function GroupPicker({ value, onChange }) {
    return (
        <div className="grid grid-cols-4 gap-2">
            {BLOOD_GROUPS.map((g) => (
                <button key={g} type="button" onClick={() => onChange(g)} className={cx('h-14 rounded-2xl text-lg font-bold ring-1 transition active:scale-95', value === g ? 'bg-rose-600 text-white ring-rose-600' : 'bg-white text-rose-700 ring-rose-200')}>
                    {g}
                </button>
            ))}
        </div>
    );
}

/* ---------- Blood ---------- */

const NEED_BY = [
    { value: 6 * 60, label: '৬ ঘণ্টার মধ্যে' },
    { value: 12 * 60, label: 'আজকের মধ্যে' },
    { value: 24 * 60, label: 'আগামীকাল' },
    { value: 48 * 60, label: '২ দিনের মধ্যে' },
];

function BloodRequestSheet({ open, onClose }) {
    const { st, me } = useCom();
    const [f, setF] = useState({ group: '', bags: 1, hospital: '', area: me.area === 'Online' ? 'Mirpur 10' : me.area, need: 360, reason: '', contact: '' });
    const set = (p) => setF((x) => ({ ...x, ...p }));
    // returns false → FormDrawer stays open
    const submit = () => {
        if (!f.group) return (st.notify('রক্তের গ্রুপ বাছুন', 'error'), false);
        if (!f.hospital.trim()) return (st.notify('হাসপাতালের নাম লিখুন', 'error'), false);
        if (f.contact.replace(/\D/g, '').length < 11) return (st.notify('সঠিক মোবাইল নম্বর দিন', 'error'), false);
        const masked = f.contact.replace(/\D/g, '').replace(/^(\d{5})\d{3}(\d{3})$/, '$1-xxx-$2');
        st.com_bloodRequest({ group: f.group, bags: f.bags, hospital: f.hospital.trim(), area: f.area, needBy: new Date(Date.now() + f.need * 60000).toISOString(), reason: f.reason.trim(), contact: masked });
    };
    return (
        <FormDrawer open={open} onClose={onClose} title="রক্তের অনুরোধ" saveText="অনুরোধ প্রকাশ করুন" dirty={!!(f.group || f.hospital.trim() || f.contact.trim() || f.reason.trim())} onSave={submit}>
            <div className="space-y-4">
                <div><div className="mb-1.5 text-[13px] font-medium text-slate-700">রক্তের গ্রুপ</div><GroupPicker value={f.group} onChange={(g) => set({ group: g })} /></div>
                <div className="grid grid-cols-2 gap-3">
                    <div><div className="mb-1 text-[13px] font-medium text-slate-700">কত ব্যাগ</div><QtyStepper value={f.bags} onChange={(v) => set({ bags: Math.max(1, v) })} /></div>
                    <Field label="কখনের মধ্যে"><Select className="h-12" value={f.need} onChange={(e) => set({ need: Number(e.target.value) })}>{NEED_BY.map((n) => <option key={n.value} value={n.value}>{n.label}</option>)}</Select></Field>
                </div>
                <Field label="হাসপাতাল"><Input value={f.hospital} onChange={(e) => set({ hospital: e.target.value })} placeholder="যেমন: ডেল্টা মেডিকেল কলেজ হাসপাতাল" /></Field>
                <Field label="এলাকা"><Select value={f.area} onChange={(e) => set({ area: e.target.value })}>{[...new Set([f.area, ...AREAS])].map((a) => <option key={a}>{a}</option>)}</Select></Field>
                <Field label="যোগাযোগের নম্বর" hint="সবাই নম্বরের শুধু শেষ কয়েক ঘর দেখবে; যে ডোনার রাজি হবেন শুধু তিনি পুরো নম্বর পাবেন"><Input inputMode="tel" value={f.contact} onChange={(e) => set({ contact: e.target.value })} placeholder="01XXXXXXXXX" /></Field>
                <Field label="কারণ (ঐচ্ছিক)"><Input value={f.reason} onChange={(e) => set({ reason: e.target.value })} placeholder="যেমন: অপারেশন, থ্যালাসেমিয়া" /></Field>
            </div>
        </FormDrawer>
    );
}

function DonorSheet({ open, onClose }) {
    const { st, me, key } = useCom();
    const mine = st.com_donors.find((d) => d.key === key);
    const [f, setF] = useState({ group: mine?.group || '', area: mine?.area || (me.area === 'Online' ? 'Mirpur 10' : me.area), available: mine?.available ?? true });
    return (
        <FormDrawer open={open} onClose={onClose} title="ডোনার প্রোফাইল" saveDisabled={!f.group} onSave={() => st.com_setDonor({ ...f, name: me.name })}>
            <div className="space-y-4">
                <div><div className="mb-1.5 text-[13px] font-medium text-slate-700">আপনার রক্তের গ্রুপ</div><GroupPicker value={f.group} onChange={(g) => setF((x) => ({ ...x, group: g }))} /></div>
                <Field label="এলাকা"><Select value={f.area} onChange={(e) => setF((x) => ({ ...x, area: e.target.value }))}>{[...new Set([f.area, ...AREAS])].map((a) => <option key={a}>{a}</option>)}</Select></Field>
                <div className="flex items-center gap-3 rounded-2xl bg-slate-50 px-3 py-1">
                    <span className="flex-1 text-sm"><b>এখন দিতে পারব</b><span className="block text-xs text-muted">বন্ধ রাখলে অনুরোধ পাবেন না</span></span>
                    <Switch checked={f.available} onChange={(v) => setF((x) => ({ ...x, available: v }))} label="Available" />
                </div>
                <p className="text-xs text-muted">শেষ দানের ৯০ দিন পর আবার মিলবে। আপনার নম্বর কখনো পাবলিক হয় না।</p>
            </div>
        </FormDrawer>
    );
}

/** Share an open blood request (phone share sheet → WhatsApp / Facebook; desktop: copy the link). No phone number in the text. */
async function shareBlood(b, notify) {
    const url = `${window.location.href.split('#')[0]}#${C}/blood`;
    const text = `জরুরি রক্ত দরকার: ${b.group} · ${bn(b.bags)} ব্যাগ · ${b.hospital}, ${b.area} · ${until(b.needBy)} — দিতে পারলে লিংকে "আমি দিতে পারব" চাপুন`;
    try {
        if (navigator.share) return await navigator.share({ title: `${b.group} রক্ত দরকার`, text, url });
        await navigator.clipboard.writeText(`${text}\n${url}`);
        notify?.('লেখা ও লিংক কপি হয়েছে — WhatsApp বা Facebook-এ পেস্ট করুন');
    } catch {
        /* share sheet closed */
    }
}

function BloodCard({ b }) {
    const { st, key } = useCom();
    const [show, setShow] = useState(false);
    const mine = b.author === key;
    const offered = b.offers.some((o) => o.key === key);
    const donors = matchDonors(b, st.com_donors).filter((d) => d.key !== b.author);
    const eligible = donors.filter((d) => d.eligible);
    const urgent = new Date(b.needBy) - Date.now() < 8 * 3600e3;
    const [picking, setPicking] = useState(false);
    // who might have given: people who said "আমি দিতে পারব" (registered donors only), then the closest matched donors
    const offerKeys = b.offers.map((o) => o.key);
    const givers = [...st.com_donors.filter((d) => d.key && offerKeys.includes(d.key)), ...eligible.filter((d) => !offerKeys.includes(d.key)).slice(0, 3)];
    return (
        <div className={cx('overflow-hidden rounded-3xl bg-white ring-1', b.status === 'open' ? (urgent ? 'ring-rose-300' : 'ring-line') : 'opacity-70 ring-line')}>
            <div className="flex gap-3 p-4">
                <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-rose-600 text-2xl font-black text-white">{b.group}</span>
                <div className="min-w-0 flex-1">
                    <div className="text-[16px] font-semibold leading-snug">{b.hospital}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                        <span className="inline-flex items-center gap-0.5"><MapPin className="h-3 w-3" />{b.area}</span>
                        <span>{bn(b.bags)} ব্যাগ</span>
                        <span>{ago(b.at)}</span>
                    </div>
                    {b.status === 'open' ? (
                        <div className={cx('mt-1.5 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold', urgent ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800')}><Clock className="h-3 w-3" /> {until(b.needBy)} দরকার</div>
                    ) : (
                        <Badge tone="green" className="mt-1.5"><CheckCircle2 className="h-3 w-3" /> {b.status === 'fulfilled' ? 'রক্ত পাওয়া গেছে' : 'বন্ধ'}</Badge>
                    )}
                    {b.reason && <p className="mt-1.5 text-sm text-slate-700">{b.reason}</p>}
                </div>
            </div>
            <div className="flex items-center gap-2 border-t border-line px-4 py-2 text-xs text-muted">
                <Users className="h-4 w-4" /> {bn(b.offers.length)} জন দিতে রাজি · {bn(eligible.length)} জন মিলে যাওয়া ডোনার
                <span className="ml-auto">{who(b.author, st).name}</span>
            </div>
            {b.status === 'open' && (
                <div className="space-y-2 px-4 pb-4">
                    {mine ? (
                        <>
                            {b.offers.length > 0 && (
                                <div className="rounded-2xl bg-emerald-50 p-3 text-sm">
                                    {b.offers.map((o) => (
                                        <div key={o.key} className="flex items-center justify-between py-1">
                                            <span>{who(o.key, st).name} · {ago(o.at)}</span>
                                            <a href="tel:01700000000" onClick={() => st.notify(`${who(o.key, st).name}-কে কল হচ্ছে`)} className="inline-flex h-9 items-center gap-1 rounded-lg bg-white px-3 font-medium text-emerald-800 ring-1 ring-emerald-200"><Phone className="h-4 w-4" /> কল</a>
                                        </div>
                                    ))}
                                </div>
                            )}
                            {picking ? (
                                // who gave? → that donor's last donation becomes today (90-day rule)
                                <div className="rounded-2xl bg-slate-50 p-3">
                                    <div className="text-sm font-semibold">কে রক্ত দিলেন?</div>
                                    <div className="mt-2 flex flex-wrap gap-1.5">
                                        {givers.map((g) => (
                                            <button key={g.id} type="button" onClick={() => st.com_bloodStatus(b.id, 'fulfilled', g.id)} className="min-h-10 rounded-xl bg-white px-3 text-sm font-medium ring-1 ring-line hover:ring-emerald-400">
                                                {g.name}
                                            </button>
                                        ))}
                                        <button type="button" onClick={() => st.com_bloodStatus(b.id, 'fulfilled')} className="min-h-10 rounded-xl bg-white px-3 text-sm text-muted ring-1 ring-line">
                                            অন্য কেউ / ব্লাড ব্যাংক
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <div className="grid grid-cols-2 gap-2">
                                    <Button onClick={() => (givers.length ? setPicking(true) : st.com_bloodStatus(b.id, 'fulfilled'))}><CheckCircle2 className="h-4 w-4" /> রক্ত পেয়েছি</Button>
                                    <Button variant="outline" onClick={() => st.com_bloodStatus(b.id, 'closed')}>বাতিল</Button>
                                </div>
                            )}
                        </>
                    ) : (
                        <div className="grid grid-cols-2 gap-2">
                            <Button variant={offered ? 'soft' : 'danger'} onClick={() => st.com_bloodOffer(b.id)}><HandHeart className="h-4 w-4" /> {offered ? 'রাজি হয়েছেন ✓' : 'আমি দিতে পারব'}</Button>
                            <a href="tel:16263" onClick={() => st.notify('জাতীয় স্বাস্থ্য বাতায়ন ১৬২৬৩-এ কল হচ্ছে')} className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-line text-sm font-medium"><Phone className="h-4 w-4" /> ১৬২৬৩</a>
                        </div>
                    )}
                    {/* more eyes = blood sooner: WhatsApp / Facebook groups through the phone's share sheet */}
                    <button type="button" onClick={() => shareBlood(b, st.notify)} className="flex h-11 w-full items-center justify-center gap-1.5 rounded-xl text-sm font-medium text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50">
                        <Share2 className="h-4 w-4" /> শেয়ার করুন — WhatsApp / Facebook
                    </button>
                    <button onClick={() => setShow(!show)} className="flex h-11 w-full items-center justify-center gap-1 rounded-xl bg-slate-50 text-sm font-medium text-slate-700">
                        মিলে যাওয়া ডোনার {bn(donors.length)} জন {show ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </button>
                    {show && (
                        <div className="space-y-1.5">
                            {donors.map((d) => (
                                <div key={d.id} className="flex items-center gap-3 rounded-2xl bg-white px-3 py-2 ring-1 ring-line">
                                    <span className="grid h-10 w-10 place-items-center rounded-xl bg-rose-50 text-sm font-bold text-rose-700">{d.group}</span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-sm font-medium">{d.name}</span>
                                        <span className="block text-xs text-muted">{d.area} · {d.days >= 999 ? 'আগে দেননি' : `শেষ দান ${bn(d.days)} দিন আগে`}</span>
                                    </span>
                                    {d.eligible ? (
                                        <Button size="sm" variant="outline" onClick={() => st.notify(`${d.name}-কে অনুরোধ SMS পাঠানো হয়েছে — নম্বর গোপন থাকবে`)}><Send className="h-4 w-4" /> অনুরোধ</Button>
                                    ) : (
                                        <span className="text-[11px] text-muted">{d.available ? '৯০ দিন হয়নি' : 'এখন নয়'}</span>
                                    )}
                                </div>
                            ))}
                            {!donors.length && <p className="py-2 text-center text-sm text-muted">এই গ্রুপের ডোনার এখনো নেই — ১৬২৬৩ বা কাছের ব্লাড ব্যাংকে যোগাযোগ করুন</p>}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

export function Blood() {
    const { st, key } = useCom();
    const [req, setReq] = useState(false);
    const [donor, setDonor] = useState(false);
    const mine = st.com_donors.find((d) => d.key === key);
    const open = st.com_blood.filter((b) => b.status === 'open').sort((a, b) => a.needBy.localeCompare(b.needBy));
    const closed = st.com_blood.filter((b) => b.status !== 'open');
    return (
        <div className="space-y-4">
            <div className="rounded-3xl bg-gradient-to-br from-rose-600 to-rose-800 p-5 text-white">
                <Droplet className="h-8 w-8" />
                <div className="mt-2 text-[20px] font-bold">রক্ত দরকার?</div>
                <p className="mt-1 text-sm text-white/85">গ্রুপ ও হাসপাতাল দিন — মিলে যাওয়া ডোনারদের সাথে সাথে জানানো হবে।</p>
                <button data-tour="blood-request" onClick={() => setReq(true)} className="mt-4 h-12 w-full rounded-2xl bg-white font-semibold text-rose-700 active:scale-95">রক্তের অনুরোধ করুন</button>
                <a href="tel:999" onClick={() => st.notify('৯৯৯-এ কল হচ্ছে')} className="mt-2 flex h-11 items-center justify-center gap-2 rounded-2xl bg-white/15 text-sm font-medium ring-1 ring-white/30"><Siren className="h-4 w-4" /> জরুরি অবস্থা? ৯৯৯</a>
                <Link to={`${C}/safety`} className="mt-2 flex h-11 items-center justify-center gap-2 rounded-2xl text-sm font-medium text-white/90 underline-offset-2 hover:underline">সব জরুরি নম্বর দেখুন</Link>
            </div>
            <button onClick={() => setDonor(true)} className="flex w-full items-center gap-3 rounded-3xl bg-white p-4 text-left ring-1 ring-line">
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-rose-50 text-lg font-bold text-rose-700">{mine?.group || <HandHeart className="h-6 w-6" />}</span>
                <span className="flex-1">
                    <span className="block font-semibold">{mine ? 'আমার ডোনার প্রোফাইল' : 'ডোনার হিসেবে নাম লিখুন'}</span>
                    <span className="block text-xs text-muted">{mine ? `${mine.area} · ${mine.available ? 'এখন দিতে পারবেন' : 'এখন বন্ধ'}` : 'আপনার এক ব্যাগ রক্তে একটি জীবন বাঁচে'}</span>
                </span>
                <Badge tone={mine ? 'green' : 'red'}>{mine ? 'নিবন্ধিত' : 'যোগ দিন'}</Badge>
            </button>
            {/* donor keeps the last donation right — the 90-day rule then stops asking them for a while */}
            {mine && (() => {
                const days = mine.lastDonated ? Math.round((new Date(localDay()) - new Date(mine.lastDonated)) / 864e5) : null;
                return (
                    <div className="-mt-2 flex items-center gap-3 rounded-3xl bg-white px-4 py-3 ring-1 ring-line">
                        <span className="min-w-0 flex-1 text-sm">
                            <span className="block text-muted">শেষ রক্ত দিয়েছেন</span>
                            <span className="block font-medium">{days == null ? 'লেখা নেই' : days === 0 ? 'আজ' : `${bn(days)} দিন আগে`}{days != null && days < 90 ? ` · ${bn(90 - days)} দিন পর আবার` : ''}</span>
                        </span>
                        {days !== 0 && (
                            <Button size="sm" variant="soft" onClick={() => st.com_donatedToday()}>
                                <Droplet className="h-4 w-4" /> আজ রক্ত দিলাম
                            </Button>
                        )}
                    </div>
                );
            })()}
            <h2 className="px-1 text-[16px] font-semibold">এখন যাদের রক্ত দরকার · {bn(open.length)}</h2>
            {open.length ? open.map((b) => <BloodCard key={b.id} b={b} />) : <EmptyHint icon={Droplet} title="এই মুহূর্তে কোনো অনুরোধ নেই" text="ডোনার হিসেবে নাম লিখে রাখুন — দরকার হলে জানাবো।" />}
            {closed.length > 0 && <h2 className="px-1 pt-2 text-sm font-semibold text-muted">শেষ হয়েছে</h2>}
            {closed.map((b) => <BloodCard key={b.id} b={b} />)}
            <BloodRequestSheet open={req} onClose={() => setReq(false)} />
            <DonorSheet key={mine?.id || 'new'} open={donor} onClose={() => setDonor(false)} />
        </div>
    );
}

/* ---------- Alerts ---------- */

const LEVEL = { high: { label: 'বেশি ঝুঁকি', cls: 'bg-rose-600 text-white' }, medium: { label: 'সতর্ক থাকুন', cls: 'bg-amber-500 text-white' }, low: { label: 'জেনে রাখুন', cls: 'bg-sky-500 text-white' } };

export function Alerts() {
    const { st, key, me } = useCom();
    const [open, setOpen] = useState(false);
    const [f, setF] = useState({ area: me.area === 'Online' ? 'Mirpur 10' : me.area, title: '', body: '', source: '', level: 'medium' });
    const approved = st.com_alerts.filter((a) => a.status === 'approved');
    const minePending = st.com_alerts.filter((a) => a.status === 'pending' && a.by === key);
    const submit = () => {
        if (f.title.trim().length < 5 || f.body.trim().length < 10) return (st.notify('শিরোনাম ও বিস্তারিত লিখুন', 'error'), false);
        st.com_submitAlert({ ...f, title: f.title.trim(), body: f.body.trim(), source: f.source.trim() || 'সদস্যের রিপোর্ট' });
        setF((x) => ({ ...x, title: '', body: '', source: '' }));
    };
    return (
        <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-3xl bg-white p-4 ring-1 ring-line">
                <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-brand-700" />
                <div className="flex-1 text-sm">
                    <div className="font-semibold">মডারেটর-যাচাইকৃত সতর্কতা</div>
                    <p className="text-muted">গুজব এড়াতে প্রতিটি সতর্কতা যাচাই করে প্রকাশ করা হয়। আপনার এলাকায় কিছু দেখলে জানান।</p>
                </div>
            </div>
            <Button className="w-full" size="lg" variant="amber" onClick={() => setOpen(true)}><Plus className="h-5 w-5" /> এলাকার সমস্যা জানান</Button>
            <div className="grid grid-cols-2 gap-2">
                <Link to={`${C}/safety`} className="flex min-h-14 items-center gap-2 rounded-2xl bg-white px-3 text-sm font-medium ring-1 ring-line"><ShieldCheck className="h-5 w-5 shrink-0 text-teal-700" /> নকল ওষুধ ও যাচাই</Link>
                <Link to={`${C}/demand`} className="flex min-h-14 items-center gap-2 rounded-2xl bg-white px-3 text-sm font-medium ring-1 ring-line"><MapPin className="h-5 w-5 shrink-0 text-indigo-700" /> এলাকার চাহিদা</Link>
            </div>
            {minePending.map((a) => (
                <div key={a.id} className="rounded-3xl border border-dashed border-amber-300 bg-amber-50 p-4 text-sm">
                    <Badge tone="amber">যাচাই চলছে</Badge>
                    <div className="mt-1.5 font-semibold">{a.title}</div>
                    <p className="text-amber-900">{a.body}</p>
                </div>
            ))}
            {approved.length === 0 && <EmptyHint icon={Siren} title="এখন কোনো সতর্কতা নেই" text="ভালো খবর! নতুন কিছু হলে এখানে ও নোটিফিকেশনে জানাবো।" />}
            {approved.map((a) => (
                <div key={a.id} className="overflow-hidden rounded-3xl bg-white ring-1 ring-line">
                    <div className={cx('flex items-center gap-2 px-4 py-2 text-xs font-semibold', LEVEL[a.level]?.cls)}>
                        <Siren className="h-4 w-4" /> {LEVEL[a.level]?.label} · {a.area}
                    </div>
                    <div className="space-y-2 p-4">
                        <div className="text-[17px] font-semibold">{a.title}</div>
                        <p className="text-[15px] leading-relaxed text-slate-700">{a.body}</p>
                        <div className="rounded-2xl bg-slate-50 p-2.5 text-xs text-muted">
                            সূত্র: {a.source}<br />যাচাই করেছেন: {a.reviewedBy || 'Moderator'} · {ago(a.at)}
                        </div>
                        <button onClick={() => { try { navigator.clipboard?.writeText(`${a.title} — ${a.body}`); } catch { /* ignore */ } st.notify('সতর্কতা কপি হয়েছে — পরিবারকে পাঠান'); }} className="h-11 w-full rounded-xl bg-slate-100 text-sm font-medium">পরিবারকে জানান</button>
                    </div>
                </div>
            ))}
            <FormDrawer open={open} onClose={() => setOpen(false)} title="এলাকার স্বাস্থ্য সমস্যা জানান" saveText="যাচাইয়ের জন্য পাঠান" dirty={!!(f.title.trim() || f.body.trim() || f.source.trim())} onSave={submit}>
                <div className="space-y-3">
                    <Field label="এলাকা"><Select value={f.area} onChange={(e) => setF((x) => ({ ...x, area: e.target.value }))}>{[...new Set([f.area, ...AREAS])].map((a) => <option key={a}>{a}</option>)}</Select></Field>
                    <Field label="কী হচ্ছে (শিরোনাম)"><Input value={f.title} onChange={(e) => setF((x) => ({ ...x, title: e.target.value }))} placeholder="যেমন: ডায়রিয়া রোগী বাড়ছে" /></Field>
                    <Field label="বিস্তারিত"><Textarea value={f.body} onChange={(e) => setF((x) => ({ ...x, body: e.target.value }))} placeholder="কোথায়, কবে থেকে, কতজন" /></Field>
                    <Field label="কোথা থেকে জানলেন"><Input value={f.source} onChange={(e) => setF((x) => ({ ...x, source: e.target.value }))} placeholder="যেমন: নিজে দেখেছি / হাসপাতাল / খবর" /></Field>
                    <Field label="গুরুত্ব">
                        <Select value={f.level} onChange={(e) => setF((x) => ({ ...x, level: e.target.value }))}>
                            <option value="low">জেনে রাখুন</option><option value="medium">সতর্ক থাকুন</option><option value="high">বেশি ঝুঁকি</option>
                        </Select>
                    </Field>
                </div>
            </FormDrawer>
        </div>
    );
}

/* ---------- Events ---------- */

const KIND = { camp: { label: 'হেলথ ক্যাম্প', icon: Tent }, webinar: { label: 'অনলাইন সেশন', icon: Video }, blood: { label: 'রক্তদান', icon: Droplet } };

export function Events() {
    const { st, key, me } = useCom();
    const [host, setHost] = useState(false);
    const [f, setF] = useState({ title: '', date: '', time: '10:00 AM', area: me.area === 'Online' ? 'Online' : me.area, kind: 'camp', seats: 100 });
    const canHost = ['doctor', 'pharmacy', 'provider', 'supplier', 'partner'].includes(me.kind);
    const list = [...st.com_events].sort((a, b) => a.date.localeCompare(b.date));
    const submit = () => {
        if (!f.title.trim() || !f.date) return (st.notify('নাম ও তারিখ দিন', 'error'), false);
        st.com_addEvent({ ...f, title: f.title.trim(), org: me.name });
    };
    return (
        <div className="space-y-3">
            {canHost && <Button className="w-full" size="lg" onClick={() => setHost(true)}><Plus className="h-5 w-5" /> ক্যাম্প / ইভেন্ট আয়োজন করুন</Button>}
            {list.length === 0 && <EmptyHint icon={CalendarDays} title="সামনে কোনো ইভেন্ট নেই" text="ডাক্তার ও ফার্মেসি ফ্রি ক্যাম্প দিলে এখানে দেখাবে।" />}
            {list.map((e) => {
                const going = e.going.includes(key);
                const d = new Date(e.date);
                const K = KIND[e.kind] || KIND.camp;
                return (
                    <div key={e.id} className="flex gap-3 rounded-3xl bg-white p-4 ring-1 ring-line">
                        <div className="w-14 shrink-0 overflow-hidden rounded-2xl text-center ring-1 ring-line">
                            <div className="bg-brand-700 py-0.5 text-[11px] font-semibold text-white">{d.toLocaleDateString('bn-BD', { month: 'short' })}</div>
                            <div className="py-1 text-xl font-bold">{bn(d.getDate())}</div>
                        </div>
                        <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap gap-1.5"><Badge tone="blue"><K.icon className="h-3 w-3" /> {K.label}</Badge>{e.free && <Badge tone="green">ফ্রি</Badge>}</div>
                            <div className="mt-1 text-[16px] font-semibold leading-snug">{e.title}</div>
                            <div className="text-xs text-muted">{e.org}</div>
                            <div className="mt-1 flex flex-wrap gap-x-2 text-xs text-muted"><span>{dateBn(e.date)} · {e.time}</span><span className="inline-flex items-center gap-0.5"><MapPin className="h-3 w-3" />{e.area}</span></div>
                            <div className="mt-1 text-xs text-muted">{bn(e.going.length)} জন যাচ্ছেন · {bn(Math.max(0, e.seats - e.going.length))} সিট বাকি</div>
                            <div className="mt-2.5 grid grid-cols-2 gap-2">
                                <Button size="sm" className="h-11" variant={going ? 'soft' : 'primary'} onClick={() => st.com_eventGo(e.id)}>{going ? '✓ যাচ্ছি' : e.kind === 'webinar' ? 'রেজিস্টার' : 'নাম লিখুন'}</Button>
                                <Button size="sm" className="h-11" variant="outline" onClick={() => st.notify('ফোনের ক্যালেন্ডারে যোগ হবে (ডেমো)')}><CalendarDays className="h-4 w-4" /> ক্যালেন্ডার</Button>
                            </div>
                        </div>
                    </div>
                );
            })}
            <FormDrawer open={host} onClose={() => setHost(false)} title="ইভেন্ট আয়োজন" saveText="প্রকাশ করুন" dirty={!!(f.title.trim() || f.date)} onSave={submit}>
                <div className="space-y-3">
                    <Field label="নাম"><Input value={f.title} onChange={(e) => setF((x) => ({ ...x, title: e.target.value }))} placeholder="যেমন: ফ্রি ডায়াবেটিস স্ক্রিনিং" /></Field>
                    <div className="grid grid-cols-2 gap-3">
                        <Field label="তারিখ"><Input type="date" value={f.date} onChange={(e) => setF((x) => ({ ...x, date: e.target.value }))} /></Field>
                        <Field label="সময়"><Input value={f.time} onChange={(e) => setF((x) => ({ ...x, time: e.target.value }))} /></Field>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <Field label="ধরন"><Select value={f.kind} onChange={(e) => setF((x) => ({ ...x, kind: e.target.value }))}><option value="camp">হেলথ ক্যাম্প</option><option value="webinar">অনলাইন সেশন</option><option value="blood">রক্তদান</option></Select></Field>
                        <Field label="সিট"><Input inputMode="numeric" value={f.seats} onChange={(e) => setF((x) => ({ ...x, seats: Number(e.target.value.replace(/\D/g, '')) || 0 }))} /></Field>
                    </div>
                    <Field label="জায়গা"><Select value={f.area} onChange={(e) => setF((x) => ({ ...x, area: e.target.value }))}>{[...new Set([f.area, 'Online', ...AREAS])].map((a) => <option key={a}>{a}</option>)}</Select></Field>
                </div>
            </FormDrawer>
        </div>
    );
}

/* ---------- Articles ---------- */

function Reviewer({ doctorId, at }) {
    const { st } = useCom();
    const d = st.doctors.find((x) => x.id === doctorId);
    return (
        <span className="inline-flex items-center gap-1 text-xs text-brand-800">
            <BadgeCheck className="h-3.5 w-3.5" /> যাচাই করেছেন {d?.name}{at ? ` · ${new Date(at).toLocaleDateString('bn-BD', { day: 'numeric', month: 'short' })}` : ''}
        </span>
    );
}

export function Articles() {
    const { st } = useCom();
    return (
        <div className="space-y-3">
            <div className="flex items-start gap-3 rounded-3xl bg-emerald-50 p-4 text-sm text-emerald-900 ring-1 ring-emerald-200">
                <BookOpenCheck className="mt-0.5 h-6 w-6 shrink-0" /> প্রতিটি লেখা একজন Verified ডাক্তার পড়ে যাচাই করেছেন। সহজ ভাষায়, ২–৪ মিনিটে পড়া যায়।
            </div>
            {st.com_articles.map((a) => (
                <Link key={a.id} to={`${C}/articles/${a.id}`} className="block rounded-3xl bg-white p-4 ring-1 ring-line active:bg-slate-50">
                    <div className="flex flex-wrap gap-1.5">{a.tags.map((t) => <Badge key={t}>{t}</Badge>)}<Badge tone="green">Medically reviewed</Badge></div>
                    <div className="mt-2 text-[17px] font-semibold leading-snug">{a.title}</div>
                    <p className="mt-0.5 text-sm text-muted">{a.summary}</p>
                    <div className="mt-2 flex items-center justify-between gap-2"><Reviewer doctorId={a.reviewedBy} /><span className="shrink-0 text-xs text-muted">{bn(a.readMin)} মিনিট</span></div>
                </Link>
            ))}
        </div>
    );
}

export function ArticlePage() {
    const { id } = useParams();
    const { st, key } = useCom();
    const navigate = useNavigate();
    const a = st.com_articles.find((x) => x.id === id);
    if (!a) return <EmptyHint icon={BookOpenCheck} title="লেখাটি পাওয়া যায়নি" action={<Button onClick={() => navigate(`${C}/articles`)}>সব লেখা</Button>} />;
    const helpful = a.helpful.includes(key);
    return (
        <article className="space-y-4">
            <div className="rounded-3xl bg-white p-5 ring-1 ring-line">
                <Badge tone="green"><BadgeCheck className="h-3 w-3" /> Medically reviewed</Badge>
                <h1 className="mt-2 text-[22px] font-bold leading-snug">{a.title}</h1>
                <p className="mt-1 text-muted">{a.summary}</p>
                <div className="mt-2"><Reviewer doctorId={a.reviewedBy} at={a.reviewedAt} /></div>
                <div className="mt-4 space-y-3 text-[16px] leading-relaxed text-slate-800">{a.body.map((p, i) => <p key={i}>{p}</p>)}</div>
                <p className="mt-4 rounded-2xl bg-amber-50 p-3 text-xs text-amber-900">সাধারণ স্বাস্থ্য তথ্য — নিজের চিকিৎসার জন্য ডাক্তারের পরামর্শ নিন।</p>
            </div>
            <div className="grid grid-cols-2 gap-2">
                <Button size="lg" variant={helpful ? 'soft' : 'outline'} onClick={() => st.com_articleHelpful(a.id)}><HandHeart className="h-5 w-5" /> Helpful {bn(a.helpful.length)}</Button>
                <Button size="lg" onClick={() => navigate(`${C}/find?tab=doctors&id=${a.reviewedBy}`)}>ডাক্তারকে দেখুন</Button>
            </div>
        </article>
    );
}
