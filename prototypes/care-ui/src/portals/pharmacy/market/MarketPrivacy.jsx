// "আমার প্রোফাইল — কে কী দেখে" for the pharmacy (owner 2026-11-25). The old "বাজারে আমার দোকান" switches (listed ·
// sales level · first message) live here now, next to the public page's switches (phone, address, stock) and the
// shop's services — one studio (ui/ProfileStudio.jsx), three audiences: রোগী ও সবাই · নতুন সাপ্লায়ার · আমার সাপ্লায়ার.
// Every answer drives the real pages: /p/:id (public), the supplier's "ফার্মেসি খুঁজুন" card, the find filters.
// Opened from Settings → "আমার প্রোফাইল", "সাপ্লায়ার খুঁজুন" (header button) and নেটওয়ার্ক সেটিং.

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, Clock, ExternalLink, Eye, Lock, MapPin, MessageSquare, Phone, Store } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { marketPrefsOf, ownShop, SHARING_SHORT } from '../../../mock/slices/network';
import { Badge, Button, Drawer } from '../../../ui/kit';
import ProfileStudio from '../../../ui/ProfileStudio';
import { pharmacyAutoServices, pharmacyKey, servicesOf } from '../../../lib/profile';

function Chips({ list }) {
    if (!list.length) return <p className="text-xs text-muted">কোনো সার্ভিস বাছা নেই</p>;
    return (
        <div className="flex flex-wrap gap-1">
            {list.map((x) => (
                <span key={x} className="rounded-lg bg-white px-2 py-0.5 text-xs ring-1 ring-line">
                    {x}
                </span>
            ))}
        </div>
    );
}

/** The studio for this shop. initialAudience: 'public' | 'supplier' | 'mySupplier'. */
export function PharmacyProfileStudio({ initialAudience }) {
    const st = useStore();
    const shop = ownShop(st.networkPharmacies);
    const key = pharmacyKey(shop.id);
    const m = marketPrefsOf(st);
    const sharing = st.net_settings?.sharing || 'availability';
    const auto = pharmacyAutoServices(st, shop);
    const services = servicesOf(st, key, auto);
    const phone = st.stk_settings?.profile?.phone || shop.phone;
    const address = st.stk_settings?.profile?.address || shop.address;

    const preview = (aud, isSeen) => {
        const phoneRow = isSeen('phone') ? (
            <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-xs ring-1 ring-line">
                <Phone className="h-3 w-3" /> {phone || 'ফোন'}
            </span>
        ) : (
            <span className="text-xs text-muted">ফোন নম্বর দেখায় না</span>
        );
        const head = (
            <>
                <div className="flex items-center gap-2">
                    <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-brand-700">
                        <Store className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                        <div className="flex items-center gap-1 font-semibold">
                            {shop.name} {shop.licenceVerified && <BadgeCheck className="h-4 w-4 text-brand-600" />}
                        </div>
                        <div className="flex items-center gap-1 text-xs text-muted">
                            <MapPin className="h-3 w-3" /> {isSeen('address') ? address || shop.area : shop.area}
                        </div>
                    </div>
                </div>
            </>
        );
        if (aud === 'public')
            return (
                <div className="space-y-2 text-sm">
                    {head}
                    <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-xs text-emerald-800">
                            <Clock className="h-3 w-3" /> এখন খোলা
                        </span>
                        {phoneRow}
                    </div>
                    <Chips list={services} />
                    <p className="text-xs">{sharing === 'none' ? 'ওষুধ খোঁজা যাবে না — “ফোন করে জিজ্ঞেস করুন”' : `ওষুধ খুঁজলে দেখাবে: ${SHARING_SHORT[sharing]}`}</p>
                    <Link to={`/p/${shop.id}`} target="_blank" className="inline-flex min-h-9 items-center gap-1 text-xs font-medium text-brand-700">
                        পুরো পাতা খুলে দেখুন <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                </div>
            );
        if (aud === 'supplier' && !m.listed) return <p className="text-sm text-muted">নতুন সাপ্লায়ারের খোঁজায় আপনার দোকান আসবে না। যুক্ত সাপ্লায়াররা সবসময় দেখে।</p>;
        return (
            <div className="space-y-2 text-sm">
                {head}
                <div className="text-xs text-muted">কোন কোম্পানির ওষুধ বেশি নেন</div>
                {aud === 'supplier' && (
                    <div className="flex flex-wrap gap-1.5 text-xs">
                        {m.level ? (
                            <>
                                <Badge tone="green">Napa 500 — বিক্রি: বেশি</Badge>
                                <Badge tone="green">Ace 500-এর সাপ্লায়ার দেখবে: এখানে চলে Napa 500 · বেশি</Badge>
                            </>
                        ) : (
                            <Badge>দোকান বিক্রির তথ্য দেখায় না</Badge>
                        )}
                    </div>
                )}
                <div className="flex flex-wrap items-center gap-1.5">
                    {phoneRow}
                    {aud === 'mySupplier' || m.firstMsg === 'all' ? (
                        <Badge tone="blue">
                            <MessageSquare className="h-3 w-3" /> মেসেজ দিতে পারবে
                        </Badge>
                    ) : (
                        <Badge>
                            <Lock className="h-3 w-3" /> আগে আপনার সাপ্লায়ার হতে হবে
                        </Badge>
                    )}
                </div>
                <Chips list={services} />
            </div>
        );
    };

    return (
        <ProfileStudio
            portal="pharmacy"
            ownerKey={key}
            auto={auto}
            initialAudience={initialAudience}
            preview={preview}
            linked={{
                stock: {
                    kind: 'choice',
                    value: sharing === 'quantity' ? 'approximate' : sharing,
                    set: (v) => st.net_setSettings({ sharing: v }),
                    options: [
                        { value: 'none', label: 'দেখাবে না' },
                        { value: 'availability', label: 'শুধু আছে / নেই' },
                        { value: 'approximate', label: 'আনুমানিক' },
                    ],
                },
                listed: { kind: 'switch', value: m.listed, set: (v) => st.net_setMarket({ listed: v }), hint: 'বন্ধ করলে শুধু আপনার নিজের সাপ্লায়াররা দেখবেন — তখন নতুন অফার কম আসবে' },
                level: { kind: 'switch', value: m.level, set: (v) => st.net_setMarket({ level: v }), hint: 'আসল সংখ্যা কখনো না। অন্য কোম্পানির সাপ্লায়ারও দেখবে — একই ওষুধের অন্য ব্র্যান্ড নিয়ে অফার দিতে পারবে' },
                message: {
                    kind: 'choice',
                    value: m.firstMsg,
                    set: (v) => st.net_setMarket({ firstMsg: v }),
                    options: [
                        { value: 'all', label: 'সব সাপ্লায়ার' },
                        { value: 'connected', label: 'শুধু আমার সাপ্লায়ার' },
                    ],
                },
            }}
        />
    );
}

/** Kept for the places that showed the old panel (নেটওয়ার্ক সেটিং sheet) — now the same studio, supplier view first. */
export function MarketPrivacyFields() {
    return <PharmacyProfileStudio initialAudience="supplier" />;
}

/** Header button on "সাপ্লায়ার খুঁজুন" — owner / manager only. */
export function MarketPrivacyButton() {
    const [open, setOpen] = useState(false);
    return (
        <>
            <Button variant="outline" onClick={() => setOpen(true)} title="অন্যরা আমার দোকানের কী দেখে">
                <Eye className="h-4 w-4" /> <span className="hidden sm:inline">আমাকে কী দেখায়</span>
            </Button>
            <Drawer open={open} onClose={() => setOpen(false)} title="আমার প্রোফাইল — কে কী দেখে" wide>
                {open && <PharmacyProfileStudio initialAudience="supplier" />}
            </Drawer>
        </>
    );
}

