// "স্টাফ ও অনুমতি" for organisation portals (supplier / doctor / facility) — one page, same everywhere:
//   tab 1 কর্মী: members (name, phone, role, active) — role picker includes the owner's own roles;
//   tab 2 রোল ও অনুমতি: the shared RolesManager (role cards → easy editor, custom roles "কার মতো শুরু").
//   Locked jobs (prescription, report sign) are shown with a lock and can never be given away (orgStaff LOCKED_TO).
import { useState } from 'react';
import { UserPlus, Lock } from 'lucide-react';
import { useStore } from '../mock/store';
import { Badge, Button, Card, Field, FormDrawer, Input, PageHeader, Select, SubTabs } from './kit';
import { cx, fmtNum } from '../lib/format';
import { ORG_ROLES, orgAccess } from '../mock/slices/orgStaff';
import { permMap } from '../lib/permCatalog';
import RolesManager from './RolesManager';

const LOCKED_NOTE = { doctor: 'প্রেসক্রিপশন লেখা ও সই — শুধু ডাক্তার', facility: 'রিপোর্টে সই — শুধু প্যাথলজিস্ট / ডাক্তার' };
const LOCKED_NOTE_EN = { doctor: 'Writing and signing prescriptions — doctor only', facility: 'Signing reports — pathologist / doctor only' };

export default function OrgStaffPage({ org, title }) {
    const st = useStore();
    const { L } = st;
    title = title || L('স্টাফ ও অনুমতি', 'Staff & permissions');
    const acc = orgAccess(st, org);
    const roles = ORG_ROLES[org];
    const custom = st.rl_custom?.[org] || [];
    const members = st.org_members?.[org] || [];
    const [tab, setTab] = useState('people');
    const [adding, setAdding] = useState(false);
    const [f, setF] = useState({ name: '', phone: '', role: Object.keys(roles)[1] || 'owner', outlets: [] });
    const shops = org === 'supplier' ? st.supplierOutletBook || [] : [];
    const canEdit = acc.isOwner;
    // built-in role names / duties: English when the role data has `en` / `dutyEn`; custom names are typed by the owner
    const rName = (r) => (r ? L(r.bn, r.en) : '');
    const roleBn = (k) => (roles[k] ? rName(roles[k]) : custom.find((c) => c.key === k)?.bn || k);
    const roleOptions = [...Object.entries(roles).filter(([k]) => k !== 'owner').map(([k, r]) => ({ k, bn: rName(r), duty: L(r.duty, r.dutyEn) })), ...custom.map((c) => ({ k: c.key, bn: c.bn, duty: L(`${roles[c.base]?.bn || ''}-এর মতো · নিজের বানানো`, `Like ${rName(roles[c.base])} · own role`) }))];
    const isMrLike = (k) => k === 'mr' || custom.find((c) => c.key === k)?.base === 'mr';

    const built = Object.entries(roles).map(([k, r]) => {
        const over = st.org_perms?.[org]?.[k] || {};
        return { key: k, bn: rName(r), duty: L(r.duty, r.dutyEn), builtIn: true, editable: k !== 'owner', perms: { ...permMap(org, r.perms), ...(k === 'owner' ? {} : over) } };
    });
    const mine = custom.map((c) => ({ key: c.key, bn: c.bn, duty: L(`${roles[c.base]?.bn || ''}-এর মতো শুরু`, `Started like ${rName(roles[c.base])}`), builtIn: false, editable: true, base: c.base, perms: permMap(org, c.perms) }));

    return (
        <div className="mx-auto max-w-4xl">
            <PageHeader
                title={title}
                en="Staff & permissions"
                subtitle={L('প্রত্যেকে নিজের ফোন + OTP দিয়ে ঢোকেন — মেনু আর কাজ তার রোল অনুযায়ী', 'Everyone signs in with their own phone + OTP — menus and jobs follow their role')}
                primary={canEdit && tab === 'people' ? { label: L('স্টাফ যোগ', 'Add staff'), icon: UserPlus, onClick: () => setAdding(true) } : undefined}
            />
            {!canEdit && <p className="mb-3 rounded-xl bg-slate-50 p-3 text-sm text-muted">{L('শুধু মালিক স্টাফ যোগ বা অনুমতি বদলাতে পারেন।', 'Only the owner can add staff or change permissions.')}</p>}
            <SubTabs
                aria-label={L('স্টাফ ও অনুমতি', 'Staff & permissions')}
                value={tab}
                onChange={setTab}
                items={[
                    { value: 'people', label: L('কর্মী', 'Staff'), count: members.filter((m) => m.active).length },
                    { value: 'roles', label: L('রোল ও অনুমতি', 'Roles & permissions'), count: built.length + mine.length },
                ]}
            />

            {tab === 'people' && (
                <Card className="p-0">
                    <ul className="divide-y divide-line">
                        {members.map((m) => (
                            <li key={m.id} className={cx('flex flex-wrap items-center gap-2 p-3', !m.active && 'opacity-50')}>
                                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-50 text-sm font-bold text-brand-800">{m.name.trim()[0]}</span>
                                <div className="min-w-0 flex-1">
                                    <div className="font-medium">
                                        {m.name} {m.id === acc.member?.id && <Badge tone="brand">{L('আপনি', 'You')}</Badge>}
                                    </div>
                                    <div className="text-xs text-muted">
                                        {m.phone}
                                        {m.outlets?.length ? ` · ${L(`${fmtNum(m.outlets.length)}টা দোকান`, `${fmtNum(m.outlets.length)} shops`)}` : ''}
                                    </div>
                                </div>
                                {canEdit && m.role !== 'owner' ? (
                                    <>
                                        <Select value={m.role} onChange={(e) => st.org_updateMember(org, m.id, { role: e.target.value })} className="h-10 w-44" aria-label={L(`${m.name}-এর রোল`, `${m.name}'s role`)}>
                                            {roleOptions.map((o) => (
                                                <option key={o.k} value={o.k}>
                                                    {o.bn}
                                                </option>
                                            ))}
                                        </Select>
                                        <Button variant="outline" size="sm" onClick={() => st.org_updateMember(org, m.id, { active: !m.active })}>
                                            {m.active ? L('বন্ধ করুন', 'Turn off') : L('চালু করুন', 'Turn on')}
                                        </Button>
                                    </>
                                ) : (
                                    <Badge tone="slate">{roleBn(m.role)}</Badge>
                                )}
                            </li>
                        ))}
                    </ul>
                </Card>
            )}

            {tab === 'roles' && (
                <>
                    <RolesManager
                        portal={org}
                        roles={[...built, ...mine]}
                        people={(k) => members.filter((m) => m.role === k && m.active).length}
                        canEdit={canEdit}
                        onSaveBuiltIn={(k, perms) => st.org_setRolePerms(org, k, perms)}
                        onSaveCustom={(row) => st.rl_saveRole(org, row)}
                        onDeleteCustom={(k) => st.rl_deleteRole(org, k)}
                    />
                    {LOCKED_NOTE[org] && (
                        <p className="mt-3 flex items-center gap-1.5 text-xs text-muted">
                            <Lock className="h-3.5 w-3.5" /> {L(`${LOCKED_NOTE[org]} — কাউকে দেওয়া যায় না।`, `${LOCKED_NOTE_EN[org]} — cannot be given to anyone.`)}
                        </p>
                    )}
                </>
            )}

            <FormDrawer
                open={adding}
                onClose={() => setAdding(false)}
                title={L('স্টাফ যোগ', 'Add staff')}
                saveText={L('আমন্ত্রণ পাঠান', 'Send invite')}
                saveDisabled={!f.name.trim() || f.phone.replace(/\D/g, '').length < 11}
                onSave={() => {
                    st.org_addMember(org, { name: f.name.trim(), phone: f.phone, role: f.role, ...(isMrLike(f.role) ? { outlets: f.outlets } : {}) });
                    setAdding(false);
                    setF({ ...f, name: '', phone: '', outlets: [] });
                }}
            >
                <div className="space-y-3">
                    <Field label={L('নাম', 'Name')}>
                        <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
                    </Field>
                    <Field label={L('মোবাইল (এই নম্বরে OTP যাবে)', 'Mobile (OTP goes to this number)')}>
                        <Input inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="01XXXXXXXXX" />
                    </Field>
                    <Field label={L('রোল', 'Role')}>
                        <Select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
                            {roleOptions.map((o) => (
                                <option key={o.k} value={o.k}>
                                    {o.bn} — {o.duty}
                                </option>
                            ))}
                        </Select>
                    </Field>
                    {isMrLike(f.role) && shops.length > 0 && (
                        <Field label={L('কোন দোকানগুলো দেখবেন (এলাকা)', 'Shops they handle (area)')}>
                            <div className="flex flex-wrap gap-1.5">
                                {shops.map((o) => {
                                    const on = f.outlets.includes(o.id);
                                    return (
                                        <button key={o.id} type="button" aria-pressed={on} onClick={() => setF({ ...f, outlets: on ? f.outlets.filter((x) => x !== o.id) : [...f.outlets, o.id] })} className={cx('min-h-11 rounded-full px-3 text-xs ring-1', on ? 'bg-ink text-white ring-ink' : 'ring-line')}>
                                            {o.name}
                                        </button>
                                    );
                                })}
                            </div>
                        </Field>
                    )}
                </div>
            </FormDrawer>
        </div>
    );
}
