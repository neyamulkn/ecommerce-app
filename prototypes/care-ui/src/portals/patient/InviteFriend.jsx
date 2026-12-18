// "বন্ধুকে আনুন" (docs/growth-marketplace.md §4): invite link / QR = member_code. Both get ৳৫০ credit after the
// friend's FIRST booking — credit, not cash; released only after the friend pays (anti-fraud checks on the server).

import { useState } from 'react';
import { Copy, Gift, MessageCircle, Send } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, EmptyState, Field, Input } from '../../ui/kit';
import { fmtDate, taka } from '../../lib/format';
import { FakeQR, PtDrawer, bnDigits } from './common';
import { PATIENT_REWARD, REF_STATUS } from '../../mock/slices/growth';

// English for REF_STATUS (mock/slices/growth.js has Bangla only)
const REF_EN = { invited: 'Link sent', joined: 'Joined — first booking pending', rewarded: 'Both got ৳50 credit' };

export default function InviteFriend({ me, onClose }) {
    const { gr_referrals = [], gr_inviteFriend, notify, L } = useStore();
    const [phone, setPhone] = useState('');
    const link = `nkhealth.app/i/${me.memberCode}`;
    const mine = gr_referrals.filter((r) => r.ownerId === me.id);
    const earned = mine.filter((r) => r.status === 'rewarded').reduce((a, r) => a + (r.reward || 0), 0);
    const ok = phone.replace(/\D/g, '').length === 11;
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(`https://${link}`);
            notify(L('লিংক কপি হয়েছে', 'Link copied'));
        } catch {
            notify(L(`লিংক: ${link}`, `Link: ${link}`), 'info');
        }
    };
    return (
        <PtDrawer open onClose={onClose} title={L('বন্ধুকে আনুন', 'Invite a friend')} subtitle={L(`দুজনেই ${taka(PATIENT_REWARD)} ক্রেডিট`, `${taka(PATIENT_REWARD)} credit for both of you`)}>
            <div data-tour="pt-invite" className="space-y-4">
                <div className="flex items-center gap-3 rounded-2xl bg-amber-50 p-3 ring-1 ring-amber-200">
                    <FakeQR value={link} size={96} />
                    <div className="min-w-0">
                        <div className="text-xs text-muted">{L('আপনার আমন্ত্রণ কোড', 'Your invite code')}</div>
                        <div className="font-mono text-lg font-bold tracking-widest">{me.memberCode}</div>
                        <div className="truncate text-xs text-brand-700">{link}</div>
                        <div className="mt-1 text-[11px] text-muted">{L('QR দেখান বা লিংক পাঠান (ডেমো QR)', 'Show the QR or send the link (demo QR)')}</div>
                    </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                    <Button variant="outline" onClick={copy}>
                        <Copy className="h-4 w-4" /> {L('লিংক কপি', 'Copy link')}
                    </Button>
                    <Button variant="soft" onClick={() => notify(L('WhatsApp খুলবে — লিংকসহ মেসেজ তৈরি (ডেমো)', 'WhatsApp will open — message with link ready (demo)'), 'info')}>
                        <MessageCircle className="h-4 w-4" /> WhatsApp
                    </Button>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 text-sm">
                    <div className="mb-1 flex items-center gap-1.5 font-semibold">
                        <Gift className="h-4 w-4 text-amber-600" /> {L('নিয়ম', 'Rules')}
                    </div>
                    <ul className="space-y-1 text-[13px] text-slate-700">
                        <li>• {L('বন্ধু আপনার লিংক/কোডে যোগ দিয়ে', 'When your friend joins with your link/code and makes the')} <b>{L('প্রথম ডাক্তার বুকিং', 'first doctor booking')}</b> {L(`করলে দুজনেই ${taka(PATIENT_REWARD)} ক্রেডিট পাবেন।`, `you both get ${taka(PATIENT_REWARD)} credit.`)}</li>
                        <li>• {L('ক্রেডিট পরের বুকিংয়ে নিজে থেকে কাটা যায় — নগদ টাকা নয়, তোলা যায় না।', 'Credit is used by itself on your next booking — it is not cash and cannot be withdrawn.')}</li>
                        <li>• {L('একই ফোন/ডিভাইস থেকে নিজেকে আমন্ত্রণ চলবে না; মাসে সর্বোচ্চ ১০ জন।', 'You cannot invite yourself from the same phone/device; at most 10 people a month.')}</li>
                    </ul>
                </div>
                <form
                    className="space-y-2"
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (!ok) return;
                        gr_inviteFriend(me.id, phone);
                        setPhone('');
                    }}
                >
                    <Field label={L('বন্ধুর মোবাইলে SMS পাঠান', 'Send SMS to friend’s mobile')}>
                        <div className="grid grid-cols-[1fr_auto] gap-2">
                            <Input inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" aria-label={L('বন্ধুর মোবাইল', 'Friend’s mobile')} />
                            <Button type="submit" disabled={!ok}>
                                <Send className="h-4 w-4" /> {L('পাঠান', 'Send')}
                            </Button>
                        </div>
                    </Field>
                </form>
                <div>
                    <div className="mb-2 flex items-center justify-between">
                        <span className="text-[15px] font-semibold">{L('যাদের ডেকেছেন', 'People you invited')}</span>
                        <Badge tone="green">{L('পেয়েছেন', 'Earned')} {taka(earned)}</Badge>
                    </div>
                    <div className="divide-y divide-line rounded-xl border border-line">
                        {mine.map((r) => (
                            <div key={r.id} className="flex min-h-14 items-center gap-3 px-3 py-2.5">
                                <div className="min-w-0 flex-1">
                                    <div className="truncate text-sm font-medium">{r.friend || bnDigits(r.phone)}</div>
                                    <div className="text-xs text-muted">
                                        {r.friend ? `${bnDigits(r.phone)} · ` : ''}
                                        {fmtDate(r.at)}
                                        {r.bookedAt ? L(` · প্রথম বুকিং ${fmtDate(r.bookedAt)}`, ` · first booking ${fmtDate(r.bookedAt)}`) : ''}
                                    </div>
                                </div>
                                <Badge tone={REF_STATUS[r.status].tone}>{L(REF_STATUS[r.status].bn, REF_EN[r.status])}</Badge>
                            </div>
                        ))}
                        {!mine.length && <EmptyState compact tone="slate" icon={Gift} title={L('এখনো কাউকে ডাকেননি', 'You have not invited anyone yet')} text={L('উপরের লিংক বা QR বন্ধুকে দিন।', 'Give the link or QR above to a friend.')} />}
                    </div>
                </div>
            </div>
        </PtDrawer>
    );
}
