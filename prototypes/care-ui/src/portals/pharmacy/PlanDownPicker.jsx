// Moving to a smaller plan with more people / outlets than it allows (owner 2026-11-17): the owner ticks what stays.
// People: the owner always stays; the rest pause (their sales, attendance, salary stay). Outlets: the paused ones
// stay visible with all their records, but no new sale / purchase / count there. A bigger plan brings everything back.
// Used by Settings → প্ল্যান (any downgrade) and the trial-end card.

import { useState } from 'react';
import { Building2, Store } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Button, Modal } from '../../ui/kit';
import { cx, fmtNum } from '../../lib/format';
import { outletLimitOf, seatLimit, seatUsers } from '../../lib/seats';
import { planOf } from '../../lib/planList';
import { ROLE_BN, permToRole } from '../../mock/slices/session';

const isOwner = (u) => /^owner$/i.test(u.role || '');

/** What a plan would cut: { people: limit | null, outlets: limit | null } — null = fits. */
export function overOf(st, planId) {
    const pl = seatLimit(st, planId);
    const ol = outletLimitOf(st, planId);
    const outlets = (st.stk_outlets || []).filter((o) => !o.paused);
    return { people: pl && seatUsers(st).length > pl ? pl : null, outlets: ol && outlets.length > ol ? ol : null };
}

/** pick: { id, name, closes[] } · onDone({ keep, keepOutlets }) */
export default function PlanDownPicker({ pick, onClose, onDone }) {
    const st = useStore();
    const over = overOf(st, pick.id);
    const people = seatUsers(st);
    const outlets = (st.stk_outlets || []).filter((o) => !o.paused);
    const [keep, setKeep] = useState(() => people.filter(isOwner).map((u) => u.id));
    const [keepO, setKeepO] = useState(() => outlets.slice(0, 1).map((o) => o.id)); // the first (main) shop by default
    const flip = (list, set, id, max) => (list.includes(id) ? set(list.filter((x) => x !== id)) : list.length < max && set([...list, id]));
    const ready = (!over.outlets || keepO.length > 0) && (!over.people || keep.length > 0);
    const Row = ({ on, disabled, onChange, children, note }) => (
        <label className={cx('flex min-h-12 items-center gap-3 border-b border-line px-3 last:border-0', disabled && !on ? 'opacity-50' : 'cursor-pointer')}>
            <input type="checkbox" className="h-5 w-5 accent-brand-700" checked={on} disabled={disabled} onChange={onChange} />
            <span className="flex flex-1 items-center gap-2">{children}</span>
            {note && <span className="text-xs text-muted">{note}</span>}
        </label>
    );
    return (
        <Modal open onClose={onClose} title={`${pick.name}-এ যাবেন? — কী কী থাকবে বাছুন`}>
            <div className="space-y-3 text-sm">
                {over.outlets && (
                    <>
                        <p>
                            <b>আউটলেট:</b> {pick.name}-এ {fmtNum(over.outlets)}টা, এখন {fmtNum(outlets.length)}টা। যেটা চালু থাকবে বাছুন — বাকিগুলোর সব হিসাব, স্টক দেখা যাবে, শুধু নতুন বিক্রি / কেনা / গণনা হবে না।
                        </p>
                        <div className="overflow-hidden rounded-xl ring-1 ring-line">
                            {outlets.map((o) => {
                                const on = keepO.includes(o.id);
                                return (
                                    <Row key={o.id} on={on} disabled={!on && keepO.length >= over.outlets} onChange={() => flip(keepO, setKeepO, o.id, over.outlets)}>
                                        {o.type === 'warehouse' ? <Building2 className="h-4 w-4 text-slate-500" /> : <Store className="h-4 w-4 text-brand-700" />}
                                        {o.name}
                                    </Row>
                                );
                            })}
                        </div>
                    </>
                )}
                {over.people && (
                    <>
                        <p>
                            <b>মানুষ:</b> {pick.name}-এ মালিকসহ {fmtNum(over.people)} জন, এখন {fmtNum(people.length)} জন। কারা থাকবেন বাছুন — বাকিদের লগইন আপাতত বন্ধ, তাঁদের বিক্রি, হাজিরা আর বেতনের হিসাব সব থাকবে।
                        </p>
                        <div className="overflow-hidden rounded-xl ring-1 ring-line">
                            {people.map((u) => {
                                const on = keep.includes(u.id);
                                return (
                                    <Row key={u.id} on={on} disabled={isOwner(u) || (!on && keep.length >= over.people)} onChange={() => !isOwner(u) && flip(keep, setKeep, u.id, over.people)} note={isOwner(u) ? 'মালিক — সবসময়' : null}>
                                        {u.name} <span className="text-xs text-muted">· {ROLE_BN[permToRole(u.role)] || u.role}</span>
                                    </Row>
                                );
                            })}
                        </div>
                    </>
                )}
                {pick.closes?.length > 0 && <p className="text-xs text-muted">বন্ধ হবে: {pick.closes.join(', ')}।</p>}
                <p className="rounded-xl bg-emerald-50 p-2.5 text-xs text-emerald-900">রোজের কাজ চলবে, কোনো হিসাব মুছবে না। বড় প্ল্যান নিলে সব নিজে থেকে ফিরে আসবে।</p>
                <Button className="w-full" variant="outline" disabled={!ready} onClick={() => onDone({ keep: over.people ? keep : undefined, keepOutlets: over.outlets ? keepO : undefined })}>
                    {planOf(st, 'pharmacy', pick.id)?.name || pick.name}-এ যান
                    {over.people ? ` — ${fmtNum(keep.length)} জন` : ''}
                    {over.outlets ? ` · ${fmtNum(keepO.length)}টা আউটলেট` : ''}
                </Button>
            </div>
        </Modal>
    );
}
