// Voice order at the counter: tap the mic, say "নাপা দুই পাতা আর সেকলো এক বক্স", check the list, one tap → cart.
// mode="paste": the customer's WhatsApp / SMS order list is pasted instead (same parser, no re-typing).
// Nothing is added without the tap. Unknown words show "পাওয়া যায়নি" and are left out.

import { useEffect, useMemo } from 'react';
import { Mic, MicOff, Check, AlertTriangle, ClipboardPaste } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { Button, Drawer, Input } from '../../../ui/kit';
import { fmtQty, digits, cx } from '../../../lib/format';
import { parseSpoken, useSpeech } from './voice';

const SAMPLES = ['নাপা দুই পাতা আর সেকলো এক বক্স', 'ফেক্সো ১ পাতা, ওরস্যালাইন ৫টা', 'সার্জেল দুই পাতা'];
const PASTE_SAMPLE = 'ভাই এগুলো রেডি রাখবেন\n1. Napa 500 - 2 pata\n2. Seclo 20mg x1 box\n3. Fexo 120 ২ পাতা';

export default function VoiceSheet({ open, onClose, onAdd, mode = 'voice' }) {
    const { medicines, L } = useStore();
    const paste = mode === 'paste';
    const sp = useSpeech('bn-BD');
    useEffect(() => {
        if (open && sp.supported && !paste) sp.start();
        if (!open) {
            sp.stop();
            sp.setText('');
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);
    const items = useMemo(() => parseSpoken(sp.text, medicines), [sp.text, medicines]);
    const found = items.filter((x) => x.med);
    const fromClipboard = async () => {
        try {
            const t = await navigator.clipboard.readText();
            if (t) sp.setText(t);
        } catch {
            /* clipboard blocked — the box below still takes a long-press paste */
        }
    };

    return (
        <Drawer
            open={open}
            onClose={onClose}
            title={paste ? L('WhatsApp / SMS অর্ডার', 'WhatsApp / SMS order') : L('মুখে বলে বিক্রি', 'Sell by speaking')}
            subtitle={paste ? L('কাস্টমারের পাঠানো লিস্ট কপি করে এখানে পেস্ট করুন', 'Copy the list the customer sent and paste it here') : L('ওষুধের নাম, কয়টা আর কোন একক বলুন', 'Say the medicine name, how many and which unit')}
            footer={
                <Button size="lg" className="w-full" disabled={!found.length} onClick={() => (onAdd(found.map((x) => ({ medicineId: x.medicineId, unit: x.unit, qty: x.qty }))), onClose())}>
                    <Check className="h-5 w-5" /> {L(digits(`${found.length}টা ওষুধ কার্টে দিন`), `Add ${found.length} medicines to cart`)}
                </Button>
            }
        >
            <div className="space-y-4">
                {paste ? (
                    <>
                        <Button variant="outline" className="w-full" onClick={fromClipboard}>
                            <ClipboardPaste className="h-5 w-5" /> {L('কপি করা লেখা বসান', 'Paste copied text')}
                        </Button>
                        <textarea
                            value={sp.text}
                            onChange={(e) => sp.setText(e.target.value)}
                            rows={6}
                            placeholder={L('যেমন:\n1. Napa 500 - 2 pata\n2. Seclo 20mg x1 box', 'For example:\n1. Napa 500 - 2 pata\n2. Seclo 20mg x1 box')}
                            aria-label={L('পেস্ট করা অর্ডার', 'Pasted order')}
                            className="w-full rounded-xl border border-line p-3 text-sm outline-none focus:ring-2 focus:ring-brand-500"
                        />
                        {!sp.text && (
                            <button type="button" onClick={() => sp.setText(PASTE_SAMPLE)} className="min-h-11 rounded-full px-3 text-sm ring-1 ring-line hover:bg-slate-50">
                                {L('নমুনা মেসেজ দিয়ে দেখুন', 'Try with a sample message')}
                            </button>
                        )}
                    </>
                ) : (
                    <>
                        <button
                            type="button"
                            onClick={() => (sp.listening ? sp.stop() : sp.start())}
                            disabled={!sp.supported}
                            className={cx('mx-auto grid h-24 w-24 place-items-center rounded-full text-white transition', sp.listening ? 'animate-pulse bg-rose-600' : 'bg-brand-600', !sp.supported && 'bg-slate-300')}
                            aria-label={sp.listening ? L('শোনা বন্ধ', 'Stop listening') : L('বলা শুরু করুন', 'Start speaking')}
                        >
                            {sp.supported ? <Mic className="h-10 w-10" /> : <MicOff className="h-10 w-10" />}
                        </button>
                        <p className="text-center text-sm text-muted">{!sp.supported ? L('এই ব্রাউজারে মাইক চলে না — নিচে লিখুন বা নমুনা চাপুন', 'The mic does not work in this browser — type below or tap a sample') : sp.listening ? L('শুনছি… বলা শেষ হলে নিজে থামবে', 'Listening… stops by itself when you finish') : L('মাইকে চাপ দিয়ে আবার বলুন', 'Tap the mic and speak again')}</p>
                        <Input value={sp.text} onChange={(e) => sp.setText(e.target.value)} placeholder={L('যেমন: নাপা দুই পাতা আর সেকলো এক বক্স', 'e.g. Napa two strips and Seclo one box')} aria-label={L('যা বলেছেন', 'What you said')} />
                        {!sp.text && (
                            <div className="flex flex-wrap gap-1.5">
                                {SAMPLES.map((s) => (
                                    <button key={s} type="button" onClick={() => sp.setText(s)} className="min-h-11 rounded-full px-3 text-sm ring-1 ring-line hover:bg-slate-50">
                                        {s}
                                    </button>
                                ))}
                            </div>
                        )}
                    </>
                )}
                {items.length > 0 && (
                    <ul className="space-y-2">
                        {items.map((x, i) => (
                            <li key={i} className={cx('flex items-center gap-3 rounded-xl border p-3', x.med ? 'border-emerald-200' : 'border-rose-200 bg-rose-50/50', !x.med && paste && 'opacity-60')}>
                                {x.med ? <Check className="h-5 w-5 shrink-0 text-emerald-600" /> : <AlertTriangle className="h-5 w-5 shrink-0 text-rose-600" />}
                                <div className="min-w-0 flex-1">
                                    <div className="font-medium">{x.med ? x.med.brand : paste ? L('ওষুধ নয় / পাওয়া যায়নি — বাদ', 'Not a medicine / not found — left out') : L('পাওয়া যায়নি', 'Not found')}</div>
                                    <div className="truncate text-xs text-muted">“{x.said}”</div>
                                </div>
                                {x.med && <span className="tabular-nums">{fmtQty(x.qty, x.unit)}</span>}
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </Drawer>
    );
}
