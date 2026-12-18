// /supplier/orders/new — "অর্ডার নিন" as a page (owner 2026-11-27: "pharmacy moto new page"). The form is TakeOrder.jsx
// (one form, no drawer copy). Everyone opens it through useTakeOrder() below, which carries what the caller already
// knows (shop, lines, a message, who takes it) and what to do after (log the visit, link the chat) and where to go
// back to. URL: ?shop=<outlet id> · ?text=<a shop's message> (a link / later Android "Share → NK") · ?step=review.

import { useEffect } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ClipboardPen } from 'lucide-react';
import { useStore } from '../../mock/store';
import { EmptyState } from '../../ui/kit';
import { orgAccess } from '../../mock/slices/orgStaff';
import TakeOrder from './TakeOrder';

export const NEW_ORDER = '/supplier/orders/new';

/**
 * open({ shop?, lines?, text?, note?, by?, after? }) → the page. after: { kind: 'visit', mrId, outlet (name) } — the
 * visit list's "ভিজিট হলো, অর্ডারসহ" · { kind: 'chat', key, msgIds } — the chat messages this order answers.
 * Done or বাতিল → back to the page it was opened from.
 */
export function useTakeOrder() {
    const nav = useNavigate();
    const loc = useLocation();
    // where we are at the moment of the tap (a listener set up once would hold an old location) — HashRouter: #/path?x
    const here = () => (typeof window !== 'undefined' && window.location.hash.startsWith('#/') ? window.location.hash.slice(1) : `${loc.pathname}${loc.search}`);
    // edit: an order not sent yet (PO id) → the page opens on it (its shop, its lines)
    return ({ shop, lines, text, note, by, after, edit } = {}) =>
        nav(`${NEW_ORDER}${edit ? `?edit=${encodeURIComponent(edit)}` : shop ? `?shop=${encodeURIComponent(shop)}` : ''}`, { state: { lines, text, note, by, after, back: here() } });
}

export default function NewOrder() {
    const s = useStore();
    const { L } = s;
    const nav = useNavigate();
    const loc = useLocation();
    const [params, setParams] = useSearchParams();
    const st = loc.state || {};
    const back = st.back || '/supplier/orders';
    const text = params.get('text') || st.text;
    // the message came in the URL: read once (TakeOrder keeps it), then off the URL so a refresh does not paste it again
    useEffect(() => {
        if (!params.get('text')) return;
        const x = new URLSearchParams(params);
        x.delete('text');
        setParams(x, { replace: true, state: { ...st, text } });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    if (!orgAccess(s, 'supplier').can('take_order')) return <EmptyState icon={ClipboardPen} title={L('অর্ডার নেওয়ার অনুমতি নেই', 'No permission to take orders')} text={L('মালিক বা ম্যানেজারকে বলুন।', 'Ask the owner or manager.')} />;
    const done = (poId) => {
        const a = st.after;
        if (a?.kind === 'visit') s.sup_addVisit({ mrId: a.mrId, outlet: a.outlet, note: 'ভিজিটের লিস্ট থেকে অর্ডার', order: true });
        if (a?.kind === 'chat') s.tc_linkOrder(a.key, a.msgIds || [], poId);
        nav(back, { replace: true });
    };
    return <TakeOrder editPo={params.get('edit') || undefined} outletId={params.get('shop') || undefined} initialLines={st.lines} initialText={text} note={st.note} by={st.by} onDone={done} onCancel={() => nav(back, { replace: true })} />;
}
