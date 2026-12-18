// Admin → "টিম ও রোল": the platform's own staff (verifiers, support, catalog, moderators, accounts) and their roles —
// same RolesManager as every portal (built-in roles from lib/permCatalog.js ADMIN_ROLES + the owner's own roles).
// Prototype stores it (adm_team, adm_rolePerms, rl_custom.admin); admin menus are not gated in the demo — the real
// build checks `admin.<key>` permissions on every admin route (backend/changes-2026-11-15.md §12).

import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, Field, FormDrawer, Input, PageHeader, Select, SubTabs } from '../../ui/kit';
import { cx } from '../../lib/format';
import { ADMIN_ROLES, permMap } from '../../lib/permCatalog';
import RolesManager from '../../ui/RolesManager';

export default function Team() {
    const st = useStore();
    const { adm_team = [], adm_rolePerms = {}, rl_custom = {}, adm_addMember, adm_updateMember, adm_setRolePerms, rl_saveRole, rl_deleteRole } = st;
    const [tab, setTab] = useState('people');
    const [adding, setAdding] = useState(false);
    const [f, setF] = useState({ name: '', phone: '', email: '', role: 'support' });
    const custom = rl_custom.admin || [];
    const built = ADMIN_ROLES.map((r) => ({ key: r.key, bn: r.bn, duty: r.duty, builtIn: true, editable: r.perms !== '*', perms: r.perms === '*' ? permMap('admin', '*') : { ...permMap('admin', r.perms), ...(adm_rolePerms[r.key] || {}) } }));
    const mine = custom.map((c) => ({ key: c.key, bn: c.bn, duty: `${ADMIN_ROLES.find((r) => r.key === c.base)?.bn || ''}-এর মতো শুরু`, builtIn: false, editable: true, base: c.base, perms: permMap('admin', c.perms) }));
    const roleBn = (k) => ADMIN_ROLES.find((r) => r.key === k)?.bn || custom.find((c) => c.key === k)?.bn || k;
    const options = [...ADMIN_ROLES.filter((r) => r.key !== 'super'), ...custom];
    const ok = f.name.trim() && f.phone.replace(/\D/g, '').length >= 11;

    return (
        <div className="mx-auto max-w-4xl">
            <PageHeader title="টিম ও রোল" en="Team & roles" subtitle="প্ল্যাটফর্মের নিজের কর্মী — কে কোন পাতা দেখবেন আর কী বদলাতে পারবেন" primary={tab === 'people' ? { label: 'কর্মী যোগ', icon: UserPlus, onClick: () => setAdding(true) } : undefined} />
            <SubTabs
                aria-label="টিম ও রোল"
                value={tab}
                onChange={setTab}
                items={[
                    { value: 'people', label: 'কর্মী', count: adm_team.filter((m) => m.active).length },
                    { value: 'roles', label: 'রোল ও অনুমতি', count: built.length + mine.length },
                ]}
            />
            {tab === 'people' && (
                <Card className="p-0">
                    <ul className="divide-y divide-line">
                        {adm_team.map((m) => (
                            <li key={m.id} className={cx('flex flex-wrap items-center gap-2 p-3', !m.active && 'opacity-50')}>
                                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-50 text-sm font-bold text-brand-800">{m.name.trim()[0]}</span>
                                <div className="min-w-0 flex-1">
                                    <div className="font-medium">{m.name}</div>
                                    <div className="truncate text-xs text-muted">
                                        {m.phone}
                                        {m.email ? ` · ${m.email}` : ''}
                                    </div>
                                </div>
                                {m.role === 'super' ? (
                                    <Badge tone="brand">{roleBn(m.role)}</Badge>
                                ) : (
                                    <>
                                        <Select value={m.role} onChange={(e) => adm_updateMember(m.id, { role: e.target.value })} className="h-10 w-48" aria-label={`${m.name}-এর রোল`}>
                                            {options.map((o) => (
                                                <option key={o.key} value={o.key}>
                                                    {o.bn}
                                                </option>
                                            ))}
                                        </Select>
                                        <Button variant="outline" size="sm" onClick={() => adm_updateMember(m.id, { active: !m.active })}>
                                            {m.active ? 'বন্ধ করুন' : 'চালু করুন'}
                                        </Button>
                                    </>
                                )}
                            </li>
                        ))}
                    </ul>
                </Card>
            )}
            {tab === 'roles' && (
                <RolesManager
                    portal="admin"
                    roles={[...built, ...mine]}
                    people={(k) => adm_team.filter((m) => m.role === k && m.active).length}
                    onSaveBuiltIn={(k, perms) => adm_setRolePerms(k, perms)}
                    onSaveCustom={(row) => rl_saveRole('admin', row)}
                    onDeleteCustom={(k) => rl_deleteRole('admin', k)}
                />
            )}
            <FormDrawer
                open={adding}
                onClose={() => setAdding(false)}
                title="কর্মী যোগ"
                saveText="আমন্ত্রণ পাঠান"
                saveDisabled={!ok}
                onSave={() => {
                    adm_addMember({ ...f, name: f.name.trim() });
                    setAdding(false);
                    setF({ name: '', phone: '', email: '', role: 'support' });
                }}
            >
                <div className="space-y-3">
                    <Field label="নাম">
                        <Input autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
                    </Field>
                    <Field label="মোবাইল (এই নম্বরে OTP যাবে)">
                        <Input inputMode="tel" placeholder="01XXXXXXXXX" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
                    </Field>
                    <Field label="ইমেইল (ঐচ্ছিক)">
                        <Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
                    </Field>
                    <Field label="রোল">
                        <Select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
                            {options.map((o) => (
                                <option key={o.key} value={o.key}>
                                    {o.bn}
                                    {o.duty ? ` — ${o.duty}` : ''}
                                </option>
                            ))}
                        </Select>
                    </Field>
                </div>
            </FormDrawer>
        </div>
    );
}
