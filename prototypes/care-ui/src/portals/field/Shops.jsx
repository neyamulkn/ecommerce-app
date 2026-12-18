// দোকান ও বাকি — the field person's own shop list: due they recorded, last visit, one tap memo / টাকা নিন / কল.
// Delivery role: tick "আজ দিতে হবে" to build today's route.
import { useState } from 'react';
import { Plus, Phone, Wallet, ReceiptText, Smartphone, Truck, MessagesSquare } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, Drawer, Field, FormDrawer, Input, PageHeader, Segmented } from '../../ui/kit';
import { taka, fmtDate, cx } from '../../lib/format';
import MemoSheet from './MemoSheet';
import TradeChat from '../../ui/TradeChat';
import { pairKey, unreadOf } from '../../mock/slices/tradeChat';
import { defaultRate } from '../../mock/slices/field';

export function CollectInline({ shop, onDone }) {
    const st = useStore();
    const [amount, setAmount] = useState('');
    const [method, setMethod] = useState('Cash');
    return (
        <div className="mt-2 space-y-2">
            <Input autoFocus inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={`কত নিলেন (বাকি ${taka(shop.due)})`} />
            <Segmented value={method} onChange={setMethod} options={[{ value: 'Cash', label: 'নগদ' }, { value: 'bKash', label: 'bKash' }]} />
            {shop.onApp && <p className="text-[11px] text-muted">দোকান অ্যাপে আছে — তারা "ঠিক আছে" বললে তাদের খাতাতেও কমবে।</p>}
            <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" onClick={onDone}>বাতিল</Button>
                <Button disabled={!(parseFloat(amount) > 0)} onClick={() => { st.field_collect({ shopId: shop.id, amount: parseFloat(amount), method }); onDone(); }}>সেভ</Button>
            </div>
        </div>
    );
}

/**
 * "দুই খাতা" for a shop on the app: my book vs the shop's own book for my employer. They differ only by what is
 * still waiting (cash the shop hasn't confirmed, goods it hasn't counted in) — said in plain words.
 */
export function BooksLine({ shop }) {
    const st = useStore();
    if (!shop.onApp) return null;
    const ws = st.field_ws;
    const theirs = st.suppliers.find((x) => x.id === ws.employer.supplierId)?.due || 0;
    const cashWait = st.field_collections.filter((c) => c.shopId === shop.id && c.status === 'pending').reduce((a, c) => a + c.amount, 0);
    const goodsWait = st.field_memos
        .filter((m) => m.shopId === shop.id && m.poId && m.status !== 'ordered' && st.purchaseOrders.find((p) => p.id === m.poId)?.status === 'dispatched')
        .reduce((a, m) => a + m.total, 0);
    const expected = theirs - cashWait + goodsWait;
    const same = Math.abs(expected - (shop.due || 0)) < 1;
    return (
        <div className={cx('mt-2 rounded-xl px-3 py-2 text-xs', same ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900')}>
            দোকানের খাতায় {taka(theirs)}{' '}
            {same ? (cashWait || goodsWait ? `— মিলবে ✓ (${[cashWait && `${taka(cashWait)} টাকা নিশ্চিত বাকি`, goodsWait && `${taka(goodsWait)} মাল গুনে নেওয়া বাকি`].filter(Boolean).join(' · ')})` : '— মিলেছে ✓') : `— আপনার খাতায় ${taka(shop.due)}, মেলেনি; দোকানের সাথে "কথা"-য় মিলিয়ে নিন`}
        </div>
    );
}

export default function Shops() {
    const st = useStore();
    const { field_shops: shops, field_ws: ws, field_route: route } = st;
    const [memo, setMemo] = useState(null);
    const [chat, setChat] = useState(null); // shop id
    const [draft, setDraft] = useState(null); // order draft from the chat
    const [collect, setCollect] = useState(null);
    const [adding, setAdding] = useState(false);
    const [f, setF] = useState({ name: '', phone: '', area: '' });
    const delivery = ws.role === 'delivery';
    const sorted = [...shops].sort((a, b) => b.due - a.due);
    const ro = ws.status === 'linked'; // owner took this book → now only to look back at
    return (
        <div className="mx-auto max-w-3xl">
            <PageHeader title="দোকান ও বাকি" en="Shops" subtitle={ro ? `আগের খাতা — শুধু দেখা যায় · নতুন কাজ ${ws.employer.name}-এর অ্যাপে` : `আপনার নিজের খাতা · ${ws.employer.name}`} primary={ro ? undefined : { label: 'দোকান যোগ', icon: Plus, onClick: () => setAdding(true) }} />
            <div className="space-y-2">
                {sorted.map((s) => (
                    <Card key={s.id} className="p-4">
                        <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5 font-semibold">{s.name} {s.onApp && <Badge tone="green"><Smartphone className="h-3 w-3" /> অ্যাপে</Badge>}</div>
                                <div className="text-xs text-muted">{s.area}{s.lastVisit ? ` · শেষ গেছেন ${fmtDate(s.lastVisit)}` : ''}</div>
                            </div>
                            <div className="text-right">
                                <div className={cx('font-semibold tabular-nums', s.due ? 'text-rose-700' : 'text-emerald-700')}>{taka(s.due)}</div>
                                <div className="text-[11px] text-muted">বাকি</div>
                            </div>
                        </div>
                        <BooksLine shop={s} />
                        {ro ? null : collect === s.id ? (
                            <CollectInline shop={s} onDone={() => setCollect(null)} />
                        ) : (
                            <div className="mt-3 grid grid-cols-3 gap-2">
                                {s.onApp ? (
                                    <Button variant="outline" onClick={() => setChat(s.id)} className="relative">
                                        <MessagesSquare className="h-4 w-4" /> কথা
                                        {unreadOf(st, pairKey(ws.employer.supplierId, 'shifa'), 'supplier') > 0 && <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full bg-rose-500" aria-label="নতুন মেসেজ" />}
                                    </Button>
                                ) : (
                                    <a href={`tel:${s.phone}`} className="flex h-11 items-center justify-center gap-1 rounded-xl border border-line text-sm"><Phone className="h-4 w-4" /> কল</a>
                                )}
                                <Button variant="outline" onClick={() => setCollect(s.id)} aria-label="টাকা নিন"><Wallet className="h-4 w-4" /> টাকা</Button>
                                <Button onClick={() => setMemo(s.id)}><ReceiptText className="h-4 w-4" /> মেমো</Button>
                            </div>
                        )}
                        {delivery && !ro && (
                            <button type="button" onClick={() => st.field_toggleRoute(s.id)} aria-pressed={route.includes(s.id)} className={cx('mt-2 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl text-sm ring-1', route.includes(s.id) ? 'bg-brand-700 text-white ring-brand-700' : 'ring-line')}>
                                <Truck className="h-4 w-4" /> {route.includes(s.id) ? 'আজকের রুটে আছে' : 'আজ দিতে হবে'}
                            </button>
                        )}
                    </Card>
                ))}
            </div>
            <MemoSheet open={!!memo} onClose={() => setMemo(null)} shopId={memo} />
            {/* Same "কথা" as the company app (text, photo, voice, AI order draft) — the draft opens this book's memo form. */}
            <Drawer open={!!chat && !draft} onClose={() => setChat(null)} title={`কথা — ${shops.find((x) => x.id === chat)?.name || ''}`} wide>
                {chat && (
                    <TradeChat
                        supplierId={ws.employer.supplierId}
                        outletId="shifa"
                        side="supplier"
                        meName={`${ws.name} (MR, ${ws.employer.name})`}
                        other={{ name: shops.find((x) => x.id === chat)?.name, phone: shops.find((x) => x.id === chat)?.phone }}
                        catalog={st.medicines.map((m) => ({ id: m.id, medicineId: m.id, unit: m.pack[0].unit, rate: defaultRate(m), available: true }))}
                        onMakeOrder={(d) => setDraft(d)}
                        height="max-h-[50vh]"
                    />
                )}
            </Drawer>
            <MemoSheet open={!!draft} onClose={() => setDraft(null)} shopId={chat} initialLines={draft?.lines} note={draft?.note} onDone={(id) => draft?.link?.(id)} />
            <FormDrawer open={adding} onClose={() => setAdding(false)} title="দোকান যোগ" saveDisabled={!f.name.trim() || f.phone.replace(/\D/g, '').length < 11} onSave={() => { st.field_addShop(f); setAdding(false); setF({ name: '', phone: '', area: '' }); }}>
                <div className="space-y-3">
                    <Field label="দোকানের নাম"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
                    <Field label="মোবাইল" hint="দোকান অ্যাপে থাকলে নিজে থেকে চিনে নেবে"><Input inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="01XXXXXXXXX" /></Field>
                    <Field label="এলাকা"><Input value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} placeholder="যেমন Mirpur 10" /></Field>
                </div>
            </FormDrawer>
        </div>
    );
}
