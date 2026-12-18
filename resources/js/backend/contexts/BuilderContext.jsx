import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";

import useWidgetRegistry from "@backend/builder/utils/useWidgetRegistry";
import { useSiteSetting } from "@backend/helpers/SiteSettings";

const BuilderSectionsContext = createContext(null);
const BuilderHistoryContext = createContext(null);
const BuilderDeviceContext = createContext(null);
const BuilderSelectionContext = createContext(null);
const BuilderDnDContext = createContext(null);
const BuilderStatusContext = createContext(null);
const BuilderWidgetRegistryContext = createContext(null);

const MAX_HISTORY_LENGTH = 30;

const makeBuilderId = (prefix = "id") => {
    if (typeof crypto !== "undefined" && crypto.randomUUID) {
        return `${prefix}-${crypto.randomUUID()}`;
    }
    return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000000)}`;
};

const snapshotState = (state) => JSON.parse(JSON.stringify(state));

const toWidget = (item = {}) => {
    return {
        ...item,
        id: item?.id || makeBuilderId("widget"),
        type: item?.widget_type || item?.type || "Hero",
        moduleKey: item?.moduleKey || item?.module_key || "core",
        isActive: item?.isActive !== false,
        content: item?.content || {},
        settings: item?.settings || {},
    };
};

const toColumn = (column = {}) => ({
    ...column,
    id: column.id || makeBuilderId("column"),
    width: column.width || "1fr",
    settings: column.settings || {},
    widgets: Array.isArray(column.widgets) ? column.widgets.map(toWidget) : [],
});

const toLayout = (layout = {}, columnCount = 1) => ({
    ...layout,
    columns: Number(layout.columns) || columnCount,
    width: layout.width !== undefined && layout.width !== null ? layout.width : "100%",
    gap:
        typeof layout.gap === "object"
            ? layout.gap
            : layout.gap !== undefined && layout.gap !== null
              ? Number(layout.gap) || 20
              : 20,
    align: layout.align !== undefined && layout.align !== null ? layout.align : "center",
});

export const normalizeBuilderSections = (data = []) => {
    if (!Array.isArray(data)) return [];

    return data.map((section) => {
        if (Array.isArray(section?.columns)) {
            const columns =
                section.columns.length > 0
                    ? section.columns.map(toColumn)
                    : [{ id: makeBuilderId("column"), width: "1fr", settings: {}, widgets: [] }];

            return {
                ...section,
                id: section.id || makeBuilderId("section"),
                layout: toLayout(section.layout, columns.length),
                settings: section.settings || {},
                columns,
            };
        }

        const fallbackWidget = toWidget(section);
        delete fallbackWidget._builder;
        return {
            ...section,
            id: section?.id || makeBuilderId("section"),
            page_id: section?.page_id,
            sort_order: section?.sort_order,
            layout: toLayout({}, 1),
            settings: section?.settings || {},
            columns: [
                {
                    id: makeBuilderId("column"),
                    width: "1fr",
                    settings: {},
                    widgets: [fallbackWidget],
                },
            ],
        };
    }).map((section) => {
        const metadata = section._builder;
        if (!metadata?.entity_only || !metadata.template_section) return section;

        const templateSection = metadata.overridden
            ? normalizeBuilderSections([metadata.template_section])[0]
            : snapshotState({ ...section, _builder: undefined });
        return { ...section, _builder: { ...metadata, template_section: templateSection } };
    });
};

const comparableSection = (section) => {
    const data = { ...section };
    delete data._builder;
    delete data.sort_order;
    const sortKeys = (value) => {
        if (Array.isArray(value)) return value.map(sortKeys);
        if (value && typeof value === "object") {
            return Object.fromEntries(Object.keys(value).sort().map((key) => [key, sortKeys(value[key])]));
        }
        return value;
    };

    return JSON.stringify(sortKeys(data));
};

// Compare normalized editor data so merely loading or reordering a shared section does not override it.
export const prepareBuilderSectionsForSave = (sections) => sections.map((section) => {
    const metadata = section._builder;
    if (!metadata?.entity_only || !metadata.template_section) return section;

    const [templateSection] = normalizeBuilderSections([metadata.template_section]);
    return {
        ...section,
        _builder: {
            ...metadata,
            use_template: comparableSection(section) === comparableSection(templateSection),
        },
    };
});

export const hasBuilderCustomizations = (sections, templateSectionKeys) => {
    if (!Array.isArray(templateSectionKeys)) return false;
    if (sections.length !== templateSectionKeys.length) return true;

    return prepareBuilderSectionsForSave(sections).some((section, index) => (
        section._builder?.section_key !== templateSectionKeys[index]
        || section._builder?.overridden === true
        || section._builder?.use_template !== true
    ));
};

export function BuilderProvider({ children }) {
    const widgetRegistry = useWidgetRegistry();
    const [pageId, setPageId] = useState([]);
    const [sections, setSections] = useState([]);
    const [draggedWidget, setDraggedWidget] = useState(null);
    const [activeDrag, setActiveDrag] = useState(null);
    const [selectedSection, setSelectedSection] = useState(null);
    const [selectedColumnPath, setSelectedColumnPath] = useState(null);
    const [selectedWidgetPath, setSelectedWidgetPath] = useState(null);
    const [renameTarget, setRenameTarget] = useState(null);

    const clearSelection = useCallback(() => {
        setRenameTarget(null);
        setSelectedSection(null);
        setSelectedColumnPath(null);
        setSelectedWidgetPath(null);
    }, []);

    const selectSectionSettings = useCallback((sectionId) => {
        setRenameTarget(null);
        setSelectedSection(sectionId);
        setSelectedColumnPath(null);
        setSelectedWidgetPath(null);
    }, []);

    const selectColumnSettings = useCallback(({ sectionId, columnId }) => {
        setRenameTarget(null);
        setSelectedSection(sectionId);
        setSelectedColumnPath({ sectionId, columnId });
        setSelectedWidgetPath(null);
    }, []);

    const selectWidgetSettings = useCallback(({ sectionId, columnId, widgetId }) => {
        setRenameTarget(null);
        setSelectedSection(sectionId);
        setSelectedColumnPath(null);
        setSelectedWidgetPath({ sectionId, columnId, widgetId });
    }, []);

    // History stacks
    const [undoHistory, setUndoHistory] = useState([]);
    const [redoHistory, setRedoHistory] = useState([]);
    const [deviceType, setDeviceType] = useState("desktop");
    const [settingsPanelWidth, setSettingsPanelWidth] = useState(320);
    const [isDirty, setIsDirty] = useState(false);
    const [locale, setLocale] = useState(useSiteSetting("default_language"));
    const [syncMode, setSyncMode] = useState("structure_only");

    const sectionsRef = useRef(sections);

    useEffect(() => {
        sectionsRef.current = sections;
    }, [sections]);

    // Save to localStorage with debounce and idle scheduling to keep drag/resize responsive.
    useEffect(() => {
        let idleId = null;
        const persist = () => {
            try {
                localStorage.setItem("builder_sections", JSON.stringify(sections));
            } catch (error) {
                // Ignore quota/storage errors to keep builder interactions responsive.
                console.error("Failed to persist builder sections to localStorage:", error);
            }
        };

        const timeoutId = setTimeout(() => {
            if (typeof window !== "undefined" && "requestIdleCallback" in window) {
                idleId = window.requestIdleCallback(persist, { timeout: 1200 });
                return;
            }
            persist();
        }, 180);

        return () => {
            clearTimeout(timeoutId);
            if (idleId && typeof window !== "undefined" && "cancelIdleCallback" in window) {
                window.cancelIdleCallback(idleId);
            }
        };
    }, [sections]);

    // Save history BEFORE changing state (NO debounce!)
    const saveToHistory = useCallback(() => {
        setUndoHistory((h) => [...h, snapshotState(sectionsRef.current)].slice(-MAX_HISTORY_LENGTH));
        setRedoHistory([]); // clear redo when user makes new edit
    }, []);

    const clearHistory = useCallback(() => {
        setUndoHistory([]);
        setRedoHistory([]);
    }, []);

    const updateSection = useCallback(
        (id, updates) => {
            saveToHistory();
            setSections((prev) =>
                prev.map((section) => (section.id === id ? { ...section, ...updates } : section))
            );
            setIsDirty(true);
        },
        [saveToHistory]
    );

    const undo = useCallback(() => {
        setUndoHistory((h) => {
            if (h.length === 0) return h;

            const prevState = h[h.length - 1];

            setSections((current) => {
                setRedoHistory((f) => [...f, snapshotState(current)].slice(-MAX_HISTORY_LENGTH));
                return prevState;
            });
            setIsDirty(true);

            return h.slice(0, -1);
        });
    }, []);

    const redo = useCallback(() => {
        setRedoHistory((f) => {
            if (f.length === 0) return f;

            const nextState = f[f.length - 1];

            setSections((current) => {
                setUndoHistory((h) => [...h, snapshotState(current)].slice(-MAX_HISTORY_LENGTH));
                return nextState;
            });
            setIsDirty(true);

            return f.slice(0, -1);
        });
    }, []);

    const deleteSection = useCallback(
        (id) => {
            saveToHistory();

            setSections((prev) => prev.filter((section) => section.id !== id));
            if (selectedSection === id) {
                clearSelection();
            }

            setIsDirty(true);

        },
        [clearSelection, saveToHistory, selectedSection]
    );

    const sectionsValue = useMemo(
        () => ({
            sections,
            setSections,
            updateSection,
            deleteSection,
        }),
        [sections, updateSection, deleteSection]
    );

    const historyValue = useMemo(
        () => ({
            undo,
            redo,
            undoHistory,
            redoHistory,
            clearHistory,
            saveToHistory,
        }),
        [undo, redo, undoHistory, redoHistory, clearHistory, saveToHistory]
    );

    const deviceValue = useMemo(
        () => ({
            deviceType,
            setDeviceType,
            settingsPanelWidth,
            setSettingsPanelWidth,
        }),
        [deviceType, settingsPanelWidth]
    );

    const selectionValue = useMemo(
        () => ({
            renameTarget,
            setRenameTarget,
            selectedSection,
            setSelectedSection,
            selectedColumnPath,
            setSelectedColumnPath,
            selectedWidgetPath,
            setSelectedWidgetPath,
            clearSelection,
            selectSectionSettings,
            selectColumnSettings,
            selectWidgetSettings,
        }),
        [
            renameTarget,
            selectedSection,
            selectedColumnPath,
            selectedWidgetPath,
            clearSelection,
            selectSectionSettings,
            selectColumnSettings,
            selectWidgetSettings,
        ]
    );

    const dndValue = useMemo(
        () => ({
            draggedWidget,
            setDraggedWidget,
            activeDrag,
            setActiveDrag,
        }),
        [draggedWidget, activeDrag]
    );

    const statusValue = useMemo(
        () => ({
            pageId,
            setPageId,
            isDirty,
            setIsDirty,
            locale,
            setLocale,
            syncMode,
            setSyncMode,
        }),
        [pageId, isDirty, locale, syncMode]
    );

    return (
        <BuilderSectionsContext.Provider value={sectionsValue}>
            <BuilderHistoryContext.Provider value={historyValue}>
                <BuilderDeviceContext.Provider value={deviceValue}>
                    <BuilderSelectionContext.Provider value={selectionValue}>
                        <BuilderDnDContext.Provider value={dndValue}>
                            <BuilderStatusContext.Provider value={statusValue}>
                                <BuilderWidgetRegistryContext.Provider value={widgetRegistry}>
                                    {children}
                                </BuilderWidgetRegistryContext.Provider>
                            </BuilderStatusContext.Provider>
                        </BuilderDnDContext.Provider>
                    </BuilderSelectionContext.Provider>
                </BuilderDeviceContext.Provider>
            </BuilderHistoryContext.Provider>
        </BuilderSectionsContext.Provider>
    );
}

function useRequiredContext(ctx, name) {
    const value = useContext(ctx);
    if (!value) {
        throw new Error(`${name} must be used within BuilderProvider`);
    }
    return value;
}

export function useBuilderSections() {
    return useRequiredContext(BuilderSectionsContext, "useBuilderSections");
}

export function useBuilderWidgetRegistry() {
    return useRequiredContext(BuilderWidgetRegistryContext, "useBuilderWidgetRegistry");
}

export function useBuilderHistory() {
    return useRequiredContext(BuilderHistoryContext, "useBuilderHistory");
}

export function useBuilderDevice() {
    return useRequiredContext(BuilderDeviceContext, "useBuilderDevice");
}

export function useBuilderSelection() {
    return useRequiredContext(BuilderSelectionContext, "useBuilderSelection");
}

export function useBuilderDnD() {
    return useRequiredContext(BuilderDnDContext, "useBuilderDnD");
}

export function useBuilderStatus() {
    return useRequiredContext(BuilderStatusContext, "useBuilderStatus");
}

export function useBuilder() {
    const sections = useBuilderSections();
    const history = useBuilderHistory();
    const device = useBuilderDevice();
    const selection = useBuilderSelection();
    const dnd = useBuilderDnD();
    const status = useBuilderStatus();
    return { ...sections, ...history, ...device, ...selection, ...dnd, ...status };
}
