// Settings → আউটলেট ও গুদাম. One page for both kinds of pharmacy:
//   one shop  → shows the shop, says nothing else is needed, and how to add a branch / warehouse when it opens;
//   2+ outlets → the outlet list, add more (plan limit) and the transfer rules (who approves, small-transfer auto-approve).
// Adding the 2nd outlet switches on the outlet switcher, transfers and "সব আউটলেট" everywhere by itself (lib/outlets isMulti).

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Store, Building2, Plus, Check, Users } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, CheckRow, Field, Input, Segmented, Select } from '../../ui/kit';
import { isMulti, outletLimit, batchesOf } from '../../lib/outlets';
import { taka, fmtNum, cx } from '../../lib/format';
import { ROLE_BN, permToRole } from '../../mock/slices/session';

const roleBn = (key) => ROLE_BN[permToRole(key)] || key;

export default function OutletSettings() {
    const store = useStore();
    const { L, stk_outlets = [], stk_addOutlet, stk_updateStaff, stk_setSetting, sessionSetOutlet, notify, stk_settings = {}, session = {} } = store;
    const plan = store.stk_plan?.current || session.plan || 'starter';
    const limit = outletLimit(plan, store);
    const full = stk_outlets.length >= limit;
    const multi = isMulti(store);
    const rules = stk_settings.transfer || {};
    const [adding, setAdding] = useState(false);
    const [teamOf, setTeamOf] = useState(null); // outlet whose staff chips are open
    const blank = { name: '', type: 'outlet', address: '', managerId: '' };
    const [f, setF] = useState(blank);
    // Staff who can be placed in outlets (owner / co-owner already work everywhere).
    const staff = (store.stk_staff || []).filter((u) => u.status !== 'inactive' && !['Owner', 'Co_owner'].includes(u.role));

    const save = () => {
        const mgr = staff.find((u) => u.id === f.managerId);
        const id = stk_addOutlet({ name: f.name, type: f.type, address: f.address, manager: mgr?.name || '' });
        if (!id) return;
        // The chosen manager can work in the new outlet right away.
        if (mgr) stk_updateStaff(mgr.id, { outlets: [...new Set([...(mgr.outlets || []), id])] });
        setF(blank);
        setAdding(false);
        setTeamOf(id); // next: who else works there
    };

    return (
        <div className="space-y-4">
            <div className="space-y-2">
                {stk_outlets.map((o) => {
                    const team = staff.filter((u) => u.outlets?.includes(o.id));
                    const empty = batchesOf(store, o.id).every((b) => !b.qty);
                    return (
                        <div key={o.id} className="rounded-2xl border border-line p-3">
                            <div className="flex items-center gap-3">
                                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">{o.type === 'warehouse' ? <Building2 className="h-5 w-5" /> : <Store className="h-5 w-5" />}</span>
                                <div className="min-w-0 flex-1">
                                    <div className="truncate font-medium">{o.name}</div>
                                    <div className="truncate text-xs text-muted">{[o.type === 'warehouse' ? L('গুদাম', 'Warehouse') : L('দোকান', 'Shop'), o.address, o.manager && `${L('দায়িত্বে', 'Manager')}: ${o.manager}`].filter(Boolean).join(' · ')}</div>
                                </div>
                                {multi && session.outletId === o.id && <Badge tone="brand">{L('এখানে আছেন', 'You are here')}</Badge>}
                                {multi && session.outletId !== o.id && (
                                    <Button variant="ghost" onClick={() => sessionSetOutlet(o.id)}>
                                        {L('যান', 'Go')}
                                    </Button>
                                )}
                            </div>
                            {/* Who works here — the owner and co-owner work everywhere, so only staff are listed. */}
                            {multi && (
                                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                                    <span className="text-muted">{L('কর্মী:', 'Staff:')}</span>
                                    {team.length ? team.map((u) => <Badge key={u.id}>{u.name.split(' (')[0]}</Badge>) : <span className="font-medium text-amber-700">{L('এখনো কেউ নেই', 'nobody yet')}</span>}
                                    <button onClick={() => setTeamOf(teamOf === o.id ? null : o.id)} className="ml-1 inline-flex min-h-9 items-center gap-1 rounded-lg px-2 font-medium text-brand-700 hover:bg-brand-50">
                                        <Users className="h-3.5 w-3.5" /> {teamOf === o.id ? L('হয়ে গেছে', 'Done') : L('কর্মী ঠিক করুন', 'Set staff')}
                                    </button>
                                </div>
                            )}
                            {teamOf === o.id && (
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                    {staff.map((u) => {
                                        const on = u.outlets?.includes(o.id);
                                        return (
                                            <button
                                                key={u.id}
                                                onClick={() => {
                                                    const next = on ? u.outlets.filter((x) => x !== o.id) : [...(u.outlets || []), o.id];
                                                    if (!next.length) return notify(`${u.name} অন্তত একটা আউটলেটে থাকবেন`, 'error');
                                                    stk_updateStaff(u.id, { outlets: next });
                                                }}
                                                className={cx('inline-flex min-h-10 items-center gap-1 rounded-full border px-3 text-sm', on ? 'border-brand-500 bg-brand-50 text-brand-800' : 'border-line text-slate-600 hover:bg-slate-50')}
                                            >
                                                {on && <Check className="h-3.5 w-3.5" />} {u.name.split(' (')[0]} <span className="text-[11px] text-muted">· {roleBn(u.role)}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                            {/* A new outlet's first steps, until they are done. */}
                            {multi && (empty || !team.length) && (
                                <div className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
                                    {L('শুরু করতে:', 'To start:')} {!team.length && L('① কর্মী ঠিক করুন ', '① set staff ')}
                                    {empty && (
                                        <>
                                            {L('② মাল আনুন — ', '② bring stock — ')}
                                            <Link to="/pharmacy/transfers" className="font-medium underline">{L('ট্রান্সফার', 'transfer')}</Link> {L('বা', 'or')}{' '}
                                            <button className="font-medium underline" onClick={() => sessionSetOutlet(o.id)}>{L('এখানে গিয়ে মাল কেনা', 'go here and buy')}</button>
                                        </>
                                    )}
                                    {o.type !== 'warehouse' && L(' ③ প্রথম বিক্রির আগে ক্যাশ ড্রয়ার খুলুন', ' ③ open the cash drawer before the first sale')}
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            {!multi && !adding && (
                <Card className="bg-slate-50 p-4">
                    <p className="text-sm font-medium">{L('আপনার একটাই দোকান — আর কিছু লাগবে না।', 'You have one shop — nothing else is needed.')}</p>
                    <p className="mt-1 text-sm text-muted">
                        {L(
                            'নতুন শাখা বা গুদাম খুললে এখানে যোগ করুন। তখন নিজে থেকেই চালু হবে: উপরে আউটলেট বদলানোর বাটন, এক দোকান থেকে আরেক দোকানে মাল পাঠানো (ট্রান্সফার), আর মালিকের জন্য "সব আউটলেট" — সব দোকানের বিক্রি, লাভ আর স্টক পাশাপাশি।',
                            'When you open a branch or warehouse, add it here. Then the outlet switcher, transfers and the owner’s "All outlets" view turn on by themselves.',
                        )}
                    </p>
                </Card>
            )}

            {adding ? (
                <Card className="space-y-3 p-4">
                    <Field label={L('নাম', 'Name')}>
                        <Input autoFocus placeholder={L('যেমন: Mirpur 2 শাখা', 'e.g. Mirpur 2 Branch')} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && save()} />
                    </Field>
                    <Segmented value={f.type} onChange={(type) => setF({ ...f, type })} options={[{ value: 'outlet', label: L('দোকান (বিক্রি হয়)', 'Shop (sells)') }, { value: 'warehouse', label: L('গুদাম (শুধু মাল রাখা)', 'Warehouse (stores only)') }]} />
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={L('ঠিকানা (না দিলেও চলবে)', 'Address (optional)')}>
                            <Input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />
                        </Field>
                        <Field label={L('দায়িত্বে কে (না দিলেও চলবে)', 'Manager (optional)')} hint={L('বাছাই করলে তিনি এই আউটলেটে কাজ করতে পারবেন', 'They get access to this outlet')}>
                            <Select value={f.managerId} onChange={(e) => setF({ ...f, managerId: e.target.value })}>
                                <option value="">{L('পরে ঠিক করব', 'Decide later')}</option>
                                {staff.map((u) => (
                                    <option key={u.id} value={u.id}>
                                        {u.name} · {roleBn(u.role)}
                                    </option>
                                ))}
                            </Select>
                        </Field>
                    </div>
                    <p className="text-xs text-muted">{L('নতুন আউটলেটের স্টক শূন্য থেকে শুরু — মাল কিনে বা ট্রান্সফারে আনুন। ক্যাশ ড্রয়ার আলাদা।', 'A new outlet starts with no stock — buy in or transfer. It has its own cash drawer.')}</p>
                    <div className="flex gap-2">
                        <Button onClick={save} disabled={!f.name.trim()}>
                            <Check className="h-4 w-4" /> {L('যোগ করুন', 'Add')}
                        </Button>
                        <Button variant="ghost" onClick={() => setAdding(false)}>
                            {L('থাক', 'Cancel')}
                        </Button>
                    </div>
                </Card>
            ) : full ? (
                <Card className="border-amber-200 bg-amber-50 p-4 text-sm">
                    <p className="font-medium text-amber-900">
                        {L(`আপনার প্ল্যানে ${fmtNum(limit)}টি আউটলেট পর্যন্ত।`, `Your plan allows ${limit} outlet(s).`)} {plan !== 'enterprise' && L('শাখা বা গুদাম যোগ করতে Enterprise প্ল্যান লাগবে।', 'Adding branches or a warehouse needs Enterprise.')}
                    </p>
                    {plan !== 'enterprise' && (
                        <Link to="/pharmacy/settings?sec=subscription" className="mt-2 inline-flex h-11 items-center font-medium text-brand-700 hover:underline">
                            {L('প্ল্যান দেখুন →', 'See plans →')}
                        </Link>
                    )}
                </Card>
            ) : (
                <Button variant="soft" onClick={() => setAdding(true)}>
                    <Plus className="h-4 w-4" /> {L('শাখা বা গুদাম যোগ করুন', 'Add a branch or warehouse')}
                </Button>
            )}

            {multi && (
                <Card className="space-y-2 p-4">
                    <h3 className="font-semibold">{L('ট্রান্সফারের নিয়ম', 'Transfer rules')}</h3>
                    <p className="text-xs text-muted">
                        {L(
                            'যিনি ট্রান্সফার বানান তিনি নিজে অনুমোদন দিতে পারেন না — অন্য ম্যানেজার বা মালিক দেন। যে দোকান থেকে যাবে তারা পাঠায়, যে দোকানে যাবে তারা গুনে বুঝে নেয়; কম এলে মালিককে জানানো হয়।',
                            'The maker cannot approve their own transfer. The source outlet sends, the destination counts and receives; shortages alert the owner.',
                        )}
                    </p>
                    <CheckRow
                        className="rounded-xl border border-line"
                        checked={rules.ownerSelfApprove !== false}
                        onChange={(on) => stk_setSetting('transfer', 'ownerSelfApprove', on)}
                        label={L('মালিক / সহ-মালিক নিজের বানানো ট্রান্সফার নিজে অনুমোদন দিতে পারবেন', 'Owner / co-owner may approve their own transfers')}
                    />
                    <Field label={L('ছোট ট্রান্সফারে অনুমোদন লাগবে না — কেনা দামে এত টাকা পর্যন্ত (০ = সবসময় লাগবে)', 'No approval up to this cost value (0 = always ask)')} hint={L('নিয়ন্ত্রিত ওষুধে সবসময় অনুমোদন লাগবে।', 'Controlled medicines always need approval.')}>
                        <Input type="number" inputMode="numeric" min={0} value={rules.autoApproveBelow ?? 0} onChange={(e) => stk_setSetting('transfer', 'autoApproveBelow', Math.max(0, Number(e.target.value) || 0))} />
                    </Field>
                    {Number(rules.autoApproveBelow) > 0 && <p className="text-xs text-muted">{L(`${taka(rules.autoApproveBelow)} পর্যন্ত ট্রান্সফার বানালেই অনুমোদিত হবে।`, `Transfers up to ${taka(rules.autoApproveBelow)} are approved on creation.`)}</p>}
                </Card>
            )}
        </div>
    );
}
