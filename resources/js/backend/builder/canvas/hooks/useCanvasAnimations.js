import { useEffect, useRef, useState } from 'react';

export default function useCanvasAnimations(sections = []) {
    const [recentlyAddedSectionIds, setRecentlyAddedSectionIds] = useState(() => new Set());
    const [recentlyAddedColumnKeys, setRecentlyAddedColumnKeys] = useState(() => new Set());
    const prevStructureRef = useRef(null);
    const animationTimersRef = useRef([]);

    useEffect(() => {
        const currentSectionIds = new Set((sections || []).map((section) => section.id));
        const currentColumnKeys = new Set(
            (sections || []).flatMap((section) =>
                (section.columns || []).map((column) => `${section.id}:${column.id}`)
            )
        );

        if (!prevStructureRef.current) {
            prevStructureRef.current = {
                sectionIds: currentSectionIds,
                columnKeys: currentColumnKeys,
            };
            return;
        }

        const addedSectionIds = [...currentSectionIds].filter(
            (id) => !prevStructureRef.current.sectionIds.has(id)
        );

        const addedColumnKeys = [...currentColumnKeys].filter(
            (key) => !prevStructureRef.current.columnKeys.has(key)
        );

        if (addedSectionIds.length > 0) {
            setRecentlyAddedSectionIds((prev) => new Set([...prev, ...addedSectionIds]));
            const timer = setTimeout(() => {
                setRecentlyAddedSectionIds((prev) => {
                    const next = new Set(prev);
                    addedSectionIds.forEach((id) => next.delete(id));
                    return next;
                });
            }, 460);
            animationTimersRef.current.push(timer);
        }

        if (addedColumnKeys.length > 0) {
            setRecentlyAddedColumnKeys((prev) => new Set([...prev, ...addedColumnKeys]));
            const timer = setTimeout(() => {
                setRecentlyAddedColumnKeys((prev) => {
                    const next = new Set(prev);
                    addedColumnKeys.forEach((key) => next.delete(key));
                    return next;
                });
            }, 460);
            animationTimersRef.current.push(timer);
        }

        prevStructureRef.current = {
            sectionIds: currentSectionIds,
            columnKeys: currentColumnKeys,
        };
    }, [sections]);

    useEffect(() => () => {
        animationTimersRef.current.forEach((timer) => clearTimeout(timer));
        animationTimersRef.current = [];
    }, []);

    return { recentlyAddedSectionIds, recentlyAddedColumnKeys };
}
