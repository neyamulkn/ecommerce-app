import { Edit3, ImageIcon, Plus, Search, Star, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { Button } from "@backend/components/ui/button";
import useCan from "@backend/hooks/useCan";
import { toastNotify } from "@backend/utils/toast";
import { businessShowcaseEntryService } from "../services/businessShowcaseService";

const statusClasses = {
    published: "bg-emerald-100 text-emerald-700",
    draft: "bg-amber-100 text-amber-700",
    archived: "bg-slate-100 text-slate-600",
};

export default function BusinessShowcaseEntryList({
    type,
    singular,
    title,
    help,
    imageClassName = "object-cover",
    renderTitle,
    renderDetails,
}) {
    const can = useCan();
    const permission = `business-showcase-${type}`;
    const [entries, setEntries] = useState([]);
    const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
    const [filters, setFilters] = useState({ search: "", status: "", page: 1 });
    const [loading, setLoading] = useState(true);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const response = await businessShowcaseEntryService.list(type, filters);
            setEntries(response.data?.data || []);
            setMeta(response.data?.meta || { current_page: 1, last_page: 1, total: 0 });
        } catch (error) {
            toastNotify.error(error.response?.data?.message || `${title} could not be loaded.`);
        } finally {
            setLoading(false);
        }
    }, [filters, title, type]);

    useEffect(() => {
        const timer = setTimeout(load, 250);
        return () => clearTimeout(timer);
    }, [load]);

    const remove = async (entry) => {
        if (!window.confirm(`Delete “${entry.title}”?`)) return;
        try {
            await businessShowcaseEntryService.destroy(type, entry.id);
            toastNotify.success(`${singular} deleted successfully.`);
            load();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || `${singular} could not be deleted.`);
        }
    };

    const changeStatus = async (entry, status) => {
        try {
            await businessShowcaseEntryService.updateStatus(type, entry.id, status);
            toastNotify.success("Status updated successfully.");
            load();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Status could not be updated.");
        }
    };

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-semibold text-slate-900 dark:text-white">{title}</h1><p className="text-sm text-slate-500">{help}</p></div>{can(`${permission}-create`) ? <Button asChild className="gap-2"><Link to={`/admin/business-showcase/${type}/create`}><Plus size={16} /> Add {singular}</Link></Button> : null}</div>
            <div className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-cDarkCharcoal dark:bg-cDarkView">
                <div className="flex flex-wrap gap-3 border-b border-slate-100 p-4 dark:border-cDarkCharcoal"><label className="relative min-w-64 flex-1"><Search className="absolute left-3 top-2.5 text-slate-400" size={17} /><input className="h-10 w-full rounded-lg border border-slate-200 pl-9 pr-3 text-sm dark:border-cDarkCharcoal dark:bg-cDarkView" placeholder={`Search ${title.toLowerCase()}`} value={filters.search} onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value, page: 1 }))} /></label><select className="h-10 rounded-lg border border-slate-200 px-3 text-sm dark:border-cDarkCharcoal dark:bg-cDarkView" value={filters.status} onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value, page: 1 }))}><option value="">All statuses</option><option value="published">Published</option><option value="draft">Draft</option><option value="archived">Archived</option></select></div>
                <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-900/30"><tr><th className="px-4 py-3">{singular}</th><th className="px-4 py-3">Details</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Actions</th></tr></thead><tbody className="divide-y divide-slate-100 dark:divide-cDarkCharcoal">{entries.map((entry) => <tr key={entry.id}><td className="px-4 py-3"><div className="flex items-center gap-3">{entry.featured_image ? <img src={entry.featured_image} alt="" className={`size-12 rounded-lg border ${imageClassName}`} /> : <div className="flex size-12 items-center justify-center rounded-lg bg-slate-100 text-slate-400"><ImageIcon size={19} /></div>}<div><div className="font-semibold text-slate-800 dark:text-white">{renderTitle ? renderTitle(entry) : entry.title} {entry.is_featured ? <Star className="inline text-amber-400" size={14} fill="currentColor" /> : null}</div><div className="text-xs text-slate-400">{entry.slug}</div></div></div></td><td className="max-w-sm px-4 py-3 text-slate-500">{renderDetails ? renderDetails(entry) : <div className="line-clamp-2">{entry.short_description || entry.website_url || "—"}</div>}</td><td className="px-4 py-3">{can(`${permission}-status`) ? <select value={entry.status} onChange={(event) => changeStatus(entry, event.target.value)} className={`rounded-full border-0 px-2.5 py-1 text-xs font-semibold ${statusClasses[entry.status] || statusClasses.draft}`}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select> : <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusClasses[entry.status]}`}>{entry.status}</span>}</td><td className="px-4 py-3"><div className="flex justify-end gap-2">{can(`${permission}-edit`) ? <Button asChild size="sm" variant="outline"><Link to={`/admin/business-showcase/${type}/${entry.id}/edit`}><Edit3 size={14} /> Edit</Link></Button> : null}{can(`${permission}-delete`) ? <Button size="sm" variant="outline" className="text-red-600" onClick={() => remove(entry)}><Trash2 size={14} /></Button> : null}</div></td></tr>)}</tbody></table>{loading ? <div className="p-10 text-center text-sm text-slate-500">Loading…</div> : null}{!loading && entries.length === 0 ? <div className="p-10 text-center text-sm text-slate-500">No {title.toLowerCase()} found.</div> : null}</div>
                <div className="flex items-center justify-between border-t border-slate-100 p-4 text-sm dark:border-cDarkCharcoal"><span className="text-slate-500">{meta.total || 0} total</span><div className="flex gap-2"><Button variant="outline" size="sm" disabled={meta.current_page <= 1} onClick={() => setFilters((current) => ({ ...current, page: current.page - 1 }))}>Previous</Button><Button variant="outline" size="sm" disabled={meta.current_page >= meta.last_page} onClick={() => setFilters((current) => ({ ...current, page: current.page + 1 }))}>Next</Button></div></div>
            </div>
        </div>
    );
}
