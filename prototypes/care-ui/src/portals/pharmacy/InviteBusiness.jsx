// Settings → "অন্য দোকান বা ডাক্তার আনুন" (docs/growth-marketplace.md §4): 1 month free subscription per invited shop /
// doctor that signs up AND pays. Reward is for platform signups only — never for sending patients.

import { useState } from 'react';
import { Gift, Store, Stethoscope, UserPlus, Copy } from 'lucide-react';
import { useStore } from '../../mock/store';
import { shopOf } from '../../lib/shop';
import { Badge, Button, Field, FormPopover, Input, Segmented, Stat } from '../../ui/kit';
import { digits, fmtDate } from '../../lib/format';
import { INVITE_STATUS } from '../../mock/slices/growth';
import { OUR } from '../../mock/slices/pharmacyCare';


export default function InviteBusiness() {
    const st = useStore();
    const { gr_invites = [], gr_inviteBusiness, notify } = st;
    const CODE = shopOf(st).memberCode; // this shop's own member code (lib/shop.js)
    const mine = gr_invites.filter((x) => x.by === OUR);
    const months = mine.filter((x) => x.status === 'paid').length;
    const blank = { kind: 'pharmacy', name: '', phone: '', area: '' };
    const [f, setF] = useState(blank);
    const link = `nkhealth.app/j/${CODE}`;
    return (
        <div data-tour="settings-invite" className="max-w-2xl space-y-4">
            <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950 ring-1 ring-amber-200">
                <div className="mb-1 flex items-center gap-1.5 font-semibold">
                    <Gift className="h-4 w-4" /> প্রতি পেইড সাইনআপে ১ মাস ফ্রি
                </div>
                আপনার আমন্ত্রণে অন্য ফার্মেসি বা ডাক্তার যোগ দিয়ে প্রথম মাসের টাকা দিলে আপনার প্ল্যানে <b>১ মাস ফ্রি</b>। ট্রায়ালে পুরস্কার নেই। পুরস্কার শুধু প্ল্যাটফর্মে যোগ দেওয়ার জন্য — রোগী পাঠানোর জন্য কখনো নয়।
            </div>
            <div className="grid grid-cols-3 gap-2">
                <Stat label="আমন্ত্রণ" value={digits(mine.length)} />
                <Stat label="টাকা দিয়েছে" value={digits(months)} tone="green" />
                <Stat label="ফ্রি পেয়েছেন" value={`${digits(months)} মাস`} tone="brand" />
            </div>
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line p-3 text-sm">
                <div className="min-w-0 basis-full sm:basis-auto sm:flex-1">
                    <div className="text-xs text-muted">আপনার আমন্ত্রণ কোড</div>
                    <div className="font-mono font-bold tracking-widest">{CODE}</div>
                    <div className="truncate text-xs text-brand-700">{link}</div>
                </div>
                <Button
                    variant="outline"
                    onClick={async () => {
                        try {
                            await navigator.clipboard.writeText(`https://${link}`);
                            notify('লিংক কপি হয়েছে');
                        } catch {
                            notify(`লিংক: ${link}`, 'info');
                        }
                    }}
                >
                    <Copy className="h-4 w-4" /> লিংক কপি
                </Button>
                <FormPopover
                    title="দোকান বা ডাক্তারকে আমন্ত্রণ"
                    placement="bottom-end"
                    onOpenChange={(o) => o && setF(blank)}
                    saveText="আমন্ত্রণ পাঠান"
                    saveDisabled={!f.name.trim() || f.phone.replace(/\D/g, '').length !== 11}
                    onSave={() => gr_inviteBusiness(OUR, f)}
                    trigger={({ ref, props }) => (
                        <Button ref={ref} {...props}>
                            <UserPlus className="h-4 w-4" /> আমন্ত্রণ পাঠান
                        </Button>
                    )}
                >
                    <div className="space-y-3">
                        <Segmented value={f.kind} onChange={(v) => setF({ ...f, kind: v })} options={[{ value: 'pharmacy', label: 'ফার্মেসি' }, { value: 'doctor', label: 'ডাক্তার' }]} />
                        <Field label={f.kind === 'doctor' ? 'ডাক্তারের নাম' : 'দোকানের নাম'}>
                            <Input autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder={f.kind === 'doctor' ? 'Dr. …' : 'যেমন: Medicare Pharmacy'} />
                        </Field>
                        <Field label="মোবাইল">
                            <Input inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="01XXXXXXXXX" />
                        </Field>
                        <Field label="এলাকা (ঐচ্ছিক)">
                            <Input value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} placeholder="যেমন: Mirpur 11" />
                        </Field>
                    </div>
                </FormPopover>
            </div>
            <div className="divide-y divide-line rounded-xl border border-line">
                {mine.map((x) => {
                    const I = x.kind === 'doctor' ? Stethoscope : Store;
                    return (
                        <div key={x.id} className="flex min-h-14 flex-wrap items-center gap-3 px-3 py-2.5">
                            <I className="h-5 w-5 shrink-0 text-brand-700" />
                            <div className="min-w-0 flex-1">
                                <div className="truncate text-sm font-medium">{x.name}</div>
                                <div className="text-xs text-muted">
                                    {x.kind === 'doctor' ? 'ডাক্তার' : 'ফার্মেসি'}
                                    {x.area ? ` · ${x.area}` : ''} · {fmtDate(x.at)}
                                    {x.paidAt ? ` · টাকা দিয়েছে ${fmtDate(x.paidAt)}` : ''}
                                </div>
                            </div>
                            <div className="basis-full pl-8 sm:basis-auto sm:pl-0">
                                <Badge tone={INVITE_STATUS[x.status].tone}>{INVITE_STATUS[x.status].bn}</Badge>
                            </div>
                        </div>
                    );
                })}
                {!mine.length && <p className="p-4 text-center text-sm text-muted">এখনো কাউকে আমন্ত্রণ পাঠাননি</p>}
            </div>
        </div>
    );
}
