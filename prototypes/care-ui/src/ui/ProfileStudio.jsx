// "আমার প্রোফাইল — কে কী দেখে" — the same studio in every portal (owner 2026-11-25, like Facebook's "View as").
// Top: who is looking. Left: what to show — 🔒 always (trust / law) · switch (owner's choice) · a linked setting · never.
// Right: a LIVE preview of exactly what that person sees (the portal passes `preview(audience, isSeen)`); on phones it
// sits under the switches. Below: services — the ones the app already knows (auto) + picked from Admin's list.
// Everything saves at once. Engine + rules: lib/profile.js.
//   <ProfileStudio portal="pharmacy" ownerKey="pharmacy:shifa" auto={[…]} linked={{ listed: { kind: 'switch', value, set } }}
//                  preview={(aud, isSeen) => <Card/>} initialAudience="supplier" />

import { useState } from 'react';
import { EyeOff, Lock, Sparkles } from 'lucide-react';
import { useStore } from '../mock/store';
import { PROFILES, sectionsFor, seen, serviceOptions } from '../lib/profile';
import MultiSelectDropdown from '@backend/components/input/MultiSelectDropdown';
import { normalize } from '../lib/search';
import { Segmented } from './kit';
import { cx } from '../lib/format';

function Switch({ on, onChange, label }) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label={label}
            onClick={() => onChange(!on)}
            className={cx('relative h-7 w-12 shrink-0 rounded-full transition', on ? 'bg-brand-600' : 'bg-slate-300')}
        >
            <span className={cx('absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all', on ? 'left-[22px]' : 'left-0.5')} />
        </button>
    );
}

export default function ProfileStudio({ portal, ownerKey, auto = [], linked = {}, preview, initialAudience }) {
    const st = useStore();
    const { L } = st;
    const def = PROFILES[portal];
    // profile labels live in lib/profile (Bangla); a row's `en` is used when it has one
    const tx = (o) => (o ? L(o.bn, o.en) : '');
    const [aud, setAud] = useState(initialAudience || def.audiences[0].k);
    const audObj = def.audiences.find((a) => a.k === aud);
    const isSeen = (section) => {
        const l = linked[section];
        if (l?.kind === 'switch') return !!l.value;
        return seen(st, portal, ownerKey, section, aud);
    };
    const picked = st.prof_services?.[ownerKey] || [];
    const options = serviceOptions(st, portal, ownerKey)
        .filter((v) => !auto.includes(v))
        .map((v) => ({ value: v, label: v }));
    const setServices = (list) => st.prof_setServices(ownerKey, list);

    return (
        <div className="space-y-4">
            {/* 1. who is looking */}
            <div>
                <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('কে দেখছে?', 'Who is looking?')}</div>
                <Segmented value={aud} onChange={setAud} options={def.audiences.map((a) => ({ value: a.k, label: tx(a) }))} />
                <div className="mt-1 flex items-center justify-between gap-2">
                    {audObj?.hint && <p className="text-xs text-muted">{L(audObj.hint, audObj.hintEn)}</p>}
                    {/* phones: the preview is under the switches — one tap to it */}
                    <button type="button" onClick={() => document.getElementById('profile-preview')?.scrollIntoView({ behavior: 'smooth', block: 'center' })} className="min-h-9 shrink-0 rounded-lg px-2 text-xs font-medium text-brand-700 hover:bg-brand-50 lg:hidden">
                        {L('কেমন দেখায় — দেখুন ↓', 'See how it looks ↓')}
                    </button>
                </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
                {/* 2. what to show this person */}
                <div className="space-y-1">
                    <div className="mb-1 text-[13px] font-medium text-slate-700">{L(`${audObj?.bn} কী দেখবে`, `What ${tx(audObj)} sees`)}</div>
                    <ul className="divide-y divide-line rounded-2xl bg-white ring-1 ring-line">
                        {sectionsFor(portal, aud).map((x) => {
                            const l = linked[x.k];
                            return (
                                <li key={x.k} className={cx('px-3.5 py-3', x.rule === 'never' && 'bg-slate-50')}>
                                    <div className="flex items-center gap-3">
                                        <div className="min-w-0 flex-1">
                                            <div className={cx('text-[15px]', x.rule === 'never' && 'text-muted')}>{tx(x)}</div>
                                            {(l?.hint || x.hint) && <div className="text-xs text-muted">{l?.hint || L(x.hint, x.hintEn)}</div>}
                                        </div>
                                        {x.rule === 'always' && (
                                            <span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted">
                                                <Lock className="h-3.5 w-3.5" /> {L('সবসময়', 'Always')}
                                            </span>
                                        )}
                                        {x.rule === 'never' && (
                                            <span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted">
                                                <EyeOff className="h-3.5 w-3.5" /> {L('কেউ দেখে না', 'No one sees')}
                                            </span>
                                        )}
                                        {x.rule === 'choice' && <Switch label={tx(x)} on={seen(st, portal, ownerKey, x.k, aud)} onChange={(v) => st.prof_toggle(ownerKey, x.k, aud, v)} />}
                                        {l?.kind === 'switch' && <Switch label={tx(x)} on={!!l.value} onChange={l.set} />}
                                    </div>
                                    {l?.kind === 'choice' && (
                                        <div className="mt-2">
                                            <Segmented value={l.value} onChange={l.set} options={l.options} />
                                        </div>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                    <p className="pt-1 text-xs text-muted">{L('বদল সাথে সাথে সেভ হয় — ডানের ছবিতে দেখুন।', 'Changes save at once — see the preview.')}</p>
                </div>

                {/* 3. live preview */}
                <div id="profile-preview" className="scroll-mt-20 lg:sticky lg:top-4 lg:self-start">
                    <div className="mb-1 text-[13px] font-medium text-slate-700">{L(`${audObj?.bn} যা দেখে`, `What ${tx(audObj)} sees`)}</div>
                    <div className="rounded-2xl bg-canvas p-3 ring-1 ring-line">{preview?.(aud, isSeen)}</div>
                </div>
            </div>

            {/* 4. services — what people can get here */}
            <div className="space-y-2 rounded-2xl bg-white p-3.5 ring-1 ring-line">
                <div className="text-[15px] font-semibold">{L(`সার্ভিস — ${def.servicesTitle}`, def.servicesTitleEn ? `Services — ${def.servicesTitleEn}` : 'Services')}</div>
                <p className="text-xs text-muted">{L(`প্রোফাইলে চিপ হয়ে দেখায়, আর খোঁজার পাতায় এগুলো দিয়েই ${def.servicesWho} খোঁজে।`, 'Shown as chips on the profile, and people search by these on the find page.')}</p>
                {auto.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 text-sm">
                        <span className="inline-flex items-center gap-1 text-xs text-muted">
                            <Sparkles className="h-3.5 w-3.5" /> {L('অ্যাপ নিজে জানে:', 'The app already knows:')}
                        </span>
                        {auto.map((a) => (
                            <span key={a} className="rounded-lg bg-emerald-50 px-2 py-0.5 text-emerald-800 ring-1 ring-emerald-200">
                                {a}
                            </span>
                        ))}
                    </div>
                )}
                <MultiSelectDropdown
                    aria-label={L('সার্ভিস', 'Services')}
                    value={picked}
                    options={[...options, ...picked.filter((v) => !options.some((o) => o.value === v)).map((v) => ({ value: v, label: v }))]}
                    onChange={setServices}
                    placeholder={L('আরও যা দেন — বাছুন', 'More you offer — choose')}
                    searchPlaceholder={L('সার্ভিস খুঁজুন — প্রেশার, ডেলিভারি…', 'Search services — BP check, delivery…')}
                    emptyText={L('এই নামে সার্ভিস নেই', 'No service by this name')}
                    allowCreate
                    // a near one on Admin's list first ("প্রেশার মাপা" for "প্রেসার")
                    findSimilar={(t) => {
                        const k = normalize(t);
                        const hit = options.find((o) => normalize(o.label).includes(k) || k.includes(normalize(o.label).slice(0, 4)));
                        return hit || null;
                    }}
                    onCreate={(t) => {
                        st.pick_addCustom(ownerKey, def.servicesKey, t); // theirs at once; Admin sees it and can add it for everyone
                        setServices([...picked, t.trim()]);
                    }}
                    createLabel={(t) => L(`“${t}” — নতুন সার্ভিস যোগ করুন`, `Add “${t}” as a new service`)}
                />
            </div>
        </div>
    );
}
