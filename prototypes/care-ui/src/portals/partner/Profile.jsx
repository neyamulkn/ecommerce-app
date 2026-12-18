// Profile & KYC.

import { useState } from 'react';
import { Pencil, Upload, CheckCircle2, Circle, FileSignature } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, PageHeader, SectionTitle } from '../../ui/kit';
import { fmtDate, fmtNum, fmtTime } from '../../lib/format';
import { phoneKey } from '../../lib/contact';
import { FormSheet, KV } from '../admin/common';

const KYC = { nid: 'জাতীয় পরিচয়পত্র (দুই পাশ)', photo: 'ছবি', bkash: 'bKash নম্বর যাচাই', agreement: 'পার্টনার চুক্তি' };

export default function Profile() {
    const { ptn_profile: p, bizSet, notify } = useStore();
    const [edit, setEdit] = useState(false);
    const done = Object.values(p.kyc).filter((v) => v === 'done').length;
    const hold = p.payoutHoldUntil && new Date(p.payoutHoldUntil) > new Date();
    return (
        <div>
            <PageHeader title="প্রোফাইল ও KYC" en="Profile" subtitle="আপনার তথ্য আর পরিচয় যাচাইয়ের কাগজ" />
            <div className="grid gap-4 lg:grid-cols-2">
                <Card className="p-4">
                    <SectionTitle action={<Button variant="link" onClick={() => setEdit(true)}><Pencil className="h-4 w-4" /> বদলান</Button>}>প্রোফাইল</SectionTitle>
                    <dl>
                        <KV k="নাম" v={p.name} />
                        <KV k="পার্টনার ID" v={p.code} />
                        <KV k="মোবাইল" v={p.phone} />
                        <KV k="এলাকা" v={p.territory} />
                        <KV k="টাকা তোলার bKash" v={p.bkash} />
                        {hold && <KV k="টাকা তোলা বন্ধ" v={`${fmtDate(p.payoutHoldUntil)} ${fmtTime(p.payoutHoldUntil)} পর্যন্ত`} />}
                        <KV k="যোগ দিয়েছেন" v={fmtDate(p.joined)} />
                    </dl>
                </Card>
                <Card className="p-4">
                    <SectionTitle action={<Badge tone={done === 4 ? 'green' : 'amber'}>{fmtNum(done)}/৪</Badge>}>KYC (পরিচয় যাচাই)</SectionTitle>
                    <div className="divide-y divide-line">
                        {Object.entries(KYC).map(([k, label]) => (
                            <div key={k} className="flex items-center gap-3 py-2.5">
                                {p.kyc[k] === 'done' ? <CheckCircle2 className="h-5 w-5 text-emerald-600" /> : <Circle className="h-5 w-5 text-slate-300" />}
                                <span className="flex-1 text-sm">{label}</span>
                                {p.kyc[k] !== 'done' &&
                                    (k === 'agreement' ? (
                                        <Button variant="outline" onClick={() => bizSet('ptn_profile', (x) => ({ ...x, kyc: { ...x.kyc, agreement: 'done' } }), 'চুক্তি সই হয়েছে (OTP দিয়ে)')}><FileSignature className="h-4 w-4" /> সই করুন</Button>
                                    ) : (
                                        <Button variant="outline" onClick={() => notify('ক্যামেরা খুলবে — ছবি অ্যাডমিনের যাচাইয়ে যাবে')}><Upload className="h-4 w-4" /> আপলোড</Button>
                                    ))}
                            </div>
                        ))}
                    </div>
                </Card>
            </div>
            <FormSheet
                open={edit}
                onClose={() => setEdit(false)}
                title="প্রোফাইল"
                initial={p}
                fields={[
                    { key: 'name', label: 'নাম', required: true },
                    { key: 'bkash', label: 'টাকা তোলার bKash নম্বর', type: 'tel', required: true, hint: 'বদলালে OTP দিয়ে যাচাই হবে। নিরাপত্তার জন্য নম্বর বদলানোর পর ৪৮ ঘণ্টা টাকা তোলা বন্ধ থাকবে।' },
                ]}
                onSave={(v) => {
                    // a new payout number → payouts wait 48 hours (someone with the phone can't change it and cash out at once)
                    const changed = phoneKey(v.bkash) !== phoneKey(p.bkash);
                    const until = changed ? new Date(Date.now() + 48 * 3600e3).toISOString() : p.payoutHoldUntil;
                    bizSet('ptn_profile', (x) => ({ ...x, ...v, payoutHoldUntil: until }), changed ? 'bKash নম্বর বদলেছে — ৪৮ ঘণ্টা পর টাকা তুলতে পারবেন' : 'প্রোফাইল আপডেট');
                    setEdit(false);
                }}
            />
        </div>
    );
}
