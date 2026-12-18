// Service Areas — Division → District → Upazila → Area picker (from Location Master) editing shared supplierZones.

import { useState } from 'react';
import { MapPin, Plus, Trash2 } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Button, Card, EmptyState, Field, FormDrawer, PageHeader, Select } from '../../ui/kit';
import { Note } from '../admin/common';

export default function ServiceAreas() {
    const { supplierZones, adm_locations, bizSet, L } = useStore();
    const [open, setOpen] = useState(false);
    const [sel, setSel] = useState({ dv: '', ds: '', up: '', ar: '' });

    const dv = adm_locations.find((x) => x.id === sel.dv);
    const ds = dv?.children.find((x) => x.id === sel.ds);
    const up = ds?.children.find((x) => x.id === sel.up);
    const ar = up?.children.find((x) => x.id === sel.ar);
    const path = ds && up ? [ds.name, up.name, ar ? ar.name : L('সব এলাকা', 'All areas')].join(' → ') : '';

    const add = () => {
        if (supplierZones.includes(path)) return;
        bizSet('supplierZones', (z) => [...z, path], L('এলাকা যোগ হয়েছে — এই এলাকার চাহিদা এখন আপনার কাছে আসবে', 'Area added — demand from this area will now reach you'));
        setOpen(false);
        setSel({ dv: '', ds: '', up: '', ar: '' });
    };

    return (
        <div>
            <PageHeader title="ডেলিভারি এলাকা" en="Service areas" subtitle={L('কোন এলাকায় মাল দেন — সেই অনুযায়ী চাহিদা ও নতুন ফার্মেসির পরামর্শ আসে', 'Where you deliver — demand and new pharmacy tips come by this')} primary={{ label: L('এলাকা যোগ', 'Add area'), icon: Plus, onClick: () => setOpen(true) }} />
            {supplierZones.length === 0 && <EmptyState icon={MapPin} title={L('এখনো কোনো এলাকা যোগ করা হয়নি', 'No area added yet')} text={L('যেসব এলাকায় ডেলিভারি দেন সেগুলো যোগ করুন — তবেই সেখানকার চাহিদা পাবেন।', 'Add the areas you deliver to — then you get their demand.')} actionLabel={L('এলাকা যোগ', 'Add area')} onAction={() => setOpen(true)} />}
            <div className="space-y-2">
                {supplierZones.map((z) => (
                    <Card key={z} className="flex items-center gap-3 p-3">
                        <MapPin className="h-5 w-5 shrink-0 text-brand-700" />
                        <span className="flex-1 text-sm font-medium">{z}</span>
                        <Button size="icon" variant="ghost" className="text-rose-600" aria-label={L(`${z} সরান`, `Remove ${z}`)} onClick={() => bizSet('supplierZones', (x) => x.filter((y) => y !== z), L('এলাকা সরানো হয়েছে', 'Area removed'))}>
                            <Trash2 className="h-4 w-4" />
                        </Button>
                    </Card>
                ))}
            </div>
            <div className="mt-3"><Note tone="slate">{L('ফার্মেসির গোপন চাহিদা কখনো দেখাবে না — শুধু এলাকায় খোলা চাহিদা বা যেখানে আপনাকে বেছে নেওয়া হয়েছে।', "A pharmacy's private demand is never shown — only open area demand or where you were chosen.")}</Note></div>

            <FormDrawer
                open={open}
                onClose={() => setOpen(false)}
                title={L('নতুন ডেলিভারি এলাকা', 'New delivery area')}
                saveText={supplierZones.includes(path) ? L('আগেই আছে', 'Already added') : L('যোগ করুন', 'Add')}
                saveDisabled={!path || supplierZones.includes(path)}
                onSave={() => { add(); return false; }}
            >
                <div className="space-y-3">
                    <Field label={L('বিভাগ', 'Division')}>
                        <Select value={sel.dv} onChange={(e) => setSel({ dv: e.target.value, ds: '', up: '', ar: '' })}>
                            <option value="">{L('— বাছুন —', '— Choose —')}</option>
                            {adm_locations.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                        </Select>
                    </Field>
                    <Field label={L('জেলা', 'District')}>
                        <Select value={sel.ds} disabled={!dv} onChange={(e) => setSel({ ...sel, ds: e.target.value, up: '', ar: '' })}>
                            <option value="">{L('— বাছুন —', '— Choose —')}</option>
                            {dv?.children.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                        </Select>
                    </Field>
                    <Field label={L('উপজেলা / থানা', 'Upazila / Thana')}>
                        <Select value={sel.up} disabled={!ds} onChange={(e) => setSel({ ...sel, up: e.target.value, ar: '' })}>
                            <option value="">{L('— বাছুন —', '— Choose —')}</option>
                            {ds?.children.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                        </Select>
                    </Field>
                    <Field label={L('এলাকা (ঐচ্ছিক)', 'Area (optional)')}>
                        <Select value={sel.ar} disabled={!up} onChange={(e) => setSel({ ...sel, ar: e.target.value })}>
                            <option value="">{L('সব এলাকা', 'All areas')}</option>
                            {up?.children.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                        </Select>
                    </Field>
                    {path && <div className="rounded-xl bg-brand-50 p-3 text-sm font-medium text-brand-900">{path}</div>}
                </div>
            </FormDrawer>
        </div>
    );
}
