// ফার্মেসির অর্ডার ও দরদাম — what shops sent (their buy lists) and their bargaining, answered line by line
// (docs/cross/order-deal.md). Tabs: উত্তর দিন (new / shop bargained) · উত্তর গেছে · শেষ. Several at once:
// "সবগুলোতে রাজি" (each line at the shop's asked / wanted / your normal price). The supplier's own rule sits on top:
// agree by itself when the shop's price is not below catalog − X% (the shop never sees X), loose strips + Y%, which
// units are sold. `?d=<deal id>` opens that card.

import { useSearchParams } from 'react-router-dom';
import { CheckCheck, Inbox, Settings2, Sparkles, ClipboardList, Handshake, CheckCircle2, ShoppingCart } from 'lucide-react';
import { useStore } from '../../mock/store';
import { HowItWorks } from '../../ui/Motion';
import { Button, ChipTabs, EmptyState, PageHeader, Popover, Select, confirmAsk } from '../../ui/kit';
import { fmtNum } from '../../lib/format';
import DealCard from '../../ui/DealCard';
import { ME } from './util';

export default function OrderTalk() {
    const st = useStore();
    const { dl_deals = [], sup_dealRules: rule, dl_replyAll, L } = st;
    const [params, setParams] = useSearchParams();
    const openDeal = params.get('d');
    const mine = dl_deals.filter((d) => d.supplierId === ME);
    const todo = mine.filter((d) => ['sent', 'countered'].includes(d.status));
    const sent = mine.filter((d) => d.status === 'answered');
    const done = mine.filter((d) => ['ordered', 'cancelled'].includes(d.status));
    const tab = params.get('tab') || (openDeal && done.some((d) => d.id === openDeal) ? 'done' : openDeal && sent.some((d) => d.id === openDeal) ? 'sent' : 'todo');
    const rows = { todo, sent, done }[tab];

    return (
        <div className="mx-auto max-w-4xl">
            <PageHeader title="ফার্মেসির অর্ডার ও দরদাম" en="Shop orders & bargaining" subtitle={L('দোকানের পাঠানো লিস্ট — লাইন ধরে রাজি / অন্য দাম / কম আছে / নেই; দোকান রাজি হলে অর্ডার নিজে থেকেই তৈরি', 'Lists shops sent — per line: agree / other price / short / none; when the shop agrees the order is made by itself')} actions={<RulesPopover />} />
            <HowItWorks
                id="supplier-order-talk"
                steps={[
                    { icon: ClipboardList, t: L('দোকানের লিস্ট', 'Shop list') },
                    { icon: Handshake, t: L('লাইন ধরে উত্তর', 'Reply per line') },
                    { icon: CheckCircle2, t: L('দোকান রাজি', 'Shop agrees') },
                    { icon: ShoppingCart, t: L('অর্ডার নিজে তৈরি', 'Order made itself') },
                ]}
                note={L('দোকান আবার দর কষলে কার্ডটা আবার “উত্তর দিন”-এ আসে', 'If the shop bargains again, the card comes back to “Reply”')}
            />
            <p className="mb-3 flex flex-wrap items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-900 ring-1 ring-emerald-200">
                <Sparkles className="h-3.5 w-3.5" />
                {rule.autoAgree ? L(`আপনার নিয়ম: দোকানের দাম আপনার দামের ${fmtNum(rule.floorPct)}% এর বেশি কম না হলে নিজে রাজি`, `Your rule: auto-agree if the shop's price is not more than ${fmtNum(rule.floorPct)}% below yours`) : L('নিজে রাজি বন্ধ — সব উত্তর আপনি দেবেন', 'Auto-agree off — you reply to all')} · {L('ভাঙা পাতা', 'loose strip')} +{fmtNum(rule.loosePct)}% · {L('দোকান আপনার সর্বনিম্ন দাম দেখে না', 'shop never sees your lowest price')}
            </p>
            <ChipTabs
                value={tab}
                onChange={(t) => setParams({ tab: t })}
                items={[
                    { value: 'todo', label: L('উত্তর দিন', 'Reply'), count: todo.length ? fmtNum(todo.length) : undefined },
                    { value: 'sent', label: L('উত্তর গেছে', 'Replied'), count: sent.length ? fmtNum(sent.length) : undefined },
                    { value: 'done', label: L('শেষ', 'Done'), count: done.length ? fmtNum(done.length) : undefined },
                ]}
            />
            {tab === 'todo' && todo.length > 1 && (
                <div className="mb-3 flex justify-end">
                    <Button
                        size="sm"
                        variant="soft"
                        onClick={async () => {
                            if (await confirmAsk({ title: L(`${fmtNum(todo.length)}টা অর্ডারে রাজি?`, `Agree to ${fmtNum(todo.length)} orders?`), body: L('প্রতিটা লাইন দোকানের চাওয়া দামে, না থাকলে আপনার সাধারণ দামে। কম আছে / নেই থাকলে আলাদা করে খুলে উত্তর দিন।', 'Each line at the shop\'s asked price, else your normal price. For short / none, open and reply one by one.'), confirmText: L('সবগুলোতে রাজি', 'Agree to all') })) dl_replyAll(todo.map((d) => d.id));
                        }}
                    >
                        <CheckCheck className="h-4 w-4" /> {L('সবগুলোতে রাজি', 'Agree to all')}
                    </Button>
                </div>
            )}
            <div className="space-y-3">
                {!rows.length && <EmptyState icon={Inbox} title={tab === 'todo' ? L('এখন উত্তর দেওয়ার কিছু নেই', 'Nothing to reply now') : L('এখানে কিছু নেই', 'Nothing here')} text={tab === 'todo' ? L('দোকান কেনার লিস্ট পাঠালে বা দর কষলে এখানে আসবে — আর মেসেজেও দেখাবে।', 'When a shop sends a buy list or bargains, it comes here — and in messages too.') : undefined} compact />}
                {rows.map((d) => (
                    <DealCard key={d.id} deal={d} side="supplier" open={d.id === openDeal || tab === 'todo'} />
                ))}
            </div>
        </div>
    );
}

/** The supplier's own bargaining rule. */
function RulesPopover() {
    const { sup_dealRules: r, sup_setDealRules, L } = useStore();
    return (
        <Popover
            title={L('দরদাম ও একক — আপনার নিয়ম', 'Pricing & units — your rule')}
            width={320}
            placement="bottom-end"
            trigger={({ ref, props }) => (
                <Button ref={ref} {...props} variant="outline">
                    <Settings2 className="h-4 w-4" /> {L('নিয়ম', 'Rules')}
                </Button>
            )}
        >
            <div className="space-y-3 text-sm">
                <label className="flex min-h-11 items-center gap-2">
                    <input type="checkbox" className="h-5 w-5" checked={r.autoAgree} onChange={(e) => sup_setDealRules({ autoAgree: e.target.checked })} />
                    {L('দাম ঠিক থাকলে নিজে রাজি হোক', 'Auto-agree when the price is fine')}
                </label>
                <label className="block space-y-1">
                    <span className="text-xs text-muted">{L('সর্বনিম্ন — আপনার দাম থেকে কত % কম পর্যন্ত নিজে রাজি', 'Lowest — auto-agree up to how many % below your price')}</span>
                    <Select value={r.floorPct} onChange={(e) => sup_setDealRules({ floorPct: Number(e.target.value) })}>
                        {[0, 2, 3, 5, 8].map((v) => (
                            <option key={v} value={v}>
                                {v ? L(`${fmtNum(v)}% পর্যন্ত`, `Up to ${fmtNum(v)}%`) : L('এক টাকাও কম না', 'Not a taka less')}
                            </option>
                        ))}
                    </Select>
                </label>
                <label className="block space-y-1">
                    <span className="text-xs text-muted">{L('ভাঙিয়ে (পাতা / পিস) দিলে দাম বেশি', 'Extra price for loose (strip / piece)')}</span>
                    <Select value={r.loosePct} onChange={(e) => sup_setDealRules({ loosePct: Number(e.target.value) })}>
                        {[0, 2, 3, 5].map((v) => (
                            <option key={v} value={v}>
                                {v ? `+${fmtNum(v)}%` : L('বক্সের হিসাবেই', 'Same as box rate')}
                            </option>
                        ))}
                    </Select>
                </label>
                <label className="block space-y-1">
                    <span className="text-xs text-muted">{L('কোন এককে দেন', 'Units you sell in')}</span>
                    <Select value={r.loose} onChange={(e) => sup_setDealRules({ loose: e.target.value })}>
                        <option value="none">{L('শুধু বক্স', 'Box only')}</option>
                        <option value="strip">{L('বক্স আর পাতা', 'Box and strip')}</option>
                        <option value="all">{L('বক্স, পাতা আর পিস', 'Box, strip and piece')}</option>
                    </Select>
                </label>
                <p className="text-xs text-muted">{L('দোকান আপনার সর্বনিম্ন দাম কখনো দেখে না — শুধু দেখে আপনি রাজি হলেন কিনা।', 'The shop never sees your lowest price — only whether you agreed.')}</p>
            </div>
        </Popover>
    );
}
