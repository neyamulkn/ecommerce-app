// Marketing kit — referral link, QR, brochures, campaign coupon.

import { Copy, Share2, FileText, Video, Ticket } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Button, Card, PageHeader, SectionTitle } from '../../ui/kit';
import { FakeQr, useCopy } from '../admin/common';

const KIT = [
    { icon: FileText, name: 'ব্রোশিওর — ফার্মেসি মালিকের জন্য (বাংলা, A5)', kind: 'PDF' },
    { icon: FileText, name: 'এক পাতার দাম ও প্ল্যান (Starter / Pro)', kind: 'PDF' },
    { icon: Video, name: '২ মিনিটের POS ডেমো ভিডিও', kind: 'Video' },
    { icon: FileText, name: 'দোকানে লাগানোর পোস্টার (QR সহ)', kind: 'PDF' },
];

export default function MarketingKit() {
    const { ptn_profile: p, adm_coupons, notify } = useStore();
    const copy = useCopy();
    const coupon = adm_coupons.find((c) => c.code === 'RANGPUR30');
    // the signup door with the partner code — Join.jsx reads ?ref= and keeps the shop in this partner's name
    const link = `${window.location.origin}${window.location.pathname}#/join?as=pharmacy&ref=${encodeURIComponent(p.code)}`;
    return (
        <div>
            <PageHeader title="প্রচার সামগ্রী" en="Marketing kit" subtitle="রেফারেল লিংক, QR, ব্রোশিওর ও ভিডিও" />
            <div className="grid gap-4 lg:grid-cols-2">
                <Card className="p-4 text-center">
                    <SectionTitle>আপনার রেফারেল</SectionTitle>
                    <FakeQr text={link} size={190} />
                    <div className="mt-3 break-all rounded-xl bg-slate-50 p-2 text-sm">{link}</div>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                        <Button variant="outline" onClick={() => copy(link, 'রেফারেল লিংক কপি হয়েছে')}><Copy className="h-4 w-4" /> কপি</Button>
                        <Button onClick={() => notify('WhatsApp খুলবে — লিংক ও ছোট বার্তা সহ')}><Share2 className="h-4 w-4" /> শেয়ার</Button>
                    </div>
                    <p className="mt-2 text-xs text-muted">এই লিংক/QR দিয়ে সাইনআপ করলে ফার্মেসি আপনার নামে থাকবে। লিংক ছাড়া এলে দোকান সাইনআপের সময় আপনার কোড <b className="font-mono">{p.code}</b> লিখতে পারবে।</p>
                </Card>
                <div className="space-y-4">
                    {coupon && (
                        <Card className="flex items-center gap-3 p-4">
                            <Ticket className="h-6 w-6 text-brand-700" />
                            <div className="flex-1"><div className="font-mono font-semibold">{coupon.code}</div><div className="text-sm text-muted">{coupon.discount}</div></div>
                            <Button variant="outline" onClick={() => copy(coupon.code, 'কুপন কপি হয়েছে')}>কপি</Button>
                        </Card>
                    )}
                    <Card className="p-4">
                        <SectionTitle>ব্রোশিওর ও ভিডিও</SectionTitle>
                        <div className="divide-y divide-line">
                            {KIT.map((k) => (
                                <div key={k.name} className="flex items-center gap-3 py-2.5">
                                    <k.icon className="h-5 w-5 shrink-0 text-slate-500" />
                                    <span className="flex-1 text-sm">{k.name}</span>
                                    <Button variant="link" onClick={() => notify(`${k.kind === 'Video' ? 'ভিডিও' : 'PDF'} — আসল অ্যাপে ডাউনলোড/শেয়ার হবে (আপনার QR বসানো থাকবে)`)}>খুলুন</Button>
                                </div>
                            ))}
                        </div>
                    </Card>
                </div>
            </div>
        </div>
    );
}
