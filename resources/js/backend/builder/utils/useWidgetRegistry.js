import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { filterWidgetGroupsByContext } from './widgetAvailability';
import {
    clearWidgetRegistryCache,
    getCachedWidgetGroups,
    loadWidgetGroups,
} from './widgetRegistryLoader';

export default function useWidgetRegistry(builderContext = null) {
    const mountedRef = useRef(false);
    const [widgetGroups, setWidgetGroups] = useState(() => getCachedWidgetGroups() || []);
    const [loading, setLoading] = useState(() => !getCachedWidgetGroups());
    const [error, setError] = useState(null);

    const refresh = useCallback(() => {
        setLoading(!getCachedWidgetGroups());

        return loadWidgetGroups()
            .then((groups) => {
                if (!mountedRef.current) return;
                setWidgetGroups(groups);
                setError(null);
            })
            .catch((requestError) => {
                if (!mountedRef.current) return;
                setWidgetGroups([]);
                setError(requestError);
            })
            .finally(() => {
                if (mountedRef.current) setLoading(false);
            });
    }, []);

    useEffect(() => {
        mountedRef.current = true;

        const handleBuilderBlocksRefresh = () => {
            clearWidgetRegistryCache();
            refresh();
        };

        refresh();
        window.addEventListener('backend:builder-blocks-refresh', handleBuilderBlocksRefresh);

        return () => {
            mountedRef.current = false;
            window.removeEventListener('backend:builder-blocks-refresh', handleBuilderBlocksRefresh);
        };
    }, [refresh]);

    const contextualWidgetGroups = useMemo(
        () => builderContext
            ? filterWidgetGroupsByContext(widgetGroups, builderContext)
            : widgetGroups,
        [builderContext, widgetGroups]
    );

    const widgetsByType = useMemo(() => {
        const map = new Map();

        contextualWidgetGroups.forEach((group) => {
            (group.widgets || []).forEach((widget) => {
                map.set(widget.type, widget);
            });
        });

        return map;
    }, [contextualWidgetGroups]);

    const getWidgetConfig = useCallback((type) => widgetsByType.get(type) || null, [widgetsByType]);

    return useMemo(() => ({
        error,
        getWidgetConfig,
        loading,
        widgetGroups: contextualWidgetGroups,
        widgetsByType,
    }), [error, getWidgetConfig, loading, contextualWidgetGroups, widgetsByType]);
}
