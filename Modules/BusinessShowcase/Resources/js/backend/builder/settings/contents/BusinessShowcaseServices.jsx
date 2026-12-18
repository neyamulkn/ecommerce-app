import { ChevronDown, ChevronUp, LoaderCircle } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import BusinessShowcaseCollectionContentSettings from '../../../components/BusinessShowcaseCollectionContentSettings';
import { businessShowcaseEntryService } from '../../../services/businessShowcaseService';

export default function BusinessShowcaseServices({ section, handleContentChange, ...props }) {
    const [services, setServices] = useState([]);
    const [loading, setLoading] = useState(false);
    const content = section?.content || {};
    const sourceMode = content.sourceMode || (content.featuredOnly === true ? 'featured' : 'all');
    const selectedIds = useMemo(() => (Array.isArray(content.selectedServiceIds) ? content.selectedServiceIds : []).map(Number).filter(Boolean), [content.selectedServiceIds]);

    useEffect(() => {
        if (sourceMode !== 'selected') return undefined;
        let active = true;
        setLoading(true);
        businessShowcaseEntryService.list('services', { status: 'published', per_page: 100 })
            .then((response) => { if (active) setServices(response.data?.data || []); })
            .catch(() => { if (active) setServices([]); })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [sourceMode]);

    const updateSourceMode = (mode) => {
        handleContentChange('sourceMode', mode);
    };
    const toggleService = (id) => handleContentChange('selectedServiceIds', selectedIds.includes(id) ? selectedIds.filter((itemId) => itemId !== id) : [...selectedIds, id]);
    const moveService = (index, direction) => {
        const nextIndex = index + direction;
        if (nextIndex < 0 || nextIndex >= selectedIds.length) return;
        const nextIds = [...selectedIds];
        [nextIds[index], nextIds[nextIndex]] = [nextIds[nextIndex], nextIds[index]];
        handleContentChange('selectedServiceIds', nextIds);
    };
    const serviceById = new Map(services.map((service) => [Number(service.id), service]));

    const selectionControl = sourceMode === 'selected' ? <div className="mb-3 space-y-3">
        <div className="max-h-56 overflow-y-auto rounded-lg border border-gray-200 bg-white p-2">
            {loading ? <div className="flex items-center justify-center gap-2 py-5 text-xs text-gray-400"><LoaderCircle className="animate-spin" size={15} /> Loading services...</div> : null}
            {!loading && services.map((service) => <label className="flex cursor-pointer items-center gap-2 rounded px-2 py-2 text-sm hover:bg-gray-50" key={service.id}>
                <input type="checkbox" checked={selectedIds.includes(Number(service.id))} onChange={() => toggleService(Number(service.id))} />
                <span className="min-w-0 flex-1 truncate">{service.title}</span>
            </label>)}
            {!loading && services.length === 0 ? <div className="py-5 text-center text-xs text-gray-400">No published services found.</div> : null}
        </div>
        {selectedIds.length ? <div className="rounded-lg border border-cyan-100 bg-cyan-50/40 p-2">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-cyan-700">Display order</div>
            <div className="space-y-1">{selectedIds.map((id, index) => <div className="flex items-center gap-2 rounded bg-white px-2 py-1.5 text-xs shadow-sm" key={id}>
                <span className="grid size-5 place-items-center rounded-full bg-cyan-500 text-[10px] font-bold text-white">{index + 1}</span>
                <span className="min-w-0 flex-1 truncate">{serviceById.get(id)?.title || `Service #${id}`}</span>
                <button type="button" className="rounded border p-1 text-gray-500 disabled:opacity-30" disabled={index === 0} onClick={() => moveService(index, -1)} title="Move up"><ChevronUp size={13} /></button>
                <button type="button" className="rounded border p-1 text-gray-500 disabled:opacity-30" disabled={index === selectedIds.length - 1} onClick={() => moveService(index, 1)} title="Move down"><ChevronDown size={13} /></button>
            </div>)}</div>
        </div> : <p className="text-[11px] text-amber-600">Select at least one service for this section.</p>}
    </div> : null;

    return <BusinessShowcaseCollectionContentSettings
        {...props}
        section={section}
        handleContentChange={handleContentChange}
        itemLabel="services"
        max={18}
        sourceMode={sourceMode}
        onSourceModeChange={updateSourceMode}
        sourceOptions={<>
            <option value="all">All published services</option>
            <option value="featured">Featured services only</option>
            <option value="selected">Select specific services</option>
        </>}
        sourceControl={selectionControl}
        hideLimit={sourceMode === 'selected'}
    />;
}
