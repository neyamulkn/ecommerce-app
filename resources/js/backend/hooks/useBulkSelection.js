import { useCallback, useEffect, useMemo, useState } from "react";

const defaultGetId = (item) => item.id;

export default function useBulkSelection(items = [], getId = defaultGetId) {
    const [selectedIds, setSelectedIds] = useState([]);
    const pageIds = useMemo(
        () => items.map(getId).filter((id) => id !== null && id !== undefined),
        [items, getId]
    );
    const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
    const isPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIdSet.has(id));
    const isPagePartiallySelected = !isPageSelected && pageIds.some((id) => selectedIdSet.has(id));

    useEffect(() => {
        const currentPageIds = new Set(pageIds);

        setSelectedIds((current) => {
            const next = current.filter((id) => currentPageIds.has(id));

            return next.length === current.length ? current : next;
        });
    }, [pageIds]);

    const toggleOne = useCallback((id, checked) => {
        setSelectedIds((current) => {
            if (checked) return current.includes(id) ? current : [...current, id];

            return current.filter((selectedId) => selectedId !== id);
        });
    }, []);

    const togglePage = useCallback((checked) => {
        setSelectedIds((current) => {
            const next = new Set(current);
            pageIds.forEach((id) => checked ? next.add(id) : next.delete(id));

            return [...next];
        });
    }, [pageIds]);

    const clearSelection = useCallback(() => setSelectedIds([]), []);

    return {
        selectedIds,
        selectedCount: selectedIds.length,
        isSelected: useCallback((id) => selectedIdSet.has(id), [selectedIdSet]),
        isPageSelected,
        isPagePartiallySelected,
        toggleOne,
        togglePage,
        clearSelection,
    };
}
