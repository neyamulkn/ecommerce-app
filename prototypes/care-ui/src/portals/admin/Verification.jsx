// Verification queue — pharmacy drug licence, supplier KYC, doctor BMDC, course instructors (শেখা, lx_apps).
// Oldest first with "N দিন অপেক্ষায়"; approve / reject with reason (SMS to the person, audit row).

import { useState } from 'react';
import { FileText, Check, X, Eye, ImageIcon } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, ChipTabs, DetailDrawer, EmptyState, Field, FormPopover, Input, PageHeader, StatusBadge, confirmAsk, SubTabs } from '../../ui/kit';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';
import { fmtDate, fmtTime, fmtNum, taka, daysUntil } from '../../lib/format';
import { KV, ReasonSheet, useTab } from './common';

const KIND = { pharmacy: 'ফার্মেসির লাইসেন্স', supplier: 'সাপ্লায়ারের KYC', doctor: 'ডাক্তারের BMDC', instructor: 'কোর্স শিক্ষক' };
const waitDays = (iso) => Math.max(0, Math.floor((Date.now() - new Date(iso)) / 864e5));
// the number the person wrote (seed field, else from "Drug Licence DL-…")
const numberOf = (v) => v.licenceNo || String(v.ref || '').replace(/^Drug Licence\s*/i, '').split(' · ')[0];

export default function Verification() {
    const { adm_verifications, adm_decideVerification, lx_apps = [], lx_decideApp, adm_verifyRules = {}, adm_setVerifyRule } = useStore();
    const [tab, setTab] = useTab('pending');
    const [kind, setKind] = useState('all');
    const [rejecting, setRejecting] = useState(null);
    // approve only after the paper was opened (this visit) — nobody approves without looking
    const [seen, setSeen] = useState(() => new Set());
    const [viewing, setViewing] = useState(null); // { v, doc }
    const [lic, setLic] = useState({ no: '', expiry: '' });
    const openDoc = (v, doc) => {
        setViewing({ v, doc });
        setSeen((x) => new Set(x).add(v.id));
    };
    const licOk = lic.no.trim().length >= 5 && lic.expiry && daysUntil(lic.expiry) > 0;

    // One queue for every "check this person first" job: licences, KYC, BMDC — and course instructors (শেখা).
    const all = [
        ...adm_verifications,
        ...lx_apps.map((a) => ({ id: a.id, src: 'lx', kind: 'instructor', name: a.name, ref: `${a.role}${a.reg ? ` · ${a.reg}` : ''} · কোর্স: ${a.topic}${a.price ? ` · ${taka(a.price)}` : ''}`, docs: ['পরিচয়পত্র', a.reg || 'রেজিস্ট্রেশন নম্বর', 'নমুনা ক্লাস'], at: a.at, status: a.status, reason: a.reason })),
    ];
    const decide = (v, status, reason) => (v.src === 'lx' ? lx_decideApp(v.id, status, reason) : adm_decideVerification(v.id, status, reason));
    // Oldest first — nobody waits longest by accident.
    const rows = all.filter((v) => (tab === 'pending' ? v.status === 'pending' : v.status !== 'pending') && (kind === 'all' || v.kind === kind)).sort((a, b) => (tab === 'pending' ? a.at.localeCompare(b.at) : b.at.localeCompare(a.at)));

    const pg = useLocalTable(rows, { perPage: 10, resetOn: [rows.length, rows[0]?.id] }); // long list → 10 at a time, "আরও দেখুন"
    return (
        <div>
            <PageHeader title="যাচাই" en="Verification" subtitle="কাগজ দেখে অনুমোদন দিন, অথবা কারণসহ বাতিল করুন — ব্যবহারকারী SMS-এ কারণ পাবেন" />
            {/* one rule: a doctor's degree change waits for Admin, or saves at once (default — no heavy checks at the start) */}
            <Card className="mb-4 flex items-center gap-3 p-3.5">
                <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold">ডাক্তার ডিগ্রি বদলালে আগে যাচাই</div>
                    <div className="text-xs text-muted">{adm_verifyRules.doctorDegreeCheck ? 'চালু — আপনি অনুমোদন না দেওয়া পর্যন্ত "যাচাই চলছে" দেখায়' : 'বন্ধ — সাথে সাথে সেভ হয়; এখানে "শুধু দেখার জন্য" আসে, ভুল হলে বাতিল করলে যাচাই চিহ্ন উঠে যায়'}</div>
                </div>
                <button type="button" role="switch" aria-checked={!!adm_verifyRules.doctorDegreeCheck} aria-label="ডাক্তার ডিগ্রি বদলালে আগে যাচাই" onClick={() => adm_setVerifyRule('doctorDegreeCheck', !adm_verifyRules.doctorDegreeCheck)} className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${adm_verifyRules.doctorDegreeCheck ? 'bg-brand-600' : 'bg-slate-300'}`}>
                    <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${adm_verifyRules.doctorDegreeCheck ? 'left-[1.375rem]' : 'left-0.5'}`} />
                </button>
            </Card>
            <ChipTabs
                value={tab}
                onChange={setTab}
                items={[
                    { value: 'pending', label: 'অপেক্ষায়', count: fmtNum(all.filter((v) => v.status === 'pending').length) },
                    { value: 'done', label: 'শেষ হয়েছে' },
                ]}
            />
            <SubTabs aria-label="ধরন" value={kind} onChange={setKind} items={[{ value: 'all', label: 'সব ধরন' }, ...Object.entries(KIND).map(([value, label]) => ({ value, label }))]} />

            {rows.length === 0 && (
                <EmptyState icon={Check} title="সব পরিষ্কার" text={tab === 'pending' ? 'যাচাইয়ের অপেক্ষায় কোনো কাগজ নেই। নতুন জমা হলে এখানে আসবে।' : 'এই লিস্টে এখনো কিছু নেই।'} />
            )}
            <div className="stagger grid gap-3 lg:grid-cols-2">
                {pg.data.map((v) => (
                    <Card key={v.id} className={`p-4 ${v.status === 'pending' && waitDays(v.at) >= 2 ? 'border-amber-300' : ''}`}>
                        <div className="flex items-start gap-2">
                            <div className="min-w-0 flex-1">
                                <div className="font-semibold">{v.name}</div>
                                <div className="text-sm text-muted">{v.ref}</div>
                                {v.note && <div className={`text-xs font-medium ${v.info ? 'text-slate-600' : 'text-amber-800'}`}>{v.info && <Badge tone="slate">শুধু দেখার জন্য</Badge>} {v.note}</div>}
                            </div>
                            <Badge tone={v.kind === 'doctor' ? 'violet' : v.kind === 'supplier' ? 'blue' : v.kind === 'instructor' ? 'amber' : 'brand'}>{KIND[v.kind]}</Badge>
                        </div>
                        <div className="mt-3 flex flex-wrap gap-2">
                            {v.docs.map((d) => (
                                <button key={d} type="button" aria-label={`কাগজ দেখুন: ${d}`} onClick={() => openDoc(v, d)} className="flex min-h-11 items-center gap-1.5 rounded-xl bg-slate-50 px-3 text-sm ring-1 ring-line hover:bg-slate-100">
                                    <FileText className="h-4 w-4 text-slate-500" /> {d}
                                    {seen.has(v.id) && v.status === 'pending' && <Eye className="h-3.5 w-3.5 text-emerald-600" aria-hidden />}
                                </button>
                            ))}
                        </div>
                        {v.status === 'pending' && !seen.has(v.id) && <p className="mt-2 text-xs text-amber-800">অনুমোদনের আগে কাগজ খুলে দেখুন</p>}
                        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
                            জমা: {fmtDate(v.at)} {fmtTime(v.at)}
                            {v.status === 'pending' && <Badge tone={waitDays(v.at) >= 2 ? 'amber' : 'slate'}>{waitDays(v.at) ? `${fmtNum(waitDays(v.at))} দিন অপেক্ষায়` : 'আজ জমা'}</Badge>}
                        </div>
                        {v.status === 'pending' ? (
                            <div className="mt-3 grid grid-cols-2 gap-2">
                                <Button variant="outline" className="text-rose-600" onClick={() => setRejecting(v)}><X className="h-4 w-4" /> বাতিল</Button>
                                {v.kind === 'pharmacy' && v.src !== 'lx' ? (
                                    // drug licence: number + expiry written from the paper, saved on the shop
                                    <FormPopover
                                        title={`${v.name} — লাইসেন্স মিলিয়ে অনুমোদন`}
                                        placement="bottom-end"
                                        onOpenChange={(o) => o && setLic({ no: numberOf(v), expiry: v.licenceExpiry || '' })}
                                        saveText="অনুমোদন দিন"
                                        saveDisabled={!licOk}
                                        onSave={() => adm_decideVerification(v.id, 'approved', '', { no: lic.no, expiry: lic.expiry })}
                                        trigger={({ ref, props }) => (
                                            <Button ref={ref} {...props} disabled={!seen.has(v.id)} title={seen.has(v.id) ? undefined : 'আগে কাগজ দেখুন'}><Check className="h-4 w-4" /> অনুমোদন</Button>
                                        )}
                                    >
                                        <div className="space-y-3">
                                            <Field label="ড্রাগ লাইসেন্স নম্বর" hint="কাগজে যা লেখা, ঠিক তাই">
                                                <Input autoFocus data-autofocus value={lic.no} onChange={(e) => setLic({ ...lic, no: e.target.value })} placeholder="DL-…" />
                                            </Field>
                                            <Field label="মেয়াদ শেষের তারিখ" hint={lic.expiry && daysUntil(lic.expiry) <= 0 ? 'মেয়াদ শেষ — অনুমোদন নয়, কারণসহ বাতিল করুন' : 'মেয়াদ শেষের আগে দোকানকে মনে করানো হবে'}>
                                                <Input type="date" value={lic.expiry} onChange={(e) => setLic({ ...lic, expiry: e.target.value })} />
                                            </Field>
                                        </div>
                                    </FormPopover>
                                ) : (
                                    <Button
                                        disabled={!seen.has(v.id)}
                                        title={seen.has(v.id) ? undefined : 'আগে কাগজ দেখুন'}
                                        onClick={async () => {
                                            if (await confirmAsk({ title: `${v.name} — অনুমোদন দেবেন?`, body: `${KIND[v.kind]} (${v.ref}) — কাগজ দেখে নিশ্চিত হলে অনুমোদন দিন। ব্যবহারকারী SMS পাবেন।`, confirmText: 'হ্যাঁ, অনুমোদন' }))
                                                decide(v, 'approved');
                                        }}
                                    >
                                        <Check className="h-4 w-4" /> অনুমোদন
                                    </Button>
                                )}
                            </div>
                        ) : (
                            <div className="mt-3 flex flex-wrap items-center gap-2">
                                <StatusBadge status={v.status} />
                                {v.status === 'rejected' && v.reason && <span className="text-sm text-muted">কারণ: {v.reason}</span>}
                                {v.status === 'approved' && v.kind === 'pharmacy' && v.licenceExpiry && <span className="text-sm text-muted">{numberOf(v)} · মেয়াদ {fmtDate(v.licenceExpiry)}</span>}
                            </div>
                        )}
                    </Card>
                ))}
                <DataTablePagination type={pg.type} meta={pg.meta} page={pg.page} setPage={pg.setPage} loadMore={pg.loadMore} />
            </div>

            {/* paper viewer (demo: a placeholder card; real app: the uploaded image / PDF, zoom + rotate) */}
            <DetailDrawer
                open={!!viewing}
                onClose={() => setViewing(null)}
                title={viewing?.doc || ''}
                subtitle={viewing ? `${viewing.v.name} · ${KIND[viewing.v.kind]}` : ''}
            >
                {viewing && (
                    <div className="space-y-4">
                        <div className="grid aspect-[4/3] place-items-center rounded-2xl bg-slate-100 text-center ring-1 ring-line">
                            <div className="text-sm text-muted">
                                <ImageIcon className="mx-auto mb-1 h-10 w-10 text-slate-400" />
                                {viewing.doc}
                                <div className="text-xs">নমুনা — আসল অ্যাপে কাগজের ছবি, বড় করা ও ঘোরানো যাবে</div>
                            </div>
                        </div>
                        <Card className="p-3">
                            <dl>
                                <KV k="নাম" v={viewing.v.name} />
                                <KV k="নম্বর" v={viewing.v.kind === 'pharmacy' ? numberOf(viewing.v) : viewing.v.ref} />
                                <KV k="জারির তারিখ" v={viewing.v.issued ? fmtDate(viewing.v.issued) : '— (কাগজে দেখুন)'} />
                                <KV k="মেয়াদ শেষ" v={viewing.v.licenceExpiry ? `${fmtDate(viewing.v.licenceExpiry)}${daysUntil(viewing.v.licenceExpiry) <= 0 ? ' — শেষ হয়ে গেছে' : ''}` : '— (কাগজে দেখুন)'} />
                            </dl>
                        </Card>
                        {viewing.v.docs.length > 1 && (
                            <div className="flex flex-wrap gap-2">
                                {viewing.v.docs.map((d) => (
                                    <Button key={d} size="sm" variant={d === viewing.doc ? 'primary' : 'outline'} onClick={() => setViewing({ ...viewing, doc: d })}>{d}</Button>
                                ))}
                            </div>
                        )}
                        <p className="text-xs text-muted">নাম, নম্বর আর মেয়াদ কাগজের সাথে মিলিয়ে তবে অনুমোদন দিন।</p>
                    </div>
                )}
            </DetailDrawer>

            <ReasonSheet
                open={!!rejecting}
                onClose={() => setRejecting(null)}
                title={`বাতিল — ${rejecting?.name || ''}`}
                presets={rejecting?.kind === 'instructor' ? ['রেজিস্ট্রেশন নম্বর যাচাই হয়নি', 'নমুনা ক্লাস দিন', 'বিষয়টা চিকিৎসা-নিরাপদ নয় — বদলে দিন', 'পরিচয়পত্র অস্পষ্ট'] : ['ছবি অস্পষ্ট — আবার আপলোড করুন', 'লাইসেন্সের মেয়াদ শেষ', 'নাম লাইসেন্সের সাথে মেলে না', 'BMDC নম্বর যাচাই হয়নি']}
                cta="বাতিল করুন ও কারণ পাঠান"
                onSubmit={(reason) => {
                    decide(rejecting, 'rejected', reason);
                    setRejecting(null);
                }}
            />
        </div>
    );
}
