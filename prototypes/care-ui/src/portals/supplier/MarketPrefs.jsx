// "আমার প্রোফাইল — কে কী দেখে" for the supplier (owner 2026-11-25). The old "বাজারে আমার কার্ড" switches (listed ·
// who sees my prices · first message) live here now, next to phone / address and the supplier's services — one studio
// (ui/ProfileStudio.jsx), two audiences: নতুন ফার্মেসি · আমার ফার্মেসি. The answers drive the pharmacy's
// "সাপ্লায়ার খুঁজুন" card and its service filter. Opened from Settings and "নতুন ফার্মেসি খুঁজুন" (header button).

import { useState } from 'react';
import { Eye, Lock, MapPin, MessageSquare, Phone, Truck } from 'lucide-react';
import { useStore } from '../../mock/store';
import { myAreasOf, supMarketPrefsOf } from '../../mock/slices/supplierMarket';
import { Badge, Button, Drawer } from '../../ui/kit';
import ProfileStudio from '../../ui/ProfileStudio';
import { servicesOf, supplierKey } from '../../lib/profile';

const PRICE_SEEN = { all: ['Napa 500 — ৳১০৬/বক্স, MRP থেকে ১২% কম', 'Napa 500 — ৳106/box, 12% below MRP'], connected: ['দাম শুধু যুক্ত ফার্মেসি দেখে', 'Only linked pharmacies see prices'], request: ['দাম চাইলে জানায়', 'Price on request'] };

/** The studio for this supplier. initialAudience: 'pharmacy' | 'myPharmacy'. */
export function SupplierProfileStudio({ initialAudience }) {
    const st = useStore();
    const sp = st.sup_profile || {};
    const key = supplierKey(sp.phone);
    const m = supMarketPrefsOf(st);
    const { L } = st;
    const auto = [sp.credit && 'বাকিতে দেয়'].filter(Boolean); // service key — stays Bangla
    const services = servicesOf(st, key, auto);
    const areas = myAreasOf(st);

    const preview = (aud, isSeen) => {
        if (aud === 'pharmacy' && !m.listed) return <p className="text-sm text-muted">{L('নতুন ফার্মেসির খোঁজায় আপনি আসবেন না। যুক্ত দোকানগুলো সবসময় দেখে।', 'New pharmacies will not find you. Linked shops always see you.')}</p>;
        const priceKey = aud === 'myPharmacy' ? 'all' : m.prices;
        return (
            <div className="space-y-2 text-sm">
                <div>
                    <div className="font-semibold">{sp.name}</div>
                    <div className="text-xs text-muted">
                        {(sp.companies || []).join(', ')}
                        {isSeen('address') && sp.address ? ` · ${sp.address}` : ''}
                    </div>
                </div>
                <div className="flex flex-wrap gap-1.5 text-xs">
                    <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-0.5 text-emerald-800">
                        <Truck className="h-3 w-3" /> {L(`${areas.slice(0, 3).join(', ')}-এ দেয়`, `Delivers to ${areas.slice(0, 3).join(', ')}`)}
                    </span>
                    {!isSeen('address') && (
                        <span className="inline-flex items-center gap-1 text-muted">
                            <MapPin className="h-3 w-3" /> {L('ঠিকানা দেখায় না', 'Address hidden')}
                        </span>
                    )}
                </div>
                <p className={priceKey === 'all' ? 'font-medium' : 'text-muted'}>{L(...PRICE_SEEN[priceKey])}</p>
                {services.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                        {services.map((x) => (
                            <span key={x} className="rounded-lg bg-white px-2 py-0.5 text-xs ring-1 ring-line">
                                {x}
                            </span>
                        ))}
                    </div>
                )}
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    {isSeen('phone') ? (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 ring-1 ring-line">
                            <Phone className="h-3 w-3" /> {sp.phone}
                        </span>
                    ) : (
                        <span className="text-muted">{L('ফোন নম্বর দেখায় না', 'Phone hidden')}</span>
                    )}
                    {aud === 'myPharmacy' || m.firstMsg === 'all' ? (
                        <Badge tone="blue">
                            <MessageSquare className="h-3 w-3" /> {L('মেসেজ দিতে পারবে', 'Can message')}
                        </Badge>
                    ) : (
                        <Badge>
                            <Lock className="h-3 w-3" /> {L('আগে যুক্ত হতে হবে', 'Must link first')}
                        </Badge>
                    )}
                </div>
            </div>
        );
    };

    return (
        <ProfileStudio
            portal="supplier"
            ownerKey={key}
            auto={auto}
            initialAudience={initialAudience}
            preview={preview}
            linked={{
                listed: { kind: 'switch', value: m.listed, set: (v) => st.sup_setMarketPrefs({ listed: v }), hint: L('বন্ধ করলে শুধু আপনার যুক্ত দোকানগুলো দেখবে — নতুন কাস্টমার আসবে না', 'Off = only your linked shops see you — no new customers') },
                prices: {
                    kind: 'choice',
                    value: m.prices,
                    set: (v) => st.sup_setMarketPrefs({ prices: v }),
                    options: [
                        { value: 'all', label: L('সবাই', 'Everyone') },
                        { value: 'connected', label: L('শুধু যুক্ত দোকান', 'Linked shops only') },
                        { value: 'request', label: L('চাইলে জানাব', 'On request') },
                    ],
                },
                message: {
                    kind: 'choice',
                    value: m.firstMsg,
                    set: (v) => st.sup_setMarketPrefs({ firstMsg: v }),
                    options: [
                        { value: 'all', label: L('সব ফার্মেসি', 'All pharmacies') },
                        { value: 'connected', label: L('শুধু যুক্ত দোকান', 'Linked shops only') },
                    ],
                },
            }}
        />
    );
}

/** Kept name (Settings used it) — now the same studio. */
export function MarketPrefsFields() {
    return <SupplierProfileStudio initialAudience="pharmacy" />;
}

/** Button that opens the studio in a wide drawer ("নতুন ফার্মেসি খুঁজুন" header, Settings). */
export function MarketPrefsButton({ label: label0, full = false }) {
    const { L } = useStore();
    const label = label0 ?? L('আমাকে কী দেখায়', 'What I show');
    const [open, setOpen] = useState(false);
    return (
        <>
            <Button variant="outline" className={full ? 'w-full' : undefined} onClick={() => setOpen(true)} title={L('ফার্মেসি আমার কী দেখে', 'What pharmacies see of me')}>
                <Eye className="h-4 w-4" /> <span className={full ? undefined : 'hidden sm:inline'}>{label}</span>
            </Button>
            <Drawer open={open} onClose={() => setOpen(false)} title={L('আমার প্রোফাইল — কে কী দেখে', 'My profile — who sees what')} wide>
                {open && <SupplierProfileStudio initialAudience="pharmacy" />}
            </Drawer>
        </>
    );
}
