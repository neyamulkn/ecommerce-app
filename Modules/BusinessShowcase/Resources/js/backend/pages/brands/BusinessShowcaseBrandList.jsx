import { BadgeCheck, Edit3, Plus, Search, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import ImagePickerControl from "@backend/components/media/image/ImagePickerControl";
import { Button } from "@backend/components/ui/button";
import useCan from "@backend/hooks/useCan";
import { toastNotify } from "@backend/utils/toast";
import { businessShowcaseBrandService } from "../../services/businessShowcaseService";

const emptyForm = { name: "", slug: "", logo: "", description: "", website_url: "", status: true, sort_order: 0 };

export default function BusinessShowcaseBrandList() {
    const can = useCan();
    const [brands, setBrands] = useState([]);
    const [search, setSearch] = useState("");
    const [form, setForm] = useState(emptyForm);
    const [editingId, setEditingId] = useState(null);
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    const loadBrands = useCallback(async () => {
        setLoading(true);
        try {
            const response = await businessShowcaseBrandService.list({ search, per_page: 100 });
            setBrands(response.data?.data || []);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Brands could not be loaded.");
        } finally {
            setLoading(false);
        }
    }, [search]);

    useEffect(() => {
        const timer = setTimeout(loadBrands, 250);
        return () => clearTimeout(timer);
    }, [loadBrands]);

    const showForm = (brand = null) => {
        setEditingId(brand?.id || null);
        setForm(brand ? { ...emptyForm, ...brand } : emptyForm);
        setOpen(true);
    };

    const submit = async (event) => {
        event.preventDefault();
        setSaving(true);
        try {
            if (editingId) await businessShowcaseBrandService.update(editingId, form);
            else await businessShowcaseBrandService.create(form);
            toastNotify.success(editingId ? "Brand updated successfully." : "Brand created successfully.");
            setOpen(false);
            loadBrands();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Brand could not be saved.");
        } finally {
            setSaving(false);
        }
    };

    const remove = async (brand) => {
        if (!window.confirm(`Delete “${brand.name}”? Existing products will keep working without a brand.`)) return;
        try {
            await businessShowcaseBrandService.destroy(brand.id);
            toastNotify.success("Brand deleted successfully.");
            loadBrands();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Brand could not be deleted.");
        }
    };

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Brands</h1><p className="text-sm text-slate-500">Reusable product manufacturers and business brands.</p></div>{can("business-showcase-brands-create") ? <Button onClick={() => showForm()} className="gap-2"><Plus size={16} /> Add Brand</Button> : null}</div>
            <div className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-cDarkCharcoal dark:bg-cDarkView">
                <div className="border-b border-slate-100 p-4 dark:border-cDarkCharcoal"><label className="relative block max-w-md"><Search className="absolute left-3 top-2.5 text-slate-400" size={17} /><input className="h-10 w-full rounded-lg border border-slate-200 pl-9 pr-3 text-sm dark:border-cDarkCharcoal dark:bg-cDarkView" placeholder="Search brands" value={search} onChange={(event) => setSearch(event.target.value)} /></label></div>
                <div className="divide-y divide-slate-100 dark:divide-cDarkCharcoal">
                    {brands.map((brand) => <div key={brand.id} className="flex items-center gap-4 p-4"><div className="flex size-12 items-center justify-center overflow-hidden rounded-lg border bg-slate-50">{brand.logo ? <img src={brand.logo} alt="" className="h-full w-full object-contain" /> : <BadgeCheck className="text-slate-400" size={20} />}</div><div className="min-w-0 flex-1"><div className="font-semibold text-slate-800 dark:text-white">{brand.name}</div><div className="text-xs text-slate-400">{brand.products_count || 0} products · {brand.status ? "Active" : "Inactive"}</div></div><div className="flex gap-2">{can("business-showcase-brands-edit") ? <Button size="sm" variant="outline" onClick={() => showForm(brand)}><Edit3 size={14} /> Edit</Button> : null}{can("business-showcase-brands-delete") ? <Button size="sm" variant="outline" className="text-red-600" onClick={() => remove(brand)}><Trash2 size={14} /></Button> : null}</div></div>)}
                    {!loading && brands.length === 0 ? <div className="p-10 text-center text-sm text-slate-500">No brands found.</div> : null}{loading ? <div className="p-10 text-center text-sm text-slate-500">Loading brands…</div> : null}
                </div>
            </div>

            {open ? <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"><form onSubmit={submit} className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl bg-white shadow-xl dark:bg-cDarkView"><div className="flex items-center justify-between border-b p-5 dark:border-cDarkCharcoal"><h2 className="text-lg font-semibold">{editingId ? "Edit Brand" : "Add Brand"}</h2><button type="button" onClick={() => setOpen(false)}><X size={20} /></button></div><div className="space-y-4 p-5"><label className="block text-sm font-medium">Name *<input required className="mt-1 h-10 w-full rounded-lg border px-3 dark:border-cDarkCharcoal dark:bg-cDarkView" value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} /></label><label className="block text-sm font-medium">Slug <input className="mt-1 h-10 w-full rounded-lg border px-3 dark:border-cDarkCharcoal dark:bg-cDarkView" value={form.slug || ""} onChange={(event) => setForm((current) => ({ ...current, slug: event.target.value }))} placeholder="Generated from name if blank" /></label><ImagePickerControl label="Brand Logo" value={form.logo} uploadText="Select Logo" onChange={(logo) => setForm((current) => ({ ...current, logo }))} /><label className="block text-sm font-medium">Website <input type="url" className="mt-1 h-10 w-full rounded-lg border px-3 dark:border-cDarkCharcoal dark:bg-cDarkView" value={form.website_url || ""} onChange={(event) => setForm((current) => ({ ...current, website_url: event.target.value }))} /></label><label className="block text-sm font-medium">Description <textarea rows="3" className="mt-1 w-full rounded-lg border px-3 py-2 dark:border-cDarkCharcoal dark:bg-cDarkView" value={form.description || ""} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} /></label><div className="grid grid-cols-2 gap-4"><label className="block text-sm font-medium">Sort order <input type="number" min="0" className="mt-1 h-10 w-full rounded-lg border px-3 dark:border-cDarkCharcoal dark:bg-cDarkView" value={form.sort_order} onChange={(event) => setForm((current) => ({ ...current, sort_order: Number(event.target.value) }))} /></label><label className="flex items-center gap-2 pt-7 text-sm font-medium"><input type="checkbox" checked={Boolean(form.status)} onChange={(event) => setForm((current) => ({ ...current, status: event.target.checked }))} /> Active</label></div></div><div className="flex justify-end gap-2 border-t p-5 dark:border-cDarkCharcoal"><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save Brand"}</Button></div></form></div> : null}
        </div>
    );
}
