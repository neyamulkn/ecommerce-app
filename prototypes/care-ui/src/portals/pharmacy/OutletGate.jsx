// Work that happens AT a shop (sell, buy in, count, return, close the drawer) needs one outlet.
// The owner's "সব আউটলেট" view is for looking, not for working — this gate asks "কোন আউটলেটে?" in one tap.
// A warehouse stores and sends stock but has no counter, so selling pages point it to transfers instead.

import { Link, useNavigate } from 'react-router-dom';
import { Store, Building2, ArrowLeftRight, MapPin } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Card } from '../../ui/kit';
import { sessionOutlet, isWarehouse, isPausedOutlet, outletName } from '../../lib/outlets';
import { accessOf } from '../../mock/slices/session';

export default function OutletGate({ sell = false, standalone = false, children }) {
    const st = useStore();
    const { L, stk_outlets = [], sessionSetOutlet } = st;
    const navigate = useNavigate();
    const here = sessionOutlet(st);
    const allowed = accessOf(st).outlets;
    const pickAll = here === 'all';
    const warehouse = !pickAll && sell && isWarehouse(st, here);
    const paused = !pickAll && isPausedOutlet(st, here);
    if (!pickAll && !warehouse && !paused) return children;

    const choices = stk_outlets.filter((o) => allowed.includes(o.id) && !o.paused && (!sell || o.type !== 'warehouse'));
    const body = paused ? (
        <Card className="mx-auto max-w-lg p-5">
            <h2 className="text-lg font-semibold">{L(`${outletName(st, here)} — প্ল্যানের কারণে বন্ধ`, 'Outlet paused by plan')}</h2>
            <p className="mt-1 text-sm text-muted">{L('এখানকার সব হিসাব আর স্টক দেখা যায়, শুধু নতুন বিক্রি, কেনা বা গণনা হয় না। বড় প্ল্যান নিলে নিজে থেকে চালু হবে। চালু আউটলেট বাছুন:', 'Records stay visible; no new work here.')}</p>
            <div className="mt-4 space-y-2">
                {choices.map((o) => (
                    <button key={o.id} onClick={() => sessionSetOutlet(o.id)} className="flex min-h-12 w-full items-center gap-3 rounded-2xl border border-line p-3 text-left hover:border-brand-500">
                        <Store className="h-5 w-5 text-brand-700" /> <span className="font-medium">{o.name}</span>
                    </button>
                ))}
            </div>
        </Card>
    ) : (
        <Card className="mx-auto max-w-lg p-5">
            <div className="flex items-start gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-700">{warehouse ? <Building2 className="h-5 w-5" /> : <MapPin className="h-5 w-5" />}</span>
                <div>
                    <h2 className="text-lg font-semibold">{warehouse ? L('গুদাম থেকে বিক্রি হয় না', 'The warehouse has no counter') : L('কোন আউটলেটে কাজ করবেন?', 'Which outlet are you working in?')}</h2>
                    <p className="mt-1 text-sm text-muted">
                        {warehouse
                            ? L('গুদামের মাল দোকানে পাঠাতে ট্রান্সফার করুন, অথবা কোন দোকানে বিক্রি করবেন বেছে নিন।', 'Send stock to a shop with a transfer, or pick the shop to sell in.')
                            : L('"সব আউটলেট" শুধু দেখার জন্য। বিক্রি, মাল কেনা, গণনা, ফেরত আর দিনশেষ একটা দোকানের স্টক ও ক্যাশে হয়।', '"All outlets" is for looking. Selling, buying, counting, returns and day close happen in one shop’s stock and cash.')}
                    </p>
                </div>
            </div>
            <div className="mt-4 space-y-2">
                {choices.map((o) => (
                    <button key={o.id} onClick={() => sessionSetOutlet(o.id)} className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-line p-3 text-left hover:border-brand-500 hover:bg-brand-50">
                        {o.type === 'warehouse' ? <Building2 className="h-5 w-5 text-slate-500" /> : <Store className="h-5 w-5 text-brand-700" />}
                        <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">{o.name}</span>
                            <span className="block truncate text-xs text-muted">{o.address}</span>
                        </span>
                    </button>
                ))}
                {warehouse && (
                    <Link to="/pharmacy/transfers" className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-dashed border-line p-3 text-left hover:bg-slate-50">
                        <ArrowLeftRight className="h-5 w-5 text-brand-700" />
                        <span className="font-medium">{L('ট্রান্সফার — গুদাম থেকে দোকানে পাঠান', 'Transfer — send from warehouse to a shop')}</span>
                    </Link>
                )}
            </div>
            {standalone && (
                <button onClick={() => navigate('/pharmacy')} className="mt-4 text-sm text-brand-700 hover:underline">
                    {L('← ড্যাশবোর্ডে ফিরুন', '← Back to dashboard')}
                </button>
            )}
        </Card>
    );
    return standalone ? <div className="min-h-dvh bg-canvas px-4 py-10">{body}</div> : <div className="py-6">{body}</div>;
}
