// One roles screen for every portal (pharmacy, doctor, supplier, diagnostic, admin).
// Process like gofly-app (role list → role editor with grouped permissions, "all" per group, custom roles), but made
// for shop owners: role cards in plain words, a sentence that says what the role can do, "start like …" presets,
// money-risk marked red, locked items (e.g. prescription = doctor only) shown but never switchable.
//
// Props
//   portal        catalog key (lib/permCatalog.js)
//   roles         [{ key, bn, duty?, builtIn, perms: { key: bool }, editable, base? }]
//   people(key)   how many staff have this role
//   onSaveBuiltIn(key, perms) · onSaveCustom({ key?, bn, base, perms }) → key · onDeleteCustom(key)
//   canEdit       only the owner (or someone allowed) edits

import { useMemo, useState } from 'react';
import { Plus, Check, Lock, ShieldAlert, Users, Pencil, Trash2, Sparkles } from 'lucide-react';
import { useStore } from '../mock/store';
import { CATALOG, permMap } from '../lib/permCatalog';
import { Badge, Button, Card, Field, Input, FormDrawer, confirmAsk } from './kit';
import { cx, digits } from '../lib/format';

const TONE = {
    emerald: { dot: 'bg-emerald-500', soft: 'bg-emerald-50 text-emerald-800' },
    amber: { dot: 'bg-amber-500', soft: 'bg-amber-50 text-amber-800' },
    sky: { dot: 'bg-sky-500', soft: 'bg-sky-50 text-sky-800' },
    violet: { dot: 'bg-violet-500', soft: 'bg-violet-50 text-violet-800' },
};
const initials = (s) =>
    String(s || '?')
        .trim()
        .split(/\s+/)
        .filter((w) => /[\p{L}]/u.test(w)) // skip "/" and other separators
        .slice(0, 2)
        .map((w) => w[0])
        .join('') || '?';

/** One-line "what this role can do" from its switches. */
function canSentence(portal, perms, L) {
    const on = (CATALOG[portal] || []).flatMap((g) => g.items.filter((i) => perms[i.key] && !i.locked));
    if (!on.length) return L('শুধু সাধারণ কাজ — বিশেষ কোনো অনুমতি নেই', 'Everyday work only — no special permissions');
    const names = on.slice(0, 3).map((i) => i.bn);
    return `${names.join(', ')}${on.length > 3 ? ` ${L(`+ আরও ${digits(on.length - 3)}টা`, `+ ${on.length - 3} more`)}` : ''}`;
}

export default function RolesManager({ portal, roles, people = () => 0, onSaveBuiltIn, onSaveCustom, onDeleteCustom, canEdit = true }) {
    const { L } = useStore();
    const groups = CATALOG[portal] || [];
    const total = groups.reduce((a, g) => a + g.items.filter((i) => !i.locked).length, 0);
    const [edit, setEdit] = useState(null); // { role } | { create: true }

    return (
        <div>
            <div className="mb-3 flex flex-wrap items-center gap-2">
                <p className="min-w-0 flex-1 text-sm text-muted">{L('প্রতিটা রোল কী পারবে, কী পারবে না — রোলে চাপ দিয়ে বদলান। নিজের মতো নতুন রোলও বানানো যায়।', 'Tap a role to change what it can do. You can also make your own role.')}</p>
                {canEdit && (
                    <Button size="sm" onClick={() => setEdit({ create: true })}>
                        <Plus className="h-4 w-4" /> {L('নতুন রোল', 'New role')}
                    </Button>
                )}
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                {roles.map((r) => {
                    const on = Object.entries(r.perms).filter(([k, v]) => v && groups.some((g) => g.items.some((i) => i.key === k && !i.locked))).length;
                    const risky = groups.flatMap((g) => g.items).filter((i) => i.risky && r.perms[i.key]).length;
                    const n = people(r.key);
                    const pct = total ? Math.round((on / total) * 100) : 0;
                    return (
                        <button
                            key={r.key}
                            type="button"
                            onClick={() => setEdit({ role: r })}
                            className="lift group flex flex-col gap-2 rounded-2xl border border-line bg-white p-3.5 text-left shadow-card hover:border-brand-300"
                        >
                            <span className="flex items-center gap-2.5">
                                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-50 text-sm font-bold text-brand-800">{initials(r.bn)}</span>
                                <span className="min-w-0 flex-1">
                                    <span className="flex items-center gap-1.5">
                                        <span className="truncate font-semibold">{r.bn}</span>
                                        {!r.builtIn && <Badge tone="violet">{L('নিজের বানানো', 'Custom')}</Badge>}
                                    </span>
                                    {r.duty && <span className="block truncate text-xs text-muted">{r.duty}</span>}
                                </span>
                                {r.editable ? <Pencil className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-brand-700" /> : <Lock className="h-4 w-4 shrink-0 text-slate-300" />}
                            </span>
                            <span className="text-[13px] text-slate-700">{canSentence(portal, r.perms, L)}</span>
                            {/* how much of the shop this role can touch — a quiet bar, no numbers to read */}
                            <span className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100" aria-hidden>
                                <span className="block h-full rounded-full bg-brand-500" style={{ width: `${pct}%` }} />
                            </span>
                            <span className="flex items-center gap-3 text-[11px] text-muted">
                                <span className="flex items-center gap-1">
                                    <Users className="h-3.5 w-3.5" /> {digits(n)} {L('জন', 'people')}
                                </span>
                                <span>
                                    {digits(on)}/{digits(total)} {L('অনুমতি', 'allowed')}
                                </span>
                                {risky > 0 && (
                                    <span className="flex items-center gap-1 text-rose-600">
                                        <ShieldAlert className="h-3.5 w-3.5" /> {digits(risky)} {L('টাকার ঝুঁকি', 'money risk')}
                                    </span>
                                )}
                            </span>
                        </button>
                    );
                })}
            </div>
            {edit && (
                <RoleEditor
                    portal={portal}
                    roles={roles}
                    start={edit.role}
                    create={!!edit.create}
                    people={edit.role ? people(edit.role.key) : 0}
                    canEdit={canEdit && (edit.create || edit.role?.editable)}
                    onClose={() => setEdit(null)}
                    onSave={(row) => {
                        if (row.builtIn) onSaveBuiltIn?.(row.key, row.perms);
                        else onSaveCustom?.(row);
                        setEdit(null);
                    }}
                    onDelete={(key) => {
                        onDeleteCustom?.(key);
                        setEdit(null);
                    }}
                />
            )}
        </div>
    );
}

function RoleEditor({ portal, roles, start, create, people, canEdit, onClose, onSave, onDelete }) {
    const { L } = useStore();
    const groups = CATALOG[portal] || [];
    const presets = roles.filter((r) => r.builtIn);
    const firstBase = start?.base || (start?.builtIn ? start.key : presets.find((r) => r.editable)?.key || presets[0]?.key);
    const [name, setName] = useState(create ? '' : start?.bn || '');
    const [base, setBase] = useState(firstBase);
    const [perms, setPerms] = useState(() => permMap(portal, create ? presets.find((r) => r.key === firstBase)?.perms || {} : start?.perms || {}));
    const [dirty, setDirty] = useState(false);
    const set = (next) => (setPerms(next), setDirty(true));
    const flip = (k) => set({ ...perms, [k]: !perms[k] });
    const groupAll = (g, on) => set({ ...perms, ...Object.fromEntries(g.items.filter((i) => !i.locked).map((i) => [i.key, on])) });
    const risky = useMemo(() => groups.flatMap((g) => g.items).filter((i) => i.risky && perms[i.key]), [groups, perms]);
    const custom = create || (start && !start.builtIn);
    const ok = canEdit && (!custom || name.trim().length >= 2);

    const save = () => {
        if (!ok) return;
        onSave(custom ? { key: start?.key, bn: name, base, perms, builtIn: false } : { key: start.key, perms, builtIn: true });
    };

    return (
        <FormDrawer
            open
            onClose={onClose}
            title={create ? L('নতুন রোল বানান', 'Make a new role') : start?.bn}
            subtitle={canEdit ? L('প্রতিটা কাজের পাশে সুইচ — চালু মানে এই রোলের মানুষ কাজটা করতে পারবে', 'A switch per task — on means people with this role can do it') : L('এই রোল বদলানো যায় না', 'This role can’t be changed')}
            onSave={save}
            saveText={L('সেভ', 'Save')}
            saveDisabled={!ok}
            dirty={dirty}
        >
            <div className="space-y-4">
                {custom && (
                    <>
                        <Field label={L('রোলের নাম', 'Role name')}>
                            <Input autoFocus={create} placeholder={L('যেমন: সিনিয়র ক্যাশিয়ার', 'e.g. Senior cashier')} value={name} onChange={(e) => (setName(e.target.value), setDirty(true))} />
                        </Field>
                        <div>
                            <div className="mb-1.5 flex items-center gap-1.5 text-[13px] font-medium text-slate-700">
                                <Sparkles className="h-4 w-4 text-violet-600" /> {L('কার মতো শুরু করবেন?', 'Start like which role?')}
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                                {presets
                                    .filter((r) => r.editable)
                                    .map((r) => (
                                        <button
                                            key={r.key}
                                            type="button"
                                            onClick={() => (setBase(r.key), set(permMap(portal, r.perms)))}
                                            className={cx('min-h-9 rounded-full px-3 text-xs font-medium ring-1', base === r.key ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white text-slate-700 ring-line hover:bg-slate-50')}
                                        >
                                            {r.bn}
                                        </button>
                                    ))}
                            </div>
                            <p className="mt-1 text-[11px] text-muted">{L('মেনু আর কোন দোকানের তথ্য দেখবে — এই রোলের মতো থাকবে; নিচের অনুমতিগুলো আপনি বদলাবেন।', 'Menus and data scope follow this role; you set the permissions below.')}</p>
                        </div>
                    </>
                )}

                <div className={cx('rounded-xl px-3 py-2 text-sm', risky.length ? 'bg-rose-50 text-rose-900' : 'bg-slate-50 text-slate-700')}>
                    <span className="font-medium">{L('এই রোল পারবে', 'This role can')}:</span> {canSentence(portal, perms, L)}
                    {risky.length > 0 && <span className="mt-0.5 block text-xs">{L(`টাকার ঝুঁকির কাজ চালু: ${risky.map((i) => i.bn).join(', ')} — এগুলো কাজের লগে লেখা থাকবে।`, `Money-risk on: ${risky.map((i) => i.bn).join(', ')} — these are logged.`)}</span>}
                </div>

                {groups.map((g) => {
                    const open = g.items.filter((i) => !i.locked);
                    const n = open.filter((i) => perms[i.key]).length;
                    const all = n === open.length && open.length > 0;
                    const t = TONE[g.tone] || TONE.emerald;
                    return (
                        <Card key={g.key} className="overflow-hidden p-0">
                            <div className="flex items-center gap-2 border-b border-line bg-slate-50/70 px-3 py-2">
                                <span className={cx('h-2.5 w-2.5 rounded-full', t.dot)} aria-hidden />
                                <span className="min-w-0 flex-1 font-semibold">{g.bn}</span>
                                <span className={cx('rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums', n ? t.soft : 'bg-slate-100 text-slate-500')}>
                                    {digits(n)}/{digits(open.length)}
                                </span>
                                {canEdit && open.length > 1 && (
                                    <button type="button" onClick={() => groupAll(g, !all)} className="min-h-8 rounded-lg px-2 text-xs font-medium text-brand-700 hover:bg-white">
                                        {all ? L('সব বন্ধ', 'None') : L('সব চালু', 'All')}
                                    </button>
                                )}
                            </div>
                            <ul className="divide-y divide-line">
                                {g.items.map((i) => {
                                    const on = !!perms[i.key];
                                    return (
                                        <li key={i.key}>
                                            <button
                                                type="button"
                                                role="switch"
                                                aria-checked={on}
                                                disabled={!canEdit || i.locked}
                                                onClick={() => flip(i.key)}
                                                className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left disabled:cursor-not-allowed"
                                            >
                                                <span className="min-w-0 flex-1">
                                                    <span className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                                                        {i.bn}
                                                        {i.risky && <span className="rounded bg-rose-50 px-1.5 text-[10px] font-semibold text-rose-700">{L('টাকার ঝুঁকি', 'money risk')}</span>}
                                                        {i.locked && (
                                                            <span className="flex items-center gap-0.5 rounded bg-slate-100 px-1.5 text-[10px] font-semibold text-slate-600">
                                                                <Lock className="h-3 w-3" /> {L('বন্ধ থাকবে', 'locked')}
                                                            </span>
                                                        )}
                                                    </span>
                                                    {i.hint && <span className="block text-[11px] text-muted">{i.hint}</span>}
                                                </span>
                                                {i.locked ? (
                                                    <Lock className="h-4 w-4 shrink-0 text-slate-300" />
                                                ) : (
                                                    <span className={cx('relative h-6 w-11 shrink-0 rounded-full transition', on ? 'bg-brand-600' : 'bg-slate-200')}>
                                                        <span className={cx('absolute top-0.5 grid h-5 w-5 place-items-center rounded-full bg-white shadow transition-all', on ? 'left-[22px]' : 'left-0.5')}>{on && <Check className="h-3 w-3 text-brand-700" />}</span>
                                                    </span>
                                                )}
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                        </Card>
                    );
                })}

                {start && !start.builtIn && canEdit && (
                    <button
                        type="button"
                        disabled={people > 0}
                        onClick={async () => (await confirmAsk({ title: L(`“${start.bn}” মুছবেন?`, `Delete “${start.bn}”?`), confirmText: L('হ্যাঁ, মুছুন', 'Yes, delete'), tone: 'danger' })) && onDelete(start.key)}
                        className="flex min-h-11 items-center gap-1.5 text-sm font-medium text-rose-600 disabled:text-slate-400"
                    >
                        <Trash2 className="h-4 w-4" /> {people > 0 ? L(`মোছা যাবে না — ${digits(people)} জন এই রোলে আছেন`, `Can’t delete — ${people} people have it`) : L('এই রোল মুছুন', 'Delete this role')}
                    </button>
                )}
            </div>
        </FormDrawer>
    );
}
