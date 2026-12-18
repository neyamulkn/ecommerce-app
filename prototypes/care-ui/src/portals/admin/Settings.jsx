// Admin → সেটিংস — the same shape as the core site's Settings page (resources/js/backend/pages/settings/SettingPage.jsx):
// /admin/settings?tab=<slug>, a left menu of sections (desktop) / a "≡ section" menu button (phone), and the chosen
// section on the right with its icon, name and one line. Slugs follow core: lowercase, "_" → "-" — so the real build
// lands in the same place (e.g. core "Business Options" = ?tab=business-options = the dropdown lists here).
// The old "সিস্টেম" page's tabs are sections here; /admin/system?tab=x and /admin/lists redirect.

import { useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { Blocks, ChevronDown, DatabaseBackup, ListChecks, Menu, ScrollText, ShieldCheck, SlidersHorizontal, UsersRound } from 'lucide-react';
import { Card } from '../../ui/kit';
import { cx } from '../../lib/format';
import { Audit, Backups, Gateways, Jobs, Modules, Users } from './System';
import PickLists from './PickLists';

export const SETTINGS_SECTIONS = [
    { slug: 'modules', label: 'মডিউল ও অ্যাড-অন', en: 'Modules', icon: Blocks, desc: 'কোন পোর্টালে কোন মডিউল চালু, কোনটা অ্যাড-অন', el: () => <Modules /> },
    { slug: 'business-options', label: 'ড্রপডাউন লিস্ট', en: 'Business Options', icon: SlidersHorizontal, desc: 'সাইটের সব ড্রপডাউন ও চিপ — একবার রাখুন, সব পোর্টালে কাজে লাগে; কেউ নিজে যোগ করলে এখানে আসে', el: () => <PickLists /> },
    { slug: 'users', label: 'অ্যাডমিন ও ভূমিকা', en: 'Admins & roles', icon: UsersRound, desc: 'কে অ্যাডমিন, কার কী অনুমতি', el: () => <Users /> },
    { slug: 'gateways', label: 'গেটওয়ে ও নিরাপত্তা', en: 'Gateways & security', icon: ShieldCheck, desc: 'পেমেন্ট / SMS গেটওয়ে আর লগইনের নিরাপত্তা', el: () => <Gateways /> },
    { slug: 'audit', label: 'অডিট লগ', en: 'Audit log', icon: ScrollText, desc: 'কে কখন কী বদলেছেন', el: () => <Audit /> },
    { slug: 'jobs', label: 'কাজের সারি', en: 'Jobs & queues', icon: ListChecks, desc: 'পেছনে চলা কাজ — SMS, রিমাইন্ডার, রিপোর্ট', el: () => <Jobs /> },
    { slug: 'backups', label: 'ব্যাকআপ', en: 'Backups', icon: DatabaseBackup, desc: 'ডেটার কপি আর ফেরত আনা', el: () => <Backups /> },
];
const OLD_TABS = { lists: 'business-options' }; // the old সিস্টেম page's tab names

export default function Settings() {
    const [params, setParams] = useSearchParams();
    const [menu, setMenu] = useState(false); // phone: the section menu
    const want = OLD_TABS[params.get('tab')] || params.get('tab');
    const active = SETTINGS_SECTIONS.find((x) => x.slug === want) || SETTINGS_SECTIONS[0];
    const pick = (slug) => {
        setMenu(false);
        if (slug !== active.slug) setParams({ tab: slug });
    };
    const Icon = active.icon;
    const nav = (
        <nav aria-label="সেটিংসের অংশ" className="flex flex-col gap-1">
            {SETTINGS_SECTIONS.map((x) => {
                const I = x.icon;
                const on = x.slug === active.slug;
                return (
                    <button key={x.slug} type="button" aria-current={on ? 'page' : undefined} onClick={() => pick(x.slug)} className={cx('flex min-h-11 w-full items-center gap-2.5 rounded-xl border-l-[3px] px-3 py-2 text-left text-sm', on ? 'border-brand-600 bg-brand-50 font-semibold text-brand-800' : 'border-transparent hover:bg-slate-50')}>
                        <I className="h-4 w-4 shrink-0" />
                        <span className="min-w-0 flex-1">{x.label}</span>
                    </button>
                );
            })}
        </nav>
    );
    return (
        <Card className="overflow-visible p-0">
            {/* phone: one button with the open section → the menu */}
            <div className="border-b border-line p-3 lg:hidden">
                <button type="button" aria-expanded={menu} onClick={() => setMenu((o) => !o)} className="flex min-h-11 w-full items-center gap-3 rounded-xl border border-line px-3 text-left text-sm font-medium">
                    <Menu className="h-5 w-5 shrink-0 text-brand-700" />
                    <span className="min-w-0 flex-1 truncate">সেটিংস · {active.label}</span>
                    <ChevronDown className={cx('h-4 w-4 shrink-0 text-slate-400 transition', menu && 'rotate-180')} />
                </button>
                {menu && <div className="mt-2">{nav}</div>}
            </div>
            <div className="grid lg:grid-cols-[15rem_minmax(0,1fr)]">
                <aside className="hidden self-start border-r border-line p-3 lg:sticky lg:top-16 lg:block">
                    <div className="mb-3 rounded-xl bg-brand-50 p-3">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> চালু আছে
                        </span>
                        <h1 className="mt-2 font-semibold">সাইট সেটিংস</h1>
                        <p className="text-xs text-muted">পুরো প্ল্যাটফর্মের নিয়ম ও লিস্ট এক জায়গায়</p>
                    </div>
                    {nav}
                </aside>
                <section className="min-w-0">
                    <header className="border-b border-line px-4 py-3">
                        <h2 className="flex items-center gap-2 text-lg font-semibold">
                            <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-50 text-brand-700">
                                <Icon className="h-4 w-4" />
                            </span>
                            {active.label} <span className="text-xs font-normal text-muted">{active.en}</span>
                        </h2>
                        <p className="mt-0.5 text-sm text-muted">{active.desc}</p>
                    </header>
                    <div key={active.slug} className="p-3 sm:p-5">
                        {active.el()}
                    </div>
                </section>
            </div>
        </Card>
    );
}

