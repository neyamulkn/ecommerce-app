// Admin → বিলিং → "প্ল্যান ও অ্যাড-অন": every portal's plans, edited right on the cards (lib/planList.js).
//   • portal chips (ফার্মেসি · ডাক্তার · পল্লী চিকিৎসক · সাপ্লায়ার · রোগী)
//   • the cards exactly as users see them — tap a card / ✏️ = edit, ← → = smaller / bigger, dashed "+ নতুন প্ল্যান"
//   • new plan: "কোনটার মতো শুরু করবেন?" (copies that plan) + "কোথায় বসবে?" + grouped fields + live preview
//   • remove (inside edit): its people / menus move to a plan Admin picks; the first plan stays
//   • folded: "কোন মেনু কোন প্ল্যান থেকে" (extras only; daily / other-side work stays 🔒 on every plan)
// Order = size: a plan gets everything of the plans before it. Changes apply at once; nobody's data is touched.

import { useMemo, useState } from 'react';
import { Check, ChevronDown, Lock } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, ChipTabs, Field, FormDrawer, Input, Select, confirmAsk } from '../../ui/kit';
import { cx, fmtNum, taka } from '../../lib/format';
import { planCfg, planOfItem, planRows } from '../../lib/planMenus';
import { PLAN_PORTALS, feeKey, planListOf, usersOnPlan } from '../../lib/planList';
import { feesOf } from '../../mock/slices/fees';
import { pharmacyMenu } from '../pharmacy/menu';
import { SUPPLIER_DAILY, SUPPLIER_FEATURES, flatMenu } from '../../mock/slices/supplierOps';
import { menuFor } from '../doctor/routes';
import { supplierMenu } from '../supplier/menu';
import SupplierPlans from './SupplierPlans';
import PlanCards from '../../ui/PlanCards';
import { planCardsFor } from '../../ui/planCardData';
import { Note, Toggle } from './common';

const MENUS = { pharmacy: () => pharmacyMenu, doctor: () => menuFor('general'), provider: () => menuFor('provider'), supplier: () => supplierMenu, patient: () => null };

export default function PortalPlans() {
    const [portal, setPortal] = useState('pharmacy');
    return (
        <div className="space-y-4">
            <ChipTabs value={portal} onChange={setPortal} max={5} items={Object.entries(PLAN_PORTALS).map(([value, p]) => ({ value, label: p.bn }))} />
            <PlanBoard portal={portal} />
            {portal !== 'patient' && (
                <Fold title="কোন মেনু কোন প্ল্যান থেকে" sub="বাড়তি জিনিস কোন প্ল্যানে খুলবে — রোজের কাজ সব প্ল্যানে আটকানো">
                    {portal === 'supplier' ? <SupplierPlans /> : <MenuPlans portal={portal} />}
                </Fold>
            )}
        </div>
    );
}

/** A section that stays folded until opened — keeps the page short. */
function Fold({ title, sub, children }) {
    const [open, setOpen] = useState(false);
    return (
        <Card className="p-0">
            <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center justify-between gap-2 p-4 text-left">
                <span>
                    <span className="block font-semibold">{title}</span>
                    {sub && <span className="block text-xs text-muted">{sub}</span>}
                </span>
                <ChevronDown className={cx('h-5 w-5 shrink-0 transition', open && 'rotate-180')} />
            </button>
            {open && <div className="border-t border-line p-4">{children}</div>}
        </Card>
    );
}

/* ------------------------------------------------------------------ the plans, edited on the cards */

function PlanBoard({ portal }) {
    const st = useStore();
    const list = planListOf(st, portal);
    const cards = planCardsFor(st, portal, { menu: MENUS[portal]() });
    const [edit, setEdit] = useState(null); // a plan, or {} = new
    return (
        <>
            <Note>{PLAN_PORTALS[portal].bn}-এর প্ল্যান — ব্যবহারকারী ঠিক এভাবেই দেখবেন। কার্ডে চাপলে এডিট, ← → দিয়ে ছোট / বড় (ক্রমই আকার: ডানের প্ল্যান বাঁয়ের সব পায়)। শেষে “নতুন প্ল্যান”।</Note>
            <PlanCards
                plans={cards}
                admin={{
                    onEdit: (p) => setEdit(list.find((x) => x.id === p.id)),
                    onMove: (p, dir) => st.plan_move(portal, p.id, dir),
                    onAdd: list.length < 5 ? () => setEdit({}) : null,
                    usersOf: (p) => usersOnPlan(st, portal, p.id),
                }}
            />
            {list.length >= 5 && <p className="text-center text-xs text-muted">একটা পোর্টালে ৫টার বেশি প্ল্যান নয় — বেশি প্ল্যান মানুষকে দ্বিধায় ফেলে।</p>}
            {edit && <PlanForm portal={portal} plan={edit} onClose={() => setEdit(null)} />}
        </>
    );
}

const num = (v) => Math.max(0, Number(String(v).replace(/[^\d]/g, '')) || 0);

/** form values from a plan (used for edit, and to "start like" another plan when creating) */
function formOf(st, portal, plan, { asNew = false } = {}) {
    const fees = feesOf(st);
    const k = plan.id ? feeKey(portal, plan.id) : null;
    return {
        name: asNew ? '' : plan.name || '',
        tag: plan.tag || '',
        limits: plan.limits || '',
        lines: (plan.lines || []).join('\n'),
        auto: plan.auto !== false,
        popular: asNew ? false : !!plan.popular,
        button: asNew ? '' : plan.button || '',
        price: k ? String(fees.prices[k] ?? 0) : '',
        priceYear: k && fees.prices[`${k}_year`] != null && !asNew ? String(fees.prices[`${k}_year`]) : '',
        sms: k && fees.smsIncluded[k] != null ? String(fees.smsIncluded[k]) : '',
        users: plan.users != null ? String(plan.users) : portal === 'supplier' ? '1' : '', // pharmacy: empty = no limit
        family: plan.family != null ? String(plan.family) : '',
        outlets: plan.outlets != null ? String(plan.outlets) : '',
        perUser: String(plan.perUser ?? 0),
        connectPerMonth: String(plan.connectPerMonth ?? 0),
    };
}

function PlanForm({ portal, plan, onClose }) {
    const st = useStore();
    const list = planListOf(st, portal);
    const isNew = !plan.id;
    const cfg = PLAN_PORTALS[portal];
    const last = list[list.length - 1];
    // new: start like the biggest plan, placed after it — both can be changed
    const [likeId, setLikeId] = useState(isNew ? last?.id : null);
    const [after, setAfter] = useState(isNew ? last?.id : null);
    const [f, setF] = useState(() => (isNew ? formOf(st, portal, last || {}, { asNew: true }) : formOf(st, portal, plan)));
    const set = (patch) => setF((x) => ({ ...x, ...patch }));
    const startLike = (id) => {
        setLikeId(id);
        const src = list.find((p) => p.id === id);
        if (src) setF((x) => ({ ...formOf(st, portal, src, { asNew: true }), name: x.name }));
    };
    const first = list[0]?.id === plan.id;
    const others = list.filter((p) => p.id !== plan.id);
    const users = plan.id ? usersOnPlan(st, portal, plan.id) : 0;
    const [moveTo, setMoveTo] = useState(() => {
        const i = list.findIndex((p) => p.id === plan.id);
        return (list[i - 1] || others[0])?.id; // default: the next smaller plan — nobody gets a free upgrade
    });

    // live preview of this one card
    const preview = useMemo(() => {
        const lines = f.lines.split('\n').map((x) => x.trim()).filter(Boolean);
        return { name: f.name.trim() || 'নতুন প্ল্যান', tag: f.tag.trim(), price: num(f.price), bullets: [f.limits.trim(), ...lines].filter(Boolean), popular: f.popular };
    }, [f]);

    // "এই প্ল্যানে কী কী": menu / feature moves and AI limits, applied together on save (a new plan gets its id first)
    const [menuEdits, setMenuEdits] = useState({}); // { key: planId }
    const [aiEdits, setAiEdits] = useState({}); // { meter: { n, per } | null (= no limit) }
    const save = () => {
        const id = st.plan_upsert(
            portal,
            {
                ...(plan.id ? { id: plan.id } : {}),
                name: f.name.trim(),
                tag: f.tag.trim(),
                limits: f.limits.trim(),
                lines: f.lines.split('\n').map((x) => x.trim()).filter(Boolean),
                auto: f.auto,
                popular: f.popular,
                button: f.button.trim(),
                ...(cfg.team ? { users: Math.max(1, num(f.users)), perUser: num(f.perUser), connectPerMonth: num(f.connectPerMonth) } : {}),
                ...(cfg.seats ? { users: f.users.trim() ? Math.max(1, num(f.users)) : undefined, outlets: f.outlets.trim() ? Math.max(1, num(f.outlets)) : undefined } : {}),
                ...(cfg.family ? { family: f.family.trim() ? num(f.family) : undefined } : {}),
            },
            { price: num(f.price), priceYear: f.priceYear.trim() ? num(f.priceYear) : null, sms: cfg.sms && f.sms.trim() ? num(f.sms) : null, ...(isNew ? { after, copyFrom: likeId } : {}) },
        );
        const firstId = list[0]?.id;
        for (const [key, to] of Object.entries(menuEdits)) {
            const target = to === NEW ? id : to;
            if (portal === 'supplier') st.sup_setPlanFeature(key, target === firstId ? undefined : target);
            else st.plan_setMenu(portal, key, target);
        }
        for (const [meter, rule] of Object.entries(aiEdits)) {
            if (rule) st.use_setFree(feeKey(portal, id), meter, rule);
            else st.use_clearFree(feeKey(portal, id), meter);
        }
        onClose();
    };
    const remove = async () => {
        const to = list.find((p) => p.id === moveTo);
        const ok = await confirmAsk({
            title: `${plan.name} বাদ দেবেন?`,
            body: `${users ? `এখন ${fmtNum(users)} জন এই প্ল্যানে আছেন — সবাই “${to?.name}”-এ যাবেন। ` : ''}এই প্ল্যানের মেনুগুলোও “${to?.name}” থেকে খুলবে। কারো হিসাব মুছবে না।`,
            confirmText: 'হ্যাঁ, বাদ দিন',
            tone: 'danger',
        });
        if (ok) {
            st.plan_remove(portal, plan.id, moveTo);
            onClose();
        }
    };

    const H = ({ n, children }) => (
        <div className="flex items-center gap-2 pt-1 text-sm font-semibold">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-brand-50 text-xs text-brand-800">{n}</span>
            {children}
        </div>
    );

    return (
        <FormDrawer open onClose={onClose} title={isNew ? `${cfg.bn} — নতুন প্ল্যান` : `${plan.name} — এডিট`} onSave={save} saveText={isNew ? 'প্ল্যান যোগ করুন' : 'সেভ করুন'} saveDisabled={!f.name.trim()}>
            <div className="space-y-4">
                {/* live preview */}
                <div className={cx('rounded-2xl p-3 ring-1', preview.popular ? 'bg-brand-50/60 ring-2 ring-brand-500' : 'bg-white ring-line')}>
                    <div className="flex items-baseline justify-between gap-2">
                        <b className="text-base">{preview.name}</b>
                        <span className="text-lg font-bold tabular-nums">{preview.price ? `${taka(preview.price)}/মাস` : 'ফ্রি'}</span>
                    </div>
                    {preview.tag && <p className="text-xs text-muted">{preview.tag}</p>}
                    <ul className="mt-1.5 space-y-0.5 text-xs">
                        {preview.bullets.slice(0, 4).map((b) => (
                            <li key={b} className="flex gap-1">
                                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" /> {b}
                            </li>
                        ))}
                        {f.auto && <li className="text-muted">+ নিজে থেকে: রোজের কাজ / বাড়তি মেনু, SMS, AI</li>}
                    </ul>
                </div>

                {isNew && (
                    <>
                        <H n="১">কোথা থেকে শুরু</H>
                        <div className="grid grid-cols-2 gap-2">
                            <Field label="কোনটার মতো শুরু করবেন?" hint="দাম, লেখা, SMS কপি হবে — বদলাতে পারবেন">
                                <Select value={likeId} onChange={(e) => startLike(e.target.value)}>
                                    {list.map((p) => (
                                        <option key={p.id} value={p.id}>
                                            {p.name}
                                        </option>
                                    ))}
                                </Select>
                            </Field>
                            <Field label="কোথায় বসবে?" hint="ডানের প্ল্যান বাঁয়ের সব পায়">
                                <Select value={after} onChange={(e) => setAfter(e.target.value)}>
                                    {list.map((p) => (
                                        <option key={p.id} value={p.id}>
                                            {p.name}-এর পরে
                                        </option>
                                    ))}
                                </Select>
                            </Field>
                        </div>
                    </>
                )}

                <H n={isNew ? '২' : '১'}>নাম ও দাম</H>
                <div className="grid grid-cols-2 gap-2">
                    <Field label="নাম">
                        <Input autoFocus value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="যেমন: প্রো প্লাস" />
                    </Field>
                    <Field label="দাম / মাস (৳)" hint="০ = ফ্রি">
                        <Input inputMode="numeric" value={f.price} onChange={(e) => set({ price: e.target.value })} placeholder="০" />
                    </Field>
                    <Field label="দাম / বছর (৳)" hint="ফাঁকা = ১০ মাসের দাম">
                        <Input inputMode="numeric" value={f.priceYear} onChange={(e) => set({ priceYear: e.target.value })} placeholder={f.price ? String(num(f.price) * 10) : ''} />
                    </Field>
                    {cfg.seats && (
                        <Field label="কত জন ঢুকতে পারবেন" hint="মালিকসহ · ফাঁকা = সীমা নেই">
                            <Input inputMode="numeric" value={f.users} onChange={(e) => set({ users: e.target.value })} placeholder="সীমা নেই" />
                        </Field>
                    )}
                    {cfg.seats && (
                        <Field label="কয়টা আউটলেট / গুদাম" hint="ফাঁকা = সীমা নেই">
                            <Input inputMode="numeric" value={f.outlets} onChange={(e) => set({ outlets: e.target.value })} placeholder="সীমা নেই" />
                        </Field>
                    )}
                    {cfg.family && (
                        <Field label="পরিবারের কত জন যোগ" hint="ফাঁকা = সীমা নেই">
                            <Input inputMode="numeric" value={f.family} onChange={(e) => set({ family: e.target.value })} placeholder="সীমা নেই" />
                        </Field>
                    )}
                    {cfg.sms && (
                        <Field label="মাসে ফ্রি SMS">
                            <Input inputMode="numeric" value={f.sms} onChange={(e) => set({ sms: e.target.value })} placeholder="০" />
                        </Field>
                    )}
                </div>

                <H n={isNew ? '৩' : '২'}>কার্ডে যা লেখা</H>
                <Field label="কার জন্য (এক লাইনে)">
                    <Input value={f.tag} onChange={(e) => set({ tag: e.target.value })} placeholder="যেমন: বাড়তে থাকা দোকানের জন্য" />
                </Field>
                <Field label={cfg.seats ? 'সীমার পাশে বাড়তি লেখা' : 'সীমা'} hint={cfg.seats ? 'আউটলেট আর জন ওপরের সংখ্যা থেকে নিজে আসে — যেমন: গুদামও' : 'যেমন: ১ আউটলেট · ৮ জন'}>
                    <Input value={f.limits} onChange={(e) => set({ limits: e.target.value })} />
                </Field>
                {cfg.team && (
                    <div className="grid grid-cols-3 gap-2">
                        <Field label="কত জন">
                            <Input inputMode="numeric" value={f.users} onChange={(e) => set({ users: e.target.value })} />
                        </Field>
                        <Field label="বাড়তি জনপ্রতি ৳">
                            <Input inputMode="numeric" value={f.perUser} onChange={(e) => set({ perUser: e.target.value })} />
                        </Field>
                        <Field label="নতুন দোকানে অনুরোধ / মাস" hint="০ = সীমা নেই">
                            <Input inputMode="numeric" value={f.connectPerMonth} onChange={(e) => set({ connectPerMonth: e.target.value })} />
                        </Field>
                    </div>
                )}
                <Field label="নিজে লেখা সুবিধা — এক লাইনে একটা">
                    <textarea value={f.lines} onChange={(e) => set({ lines: e.target.value })} rows={3} className="w-full rounded-xl border border-line bg-white p-3 text-sm outline-none focus:border-brand-500" placeholder={'যেমন:\nপ্রায়োরিটি সাপোর্ট'} />
                </Field>
                <Toggle on={f.auto} onChange={(v) => set({ auto: v })} label="নিজে থেকে আসা লাইনও দেখান (রোজের কাজ, বাড়তি মেনু, SMS, AI)" />
                <Toggle on={f.popular} onChange={(v) => set({ popular: v })} label="সবচেয়ে জনপ্রিয় (একটাই হয়)" />
                <Field label="বাটনের লেখা" hint="ফাঁকা = নিজে থেকে (যেমন “প্রো নিন”)">
                    <Input value={f.button} onChange={(e) => set({ button: e.target.value })} />
                </Field>
                <H n={isNew ? '৪' : '৩'}>এই প্ল্যানে কী কী</H>
                <Includes portal={portal} plan={plan} isNew={isNew} after={after} likeId={likeId} menuEdits={menuEdits} setMenuEdits={setMenuEdits} aiEdits={aiEdits} setAiEdits={setAiEdits} />

                {!isNew && (
                    <div className="space-y-2 rounded-xl bg-rose-50/60 p-3 ring-1 ring-rose-200">
                        <div className="text-sm font-medium text-rose-900">প্ল্যান বাদ দেওয়া</div>
                        {first ? (
                            <p className="text-xs text-rose-900">এটা শুরুর প্ল্যান — সবাই এখান থেকে শুরু করেন, তাই বাদ দেওয়া যায় না। নাম / দাম বদলাতে পারেন।</p>
                        ) : (
                            <>
                                <Field label={users ? `এখন ${fmtNum(users)} জন এই প্ল্যানে — তাঁরা কোথায় যাবেন?` : 'এই প্ল্যানের মেনু / মানুষ কোথায় যাবে?'}>
                                    <Select value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
                                        {others.map((p) => (
                                            <option key={p.id} value={p.id}>
                                                {p.name}
                                            </option>
                                        ))}
                                    </Select>
                                </Field>
                                <Button variant="outline" className="w-full text-rose-700" onClick={remove}>
                                    প্ল্যান বাদ দিন
                                </Button>
                            </>
                        )}
                    </div>
                )}
            </div>
        </FormDrawer>
    );
}

const NEW = '__new__'; // the plan being created (its id comes on save)
const PORTAL_AI = { doctor: ['ai:doctor_rx', 'ai:med_info'], provider: ['ai:med_info'], supplier: ['ai:trade_chat'], patient: ['ai:care', 'ai:med_info'] };
const AI_NAME = { 'ai:care': 'AI স্বাস্থ্য যাচাই', 'ai:doctor_rx': 'AI Rx খসড়া', 'ai:med_info': 'AI "ওষুধ জানুন"', 'ai:trade_chat': 'AI দিয়ে চ্যাট থেকে অর্ডার' };

/**
 * "এই প্ল্যানে কী কী" — the plan's own view of the extras:
 *   ✓ grey  = comes from a smaller plan ("ছোট প্ল্যান থেকেই আছে")
 *   ☑ / ☐  = opens from THIS plan / from a bigger one — tick to open it here, untick to move it to the next bigger plan
 *   🔒 line = daily / other-side work is on every plan
 * + the plan's AI limits (pharmacy: AI is an add-on — a small free taste on every plan).
 */
function Includes({ portal, plan, isNew, after, likeId, menuEdits, setMenuEdits, aiEdits, setAiEdits }) {
    const st = useStore();
    const list = planListOf(st, portal);
    const ids = list.map((p) => p.id);
    // where this plan sits: its own index, or (new) right after `after` → between ids[after] and the next one
    const myPos = isNew ? ids.indexOf(after) + 0.5 : ids.indexOf(plan.id);
    const myId = isNew ? NEW : plan.id;
    const nameOf = (id) => (id === NEW ? 'এই প্ল্যান' : list.find((p) => p.id === id)?.name || id);
    const posOf = (id) => (id === NEW ? myPos : ids.indexOf(id));
    const nextBigger = ids.find((id) => ids.indexOf(id) > myPos);

    // rows: the extras of this portal and the plan each opens from now
    let rows;
    if (portal === 'supplier') {
        const map = st.sup_planFeatures || {};
        const seen = new Set();
        rows = [
            ...flatMenu(supplierMenu).filter((m) => !SUPPLIER_DAILY.includes(m.key) && !seen.has(m.key) && seen.add(m.key)),
            ...Object.keys(SUPPLIER_FEATURES)
                .filter((k) => !seen.has(k))
                .map((k) => ({ key: k, bn: SUPPLIER_FEATURES[k] })),
        ].map((m) => ({ key: m.key, bn: m.bn, from: ids.includes(map[m.key]) ? map[m.key] : ids[0] }));
    } else if (!MENUS[portal]()) rows = [];
    else {
        const cfg = planCfg(st, portal);
        const map = st.plan_menus?.[portal] || {};
        rows = planRows(MENUS[portal](), portal)
            .filter((r) => r.movable && !r.addon)
            .map((r) => ({ key: r.key, bn: r.m.bn, from: planOfItem(cfg, map, r.m) }));
    }
    const fromNow = (r) => menuEdits[r.key] ?? r.from;
    const rel = (r) => {
        const from = fromNow(r);
        if (from === myId) return 'here';
        return posOf(from) < myPos ? 'below' : 'above';
    };
    const toggle = (r) => {
        if (rel(r) === 'here') {
            if (!nextBigger) return st.notify('এটা সবচেয়ে বড় প্ল্যান — এখান থেকে সরানোর জায়গা নেই। ছোট প্ল্যানে দিতে সেই প্ল্যানের এডিটে টিক দিন।', 'info');
            setMenuEdits({ ...menuEdits, [r.key]: nextBigger });
        } else setMenuEdits({ ...menuEdits, [r.key]: myId });
    };
    const below = rows.filter((r) => rel(r) === 'below');
    const mine = rows.filter((r) => rel(r) !== 'below');

    // AI limits of this plan (a new plan starts like the plan it copies)
    const aiKeys = PORTAL_AI[portal] || [];
    const freeKey = feeKey(portal, isNew ? likeId : plan.id);
    const ruleNow = (m) => (m in aiEdits ? aiEdits[m] : (st.use_free || {})[freeKey]?.[m] || null);

    return (
        <div className="space-y-3">
            {rows.length > 0 && (
                <div className="overflow-hidden rounded-xl ring-1 ring-line">
                    {mine.map((r) => {
                        const on = rel(r) === 'here';
                        return (
                            <label key={r.key} className="flex min-h-11 cursor-pointer items-center gap-2 border-b border-line px-3 text-sm last:border-0">
                                <input type="checkbox" className="h-5 w-5 accent-brand-700" checked={on} onChange={() => toggle(r)} />
                                <span className="flex-1">{r.bn}</span>
                                {!on && <span className="text-xs text-muted">{nameOf(fromNow(r))} থেকে</span>}
                            </label>
                        );
                    })}
                    {below.length > 0 && (
                        <div className="bg-slate-50 px-3 py-2 text-xs text-muted">
                            <div className="mb-1 font-medium text-slate-600">ছোট প্ল্যান থেকেই আছে — ট্যাপ করলে শুধু এই প্ল্যান থেকে খুলবে:</div>
                            <div className="flex flex-wrap gap-1.5">
                                {below.map((r) => (
                                    <button key={r.key} type="button" onClick={() => setMenuEdits({ ...menuEdits, [r.key]: myId })} className="inline-flex min-h-8 items-center gap-1 rounded-full bg-white px-2.5 ring-1 ring-line hover:ring-brand-500">
                                        <Check className="h-3 w-3 text-emerald-600" /> {r.bn} <span className="opacity-70">({nameOf(fromNow(r))})</span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            )}
            <p className="flex items-center gap-1 text-xs text-muted">
                <Lock className="h-3 w-3 shrink-0" /> রোজের কাজ আর অন্য পক্ষ যা ব্যবহার করে (অর্ডার, Rx, দাবি-ফেরত, মেসেজ…) সব প্ল্যানে।
            </p>

            {portal === 'pharmacy' ? (
                <p className="rounded-xl bg-violet-50 p-2.5 text-xs text-violet-900">AI ফার্মেসিতে অ্যাড-অন — যেকোনো প্ল্যানে কেনা যায়; না কিনলে দিনে অল্প ফ্রি (ব্যবহার ও খরচ → ফ্রি প্ল্যানে কতটুকু AI)।</p>
            ) : (
                aiKeys.length > 0 && (
                    <div className="space-y-1.5">
                        <div className="text-xs font-medium text-slate-600">AI — এই প্ল্যানে কতটা</div>
                        {aiKeys.map((m) => {
                            const r = ruleNow(m);
                            return (
                                <div key={m} className="flex flex-wrap items-center gap-2 rounded-xl px-3 py-2 ring-1 ring-line">
                                    <span className="min-w-0 flex-1 text-sm">{AI_NAME[m] || m}</span>
                                    <Select className="h-9 w-32 text-sm" value={r ? 'limit' : 'all'} onChange={(e) => setAiEdits({ ...aiEdits, [m]: e.target.value === 'all' ? null : r || { n: 3, per: 'day' } })} aria-label={`${AI_NAME[m]} — সীমা`}>
                                        <option value="all">সীমাহীন</option>
                                        <option value="limit">সীমা আছে</option>
                                    </Select>
                                    {r && (
                                        <span className="flex items-center gap-1">
                                            <Input className="h-9 w-14 text-right" inputMode="numeric" value={String(r.n)} onChange={(e) => setAiEdits({ ...aiEdits, [m]: { ...r, n: num(e.target.value) } })} aria-label={`${AI_NAME[m]} — কতটা`} />
                                            <Select className="h-9 w-28 text-sm" value={r.per} onChange={(e) => setAiEdits({ ...aiEdits, [m]: { ...r, per: e.target.value } })} aria-label="কত সময়ে">
                                                <option value="day">প্রতিদিন</option>
                                                <option value="week">প্রতি সপ্তাহে</option>
                                                <option value="month">প্রতি মাসে</option>
                                            </Select>
                                        </span>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )
            )}
        </div>
    );
}

/* ------------------------------------------------------------------ menus per plan */

function MenuPlans({ portal }) {
    const st = useStore();
    const cfg = planCfg(st, portal);
    const map = st.plan_menus?.[portal] || {};
    const rows = planRows(MENUS[portal](), portal);
    const pick = (r, p) => {
        st.plan_setMenu(portal, r.key, p);
        st.notify(`${r.m.bn}: ${p === cfg.plans[0] ? 'সব প্ল্যানে' : `${cfg.names[p]} থেকে`}`);
    };
    return (
        <ul className="divide-y divide-line">
            {rows.map((r) => {
                const cur = planOfItem(cfg, map, r.m);
                return (
                    <li key={r.key} className="flex flex-wrap items-center justify-between gap-2 py-2">
                        <span className="min-w-0 text-sm">
                            {r.parent && <span className="text-xs text-muted">{r.parent} › </span>}
                            {r.m.bn}
                        </span>
                        {r.addon ? (
                            <Badge tone="violet">অ্যাড-অন · দিনে অল্প ফ্রি</Badge>
                        ) : !r.movable ? (
                            <Badge tone="green">
                                <Lock className="h-3 w-3" /> সব প্ল্যানে{cfg.crossSide.includes(r.key) ? ' · অন্য পক্ষ ব্যবহার করে' : ''}
                            </Badge>
                        ) : (
                            <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={`${r.m.bn} — কোন প্ল্যান থেকে`}>
                                {cfg.plans.map((p, i) => (
                                    <button key={p} type="button" role="radio" aria-checked={cur === p} onClick={() => cur !== p && pick(r, p)} className={cx('min-h-9 rounded-full px-3 text-xs ring-1', cur === p ? 'bg-ink text-white ring-ink' : 'bg-white ring-line hover:bg-slate-50')}>
                                        {i === 0 ? 'সব প্ল্যানে' : `${cfg.names[p]} থেকে`}
                                    </button>
                                ))}
                            </div>
                        )}
                    </li>
                );
            })}
        </ul>
    );
}
