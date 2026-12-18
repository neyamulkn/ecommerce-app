// Find: doctors (shared `doctors`), pharmacies (shared `networkPharmacies`), hospitals & clinics (community directory).
// Recommendation count, verified visits and star rating are shown as SEPARATE metrics (chat 09 decision).

import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BadgeCheck, ThumbsUp, Star, MapPin, Truck, Phone, Stethoscope, Store, Hospital, Search, CheckCircle2, CalendarPlus, PenLine, Pill } from 'lucide-react';
import { Badge, Button, DetailDrawer, FormPopover, Select, Segmented } from '../../ui/kit';
import { cx, taka, fmtKm } from '../../lib/format';
import { areaBn, areaText, placeLabel } from '../../lib/names';
import { searchItems, searchPlaces } from '../../lib/search';
import { PlaceName } from '../../ui/Names';
import { C, recStats, hasVisited, who, bn, ago } from './lib';
import { useCom, useComposer, Chips, EmptyHint, Stars, PostCard } from './ui';
import { LabPrices, Ambulances } from './FindCare';
import AiFind, { AiExamples, VoiceButton } from './AiFind';
import { parseQuery } from '../../lib/aiSearch';
import { chamberFee, chamberFeeText } from '../../lib/booking';

const HOS_TYPE_EN = { 'হাসপাতাল': 'Hospital', 'সরকারি হাসপাতাল': 'Govt. hospital', 'ডায়াগনস্টিক': 'Diagnostic centre', 'ক্লিনিক': 'Clinic' };

const SHARE_BN = { quantity: 'পরিমাণসহ স্টক দেখায়', approximate: 'আনুমানিক স্টক দেখায়', availability: 'আছে/নেই দেখায়', none: 'স্টক শেয়ার করে না' };

function AreaBars({ areas }) {
    const max = Math.max(1, ...areas.map((a) => a[1]));
    if (!areas.length) return <p className="text-sm text-muted">এখনো কোনো এলাকা থেকে সুপারিশ নেই</p>;
    return (
        <div className="space-y-2">
            {areas.map(([a, n]) => (
                <div key={a}>
                    <div className="mb-0.5 flex justify-between text-sm"><span>{areaText(a)}</span><span className="tabular-nums text-muted">{bn(n)}</span></div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-violet-500" style={{ width: `${(n / max) * 100}%` }} /></div>
                </div>
            ))}
        </div>
    );
}

/** Recommend / withdraw for any target → FormPopover at the Recommend button (`anchor`). Explains which tier it will count as. */
function RecommendSheet({ target, anchor, open, onClose }) {
    const { st, key, me } = useCom();
    const [text, setText] = useState('');
    if (!target) return null;
    const [kind, id] = target.split(':');
    const s = recStats(target, st);
    const verified = kind === 'doc' && hasVisited(key, id, st);
    const name = kind === 'hos' ? st.com_hospitals.find((h) => h.id === id)?.name : who(target, st).name;
    return (
        <FormPopover
            open={open}
            onOpenChange={(o) => !o && onClose()}
            anchor={anchor}
            width={320}
            sheetMaxH="75vh"
            title={s.mine ? 'সুপারিশ তুলে নেবেন?' : `${name} — সুপারিশ`}
            saveText={s.mine ? 'হ্যাঁ, তুলে নিন' : 'সুপারিশ করুন'}
            saveTone={s.mine ? 'outline' : 'primary'}
            onSave={() => { st.com_recommend(target, { text: text.trim(), area: me.area }); setText(''); }}
        >
            {s.mine ? (
                <p className="text-sm text-muted">আপনি {ago(s.mine.at)} সুপারিশ করেছিলেন{ s.mine.text ? `: "${s.mine.text}"` : ''}।</p>
            ) : (
                <div className="space-y-3">
                    {kind === 'doc' && (
                        <div className={cx('flex items-start gap-2 rounded-2xl p-3 text-sm', verified ? 'bg-emerald-50 text-emerald-900' : 'bg-slate-50 text-slate-700')}>
                            {verified ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" /> : <ThumbsUp className="mt-0.5 h-5 w-5 shrink-0" />}
                            {verified ? 'আপনার (বা পরিবারের) appointment/প্রেসক্রিপশন পাওয়া গেছে — এটি "যাচাইকৃত ভিজিট" হিসেবে গণনা হবে।' : 'এই ডাক্তারের কাছে আপনার কোনো ভিজিট রেকর্ড নেই — সাধারণ কমিউনিটি সুপারিশ হিসেবে গণনা হবে।'}
                        </div>
                    )}
                    <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="কেন সুপারিশ করছেন? (ঐচ্ছিক) — যেমন: ধৈর্য নিয়ে শোনেন" aria-label="কেন সুপারিশ করছেন" className="min-h-20 w-full rounded-2xl border border-line p-3 text-[15px] outline-none focus:border-brand-500" />
                    <p className="text-xs text-muted">একজন একবারই সুপারিশ করতে পারেন। আপনার এলাকা ({me.area}) গণনায় যাবে, ঠিকানা নয়।</p>
                </div>
            )}
        </FormPopover>
    );
}

function Metric({ value, label, tone = 'text-ink' }) {
    return (
        <div className="min-w-0 rounded-2xl bg-slate-50 px-3 py-2 text-center">
            <div className={cx('text-lg font-bold tabular-nums', tone)}>{value}</div>
            <div className="truncate text-[11px] text-muted">{label}</div>
        </div>
    );
}

/* ---------- doctors ---------- */

function DoctorCard({ d, areaFilter, onOpen, onRec }) {
    const { st } = useCom();
    const s = recStats(`doc:${d.id}`, st);
    const inArea = areaFilter !== 'all' ? s.areas.find(([a]) => a === areaFilter)?.[1] || 0 : null;
    const ch = d.chambers.find((c) => c.name !== 'Online') || d.chambers[0];
    return (
        <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
            <button type="button" onClick={onOpen} className="flex w-full items-start gap-3 rounded-2xl text-left">
                <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-violet-100 text-lg font-bold text-violet-800">{d.name.replace(/^Dr\.\s*/, '')[0]}</span>
                <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1 text-[16px] font-semibold">{d.name} {d.verified && <BadgeCheck className="h-4 w-4 text-brand-600" />}</span>
                    <span className="block truncate text-sm text-muted">{d.specialty} · {d.degrees}</span>
                    <span className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted"><MapPin className="h-3 w-3" />{ch.name === 'Online' ? 'অনলাইন ভিডিও' : ch.address} · ফি {taka(chamberFee(d, ch) || d.fees.video)}</span>
                </span>
            </button>
            <div className="mt-3 grid grid-cols-3 gap-2">
                <Metric value={bn(s.total)} label={inArea != null ? `সুপারিশ (এই এলাকায় ${bn(inArea)})` : 'সুপারিশ'} tone="text-violet-700" />
                <Metric value={`✓ ${bn(s.verified)}`} label="যাচাইকৃত ভিজিট" tone="text-brand-700" />
                <Metric value={<span className="inline-flex items-center gap-0.5"><Star className="h-4 w-4 fill-amber-400 text-amber-400" />{bn(d.rating)}</span>} label={`${bn(d.reviews)} রিভিউ`} />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
                <Button variant="outline" onClick={onRec} aria-pressed={!!s.mine}><ThumbsUp className={cx('h-4 w-4', s.mine && 'fill-current')} /> {s.mine ? 'সুপারিশ করেছেন' : 'সুপারিশ'}</Button>
                {/* one doctor page for every door: places, days, fee, booking (one booking engine) */}
                <Link to={`/d/${d.id}`} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-700 text-[15px] font-medium text-white hover:bg-brand-800"><CalendarPlus className="h-4 w-4" /> সিরিয়াল নিন</Link>
            </div>
        </div>
    );
}

function DoctorProfile({ d, onClose, onRec }) {
    const { st } = useCom();
    const [tab, setTab] = useState('overview');
    if (!d) return null;
    const s = recStats(`doc:${d.id}`, st);
    const answers = st.com_posts.filter((p) => p.status === 'live').flatMap((p) => p.replies.filter((r) => r.author === `doc:${d.id}`).map((r) => ({ r, p })));
    const mentions = st.com_posts.filter((p) => p.status === 'live' && (p.doctorId === d.id || p.author === `doc:${d.id}`));
    return (
        <DetailDrawer
            open
            onClose={onClose}
            title={d.name}
            subtitle={`${d.specialty} · ${d.degrees}`}
            wide
            badges={[d.verified && { tone: 'brand', label: `✓ BMDC ${d.bmdc} যাচাইকৃত` }, { label: `${bn(d.experience)} বছর অভিজ্ঞতা` }, { label: d.languages.join(', ') }]}
            actions={<div className="grid grid-cols-2 gap-2"><Button variant="outline" onClick={onRec}><ThumbsUp className="h-4 w-4" /> {s.mine ? 'সুপারিশ তুলে নিন' : 'সুপারিশ'}</Button><Link to={`/d/${d.id}`} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-700 font-medium text-white hover:bg-brand-800"><CalendarPlus className="h-4 w-4" /> সিরিয়াল নিন</Link></div>}
        >
            <div className="space-y-4">
                <div className="grid grid-cols-3 gap-2">
                    <Metric value={bn(s.total + s.postRecs)} label="কমিউনিটির সুপারিশ" tone="text-violet-700" />
                    <Metric value={`✓ ${bn(s.verified)}`} label="যাচাইকৃত ভিজিট" tone="text-brand-700" />
                    <Metric value={bn(answers.length)} label="কমিউনিটিতে উত্তর" />
                </div>
                <Segmented value={tab} onChange={setTab} options={[{ value: 'overview', label: 'চেম্বার' }, { value: 'community', label: 'কমিউনিটি' }, { value: 'qa', label: 'উত্তর' }]} />
                {tab === 'overview' && (
                    <div className="space-y-2">
                        {d.chambers.map((c) => (
                            <div key={c.id} className="rounded-2xl bg-slate-50 p-3 text-sm">
                                <div className="font-medium">{c.name}</div>
                                <div className="text-muted">{c.address} · {c.days} · {c.time}</div>
                            </div>
                        ))}
                        <div className="rounded-2xl bg-slate-50 p-3 text-sm">ফি: চেম্বার {chamberFeeText(d) || taka(0)} · ভিডিও {taka(d.fees.video || 0)} · নির্দিষ্ট ফি, দরকষাকষি নেই</div>
                        <div>
                            <div className="mb-2 mt-3 text-sm font-semibold">কোন এলাকা থেকে সুপারিশ</div>
                            <AreaBars areas={s.areas} />
                        </div>
                    </div>
                )}
                {tab === 'community' && (
                    <div className="space-y-2">
                        {s.rows.map((r) => (
                            <div key={r.id} className="rounded-2xl bg-slate-50 p-3 text-sm">
                                <div className="flex items-center gap-2">
                                    <span className="font-medium">{who(r.by, st).name}</span>
                                    {hasVisited(r.by, d.id, st) && <Badge tone="green"><CheckCircle2 className="h-3 w-3" /> ভিজিট যাচাইকৃত</Badge>}
                                    <span className="ml-auto text-xs text-muted">{areaText(r.area)}</span>
                                </div>
                                {r.text && <p className="mt-1 text-slate-700">"{r.text}"</p>}
                            </div>
                        ))}
                        {mentions.map((p) => <PostCard key={p.id} post={p} />)}
                        {!s.rows.length && !mentions.length && <p className="text-sm text-muted">এখনো কোনো সুপারিশ নেই</p>}
                    </div>
                )}
                {tab === 'qa' && (
                    <div className="space-y-2">
                        {answers.map(({ r, p }) => (
                            <Link key={r.id} to={`${C}/post/${p.id}`} onClick={onClose} className="block rounded-2xl bg-slate-50 p-3 text-sm">
                                <div className="font-medium">{p.title}</div>
                                <p className="mt-1 line-clamp-2 text-slate-600">{r.body}</p>
                                <div className="mt-1 text-xs text-muted">{bn(r.helpful.length)} জনের কাজে লেগেছে{r.accepted ? ' · কাজের উত্তর' : ''}</div>
                            </Link>
                        ))}
                        {!answers.length && <p className="text-sm text-muted">এখনো কমিউনিটিতে উত্তর দেননি</p>}
                    </div>
                )}
                <p className="text-[11px] text-muted">সুপারিশের সংখ্যা ও স্টার রেটিং আলাদা জিনিস। শুধু বেশি সুপারিশ মানেই "সেরা" নয়।</p>
            </div>
        </DetailDrawer>
    );
}

function Doctors({ openId, setOpenId }) {
    const { st, me } = useCom();
    const [spec, setSpec] = useState('all');
    const [area, setArea] = useState('all');
    const [rec, setRec] = useState(null);
    // Pallī chikitsok (provider) is not listed in the doctor marketplace.
    const all = st.doctors.filter((d) => d.type !== 'provider' && !d.offApp);
    const specs = [...new Set(all.map((d) => d.specialty))];
    const areas = [...new Set(st.com_recs.filter((r) => r.target.startsWith('doc:')).map((r) => r.area))];
    const list = all
        .filter((d) => spec === 'all' || d.specialty === spec)
        .map((d) => ({ d, s: recStats(`doc:${d.id}`, st) }))
        .sort((a, b) => (area === 'all' ? b.s.total - a.s.total : (b.s.areas.find(([x]) => x === area)?.[1] || 0) - (a.s.areas.find(([x]) => x === area)?.[1] || 0)));
    const open = all.find((d) => d.id === openId);
    return (
        <div className="space-y-3">
            <Chips items={[{ value: 'all', label: 'সব বিশেষজ্ঞ' }, ...specs.map((s) => ({ value: s, label: s }))]} value={spec} onChange={setSpec} />
            <Select value={area} onChange={(e) => setArea(e.target.value)} aria-label="কোন এলাকার সুপারিশ">
                <option value="all">সব এলাকার সুপারিশ</option>
                {areas.map((a) => <option key={a} value={a}>{a === me.area ? `${areaText(a)} (আমার এলাকা)` : areaText(a)}</option>)}
            </Select>
            {list.map(({ d }) => <DoctorCard key={d.id} d={d} areaFilter={area} onOpen={() => setOpenId(d.id)} onRec={(e) => setRec({ target: `doc:${d.id}`, el: e.currentTarget })} />)}
            {open && <DoctorProfile d={open} onClose={() => setOpenId(null)} onRec={(e) => setRec({ target: `doc:${open.id}`, el: e.currentTarget })} />}
            <RecommendSheet target={rec?.target} anchor={rec?.el} open={!!rec} onClose={() => setRec(null)} />
        </div>
    );
}

/* ---------- pharmacies ---------- */

function Pharmacies({ openId, setOpenId }) {
    const { st, me } = useCom();
    const navigate = useNavigate();
    const [delivery, setDelivery] = useState(false);
    const [scope, setScope] = useState('near');
    const [rec, setRec] = useState(null);
    const rangpur = me.area.includes('Rangpur');
    const list = st.networkPharmacies
        .filter((p) => !delivery || p.delivery)
        .filter((p) => scope === 'all' || p.area.includes('Rangpur') === rangpur)
        .map((p) => ({ p, s: recStats(`ph:${p.id}`, st), verified: !!(p.licenceVerified && p.licence) })) // tick = drug licence checked, not "on the app"
        .sort((a, b) => Number(b.verified) - Number(a.verified) || b.s.total - a.s.total || a.p.distanceKm - b.p.distanceKm);
    const open = st.networkPharmacies.find((p) => p.id === openId);
    const openStats = open && recStats(`ph:${open.id}`, st);
    return (
        <div className="space-y-3">
            <div className="flex items-center gap-2">
                <Segmented className="flex-1" value={scope} onChange={setScope} options={[{ value: 'near', label: 'আমার শহর' }, { value: 'all', label: 'সব' }]} />
                <button type="button" aria-pressed={delivery} onClick={() => setDelivery(!delivery)} className={cx('flex h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium ring-1', delivery ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>
                    <Truck className="h-4 w-4" /> ডেলিভারি
                </button>
            </div>
            {list.length === 0 && <EmptyHint icon={Store} title="এই ফিল্টারে কোনো ফার্মেসি নেই" text="ডেলিভারি ফিল্টার বন্ধ করে দেখুন" />}
            {list.map(({ p, s, verified }) => (
                <div key={p.id} className="rounded-3xl bg-white p-4 ring-1 ring-line">
                    <button type="button" onClick={() => setOpenId(p.id)} className="flex w-full items-start gap-3 rounded-2xl text-left">
                        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-emerald-100 text-emerald-800"><Store className="h-6 w-6" /></span>
                        <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1 text-[16px] font-semibold">{p.name} {verified && <BadgeCheck className="h-4 w-4 text-brand-600" />}</span>
                            <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                                <span className="inline-flex items-center gap-0.5"><MapPin className="h-3 w-3" />{areaText(p)}</span>
                                {p.distanceKm < 50 && <span>{fmtKm(p.distanceKm)}</span>}
                                <span className={p.open ? 'text-emerald-700' : 'text-rose-600'}>{p.open ? 'খোলা' : 'বন্ধ'}</span>
                            </span>
                            <span className="mt-1 flex flex-wrap gap-1.5">
                                {verified ? <Badge tone="brand">যাচাইকৃত ফার্মেসি</Badge> : <Badge>লিস্টেড</Badge>}
                                {p.delivery && <Badge tone="green"><Truck className="h-3 w-3" /> ডেলিভারি</Badge>}
                                <Badge tone="violet"><ThumbsUp className="h-3 w-3" /> {bn(s.total)}</Badge>
                            </span>
                        </span>
                    </button>
                    <div className="mt-3 grid grid-cols-3 gap-2">
                        <Button variant="outline" className="px-2" aria-pressed={!!s.mine} onClick={(e) => setRec({ target: `ph:${p.id}`, el: e.currentTarget })}><ThumbsUp className={cx('h-4 w-4', s.mine && 'fill-current')} /> {s.mine ? 'দিয়েছেন' : 'সুপারিশ'}</Button>
                        {/* the shop's one page: hours, delivery, search its stock, doctors there */}
                        <Button variant="outline" className="px-2" onClick={() => navigate(`/p/${p.id}`)}><Pill className="h-4 w-4" /> ওষুধ খুঁজুন</Button>
                        {p.phone || p.live ? (
                            <a href={`tel:${p.phone || '01711-000001'}`} onClick={() => st.notify(`${p.name}-এ কল হচ্ছে`)} className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-brand-700 text-sm font-medium text-white hover:bg-brand-800"><Phone className="h-4 w-4" /> কল</a>
                        ) : <span />}
                    </div>
                </div>
            ))}
            {open && (
                <DetailDrawer
                    open
                    onClose={() => setOpenId(null)}
                    title={open.name}
                    subtitle={areaText(open)}
                    actions={
                        <div className="grid grid-cols-2 gap-2">
                            <Button variant="outline" onClick={(e) => setRec({ target: `ph:${open.id}`, el: e.currentTarget })}><ThumbsUp className="h-4 w-4" /> {openStats.mine ? 'সুপারিশ দিয়েছেন' : 'সুপারিশ'}</Button>
                            <a href={`tel:${open.phone || '01711-000001'}`} onClick={() => st.notify(`${open.name}-এ কল হচ্ছে`)} className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-brand-700 text-[15px] font-medium text-white"><Phone className="h-4 w-4" /> কল</a>
                        </div>
                    }
                >
                    <div className="space-y-3 text-sm">
                        <div className="grid grid-cols-3 gap-2">
                            <Metric value={bn(openStats.total + openStats.postRecs)} label="সুপারিশ" tone="text-violet-700" />
                            <Metric value={open.delivery ? 'হ্যাঁ' : 'না'} label="ডেলিভারি" />
                            <Metric value={open.open ? 'খোলা' : 'বন্ধ'} label="এখন" />
                        </div>
                        <div className="rounded-2xl bg-slate-50 p-3">{open.live || open.connected ? '✓ নেটওয়ার্কে যুক্ত — লাইসেন্স যাচাইকৃত, অনলাইনে রিজার্ভ করা যায়' : 'নেটওয়ার্কে যুক্ত নয় — ফোন করে নিশ্চিত হোন'}<br /><span className="text-muted">স্টক: {open.live ? 'লাইভ' : SHARE_BN[open.sharing]}</span></div>
                        <Link to={`/p/${open.id}`} className="flex min-h-11 items-center justify-between rounded-2xl bg-brand-50 px-3 font-medium text-brand-800">দোকানের পুরো পাতা — সময়, ডেলিভারি, এই দোকানে ওষুধ খুঁজুন <span aria-hidden="true">→</span></Link>
                        <div className="text-sm font-semibold">কোন এলাকা থেকে সুপারিশ</div>
                        <AreaBars areas={openStats.areas} />
                        {openStats.rows.filter((r) => r.text).map((r) => <p key={r.id} className="rounded-xl bg-slate-50 p-2.5">"{r.text}" — {who(r.by, st).name}</p>)}
                    </div>
                </DetailDrawer>
            )}
            <RecommendSheet target={rec?.target} anchor={rec?.el} open={!!rec} onClose={() => setRec(null)} />
        </div>
    );
}

/* ---------- hospitals ---------- */

function Hospitals({ openId, setOpenId }) {
    const { st } = useCom();
    const { compose } = useComposer();
    const [rec, setRec] = useState(null);
    const reviewsOf = (id) => st.com_posts.filter((p) => p.status === 'live' && p.type === 'hospital_review' && p.hospitalId === id);
    const open = st.com_hospitals.find((h) => h.id === openId);
    return (
        <div className="space-y-3">
            {st.com_hospitals.map((h) => {
                const rv = reviewsOf(h.id);
                const avg = rv.length ? rv.reduce((a, p) => a + p.rating, 0) / rv.length : 0;
                const s = recStats(`hos:${h.id}`, st);
                return (
                    <div key={h.id} className="rounded-3xl bg-white p-4 ring-1 ring-line">
                        <button type="button" onClick={() => setOpenId(h.id)} className="flex w-full items-start gap-3 rounded-2xl text-left">
                            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-orange-100 text-orange-700"><Hospital className="h-6 w-6" /></span>
                            <span className="min-w-0 flex-1">
                                <PlaceName place={h} mainClassName="text-[16px] font-semibold" />
                                <span className="block text-xs text-muted">{st.L(h.type, HOS_TYPE_EN[h.type])} · {areaText(h, st.lang)}</span>
                                <span className="mt-1 flex items-center gap-2 text-xs">
                                    {rv.length ? <><Stars value={Math.round(avg)} size="h-3.5 w-3.5" /><span className="text-muted">{bn(avg.toFixed(1))} · {bn(rv.length)}টি রিভিউ</span></> : <span className="text-muted">এখনো রিভিউ নেই</span>}
                                </span>
                            </span>
                        </button>
                        <div className="mt-2 flex flex-wrap gap-1.5">{h.depts.map((d) => <Badge key={d}>{d}</Badge>)}</div>
                        <div className="mt-3 grid grid-cols-2 gap-2">
                            <Button variant="outline" className="whitespace-nowrap" aria-pressed={!!s.mine} onClick={(e) => setRec({ target: `hos:${h.id}`, el: e.currentTarget })}><ThumbsUp className={cx('h-4 w-4', s.mine && 'fill-current')} /> {s.mine ? 'দিয়েছেন' : 'সুপারিশ'} {s.total > 0 && bn(s.total)}</Button>
                            <Button onClick={() => compose({ type: 'hospital_review', hospitalId: h.id })}><PenLine className="h-4 w-4" /> রিভিউ লিখুন</Button>
                        </div>
                    </div>
                );
            })}
            {open && (
                <DetailDrawer open onClose={() => setOpenId(null)} title={placeLabel(open, st.lang).main} subtitle={[placeLabel(open, st.lang).sub, st.L(open.type, HOS_TYPE_EN[open.type]), areaText(open, st.lang)].filter(Boolean).join(' · ')} wide>
                    <div className="space-y-3">
                        <a href={`tel:${open.phone}`} onClick={() => st.notify(`${open.name}-এ কল হচ্ছে`)} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-slate-100 font-medium"><Phone className="h-4 w-4" /> {open.phone}</a>
                        <div className="text-sm font-semibold">বিভাগভিত্তিক অভিজ্ঞতা</div>
                        <p className="-mt-2 text-xs text-muted">পুরো হাসপাতালের রেটিং আর নির্দিষ্ট বিভাগের অভিজ্ঞতা আলাদা।</p>
                        <div className="grid grid-cols-2 gap-2">
                            {open.depts.map((d) => {
                                const rv = reviewsOf(open.id).filter((p) => p.dept === d);
                                const n = rv.length + recStats(`hos:${open.id}`, st).rows.filter((r) => r.text === d).length;
                                return <Metric key={d} value={bn(n)} label={d} />;
                            })}
                        </div>
                        {reviewsOf(open.id).map((p) => <PostCard key={p.id} post={p} />)}
                        {!reviewsOf(open.id).length && <EmptyHint icon={PenLine} title="প্রথম রিভিউটি আপনি দিন" text="আপনার অভিজ্ঞতা অন্যদের সিদ্ধান্ত নিতে সাহায্য করবে।" />}
                    </div>
                </DetailDrawer>
            )}
            <RecommendSheet target={rec?.target} anchor={rec?.el} open={!!rec} onClose={() => setRec(null)} />
        </div>
    );
}

/* ---------- page ---------- */

export default function Find() {
    const [params, setParams] = useSearchParams();
    const tab = params.get('tab') || 'doctors';
    const openId = params.get('id');
    // ?q= (from the home search "ডাক্তার / ফার্মেসি খুঁজুন") starts with those words.
    const [q, setQ] = useState(() => params.get('q') || '');
    const { st } = useCom();
    const set = (patch) => setParams((p) => { const n = new URLSearchParams(p); Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k))); return n; }, { replace: true });

    const hits = useMemo(() => {
        const s = q.trim();
        if (s.length < 2) return null;
        // Shared search: English + Bangla names, areas (মিরপুর / Mirpur), simple typos.
        const docFields = (d) => [d.name, d.nameBn, [d.specialty, 0.8], [d.specialtyBn, 0.8], [d.area, 0.5], [areaBn(d.area), 0.5]];
        return [
            ...searchItems(st.doctors.filter((d) => d.type !== 'provider'), s, docFields).map((d) => ({ id: d.id, tab: 'doctors', label: d.name, sub: d.specialty, icon: Stethoscope })),
            ...searchPlaces(st.networkPharmacies, s).map((p) => ({ id: p.id, tab: 'pharmacies', label: p.name, sub: areaText(p, st.lang), icon: Store })),
            ...searchPlaces(st.com_hospitals, s).map((h) => ({ id: h.id, tab: 'hospitals', label: placeLabel(h, st.lang).main, sub: areaText(h, st.lang), icon: Hospital })),
            // Labs, diagnostic centres, ambulances from the facility portal
            ...searchPlaces(st.fc_facilities || [], s).map((f) => ({ id: f.id, tab: f.type === 'ambulance' ? 'ambulance' : 'labs', label: f.nameBn || f.name, sub: areaText(f, st.lang), icon: f.type === 'ambulance' ? Truck : Hospital })),
        ];
    }, [q, st.doctors, st.networkPharmacies, st.com_hospitals, st.fc_facilities, st.lang]);

    // One box for both: everyday sentences go to AI খুঁজুন; names still match directly.
    const ai = useMemo(() => (q.trim().length >= 4 ? parseQuery(q) : null), [q]);
    const showAi = ai?.understood;

    return (
        <div className="space-y-3">
            <div className="flex gap-2">
                <div className="relative flex-1">
                    <Search className="absolute left-4 top-3.5 h-5 w-5 text-slate-400" />
                    <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="খুঁজুন" placeholder="যেমন: মিরপুরে বাচ্চার জ্বর, আজ দেখাবো" className="h-12 w-full rounded-2xl bg-white pl-11 pr-10 text-[15px] ring-1 ring-line outline-none focus:ring-2 focus:ring-brand-400" />
                    {q && <button type="button" onClick={() => setQ('')} aria-label="মুছুন" className="absolute right-1 top-1 grid h-10 w-10 place-items-center text-slate-400">✕</button>}
                </div>
                <VoiceButton onText={setQ} />
            </div>
            {!q && <AiExamples onPick={setQ} />}
            {showAi && <AiFind query={ai} onOpenDoctor={(id) => { setQ(''); set({ tab: 'doctors', id }); }} />}
            {hits && showAi && hits.length > 0 && <div className="px-1 text-xs font-medium text-muted">নামে মিলেছে</div>}
            {hits && (showAi ? hits.length > 0 : true) ? (
                <div className="space-y-2">
                    {hits.map((h) => (
                        <button key={`${h.tab}-${h.id}`} type="button" onClick={() => { setQ(''); set({ tab: h.tab, id: h.id }); }} className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-white px-4 text-left ring-1 ring-line">
                            <h.icon className="h-5 w-5 text-brand-700" />
                            <span className="flex-1"><span className="block font-medium">{h.label}</span><span className="block text-xs text-muted">{h.sub}</span></span>
                        </button>
                    ))}
                    {!hits.length && <EmptyHint icon={Search} title="কিছু পাওয়া যায়নি" text="লিস্টে না থাকলে ফিডে 'ডাক্তারের সুপারিশ' পোস্টে নাম লিখে দিন — যাচাই করে যোগ করা হবে।" />}
                </div>
            ) : showAi ? null : (
                <>
                    {/* 5 sections → scrolling chips (fits a phone); টেস্টের দাম + অ্যাম্বুলেন্স come from the facility portal */}
                    <Chips
                        value={tab}
                        onChange={(v) => set({ tab: v, id: null })}
                        items={[
                            { value: 'doctors', label: 'ডাক্তার' },
                            { value: 'pharmacies', label: 'ফার্মেসি' },
                            { value: 'labs', label: 'টেস্টের দাম' },
                            { value: 'ambulance', label: 'অ্যাম্বুলেন্স' },
                            { value: 'hospitals', label: 'হাসপাতাল' },
                        ]}
                    />
                    {tab === 'doctors' && <Doctors openId={openId} setOpenId={(id) => set({ id })} />}
                    {tab === 'pharmacies' && <Pharmacies openId={openId} setOpenId={(id) => set({ id })} />}
                    {tab === 'labs' && <LabPrices />}
                    {tab === 'ambulance' && <Ambulances />}
                    {tab === 'hospitals' && <Hospitals openId={openId} setOpenId={(id) => set({ id })} />}
                </>
            )}
        </div>
    );
}
