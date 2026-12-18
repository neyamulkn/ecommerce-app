import { Blocks, ChevronDown, ChevronRight, PanelLeftClose, PanelLeftOpen, SearchAlert } from 'lucide-react';
import { useMemo, useState } from 'react';

import { useBuilder } from '@backend/contexts/BuilderContext';
import DynamicIcon from '@backend/helpers/DynamicIcon';
import { toastNotify } from '@backend/utils/toast';

import { createSection, createWidget } from './canvas/utils/builderFactory';
import useWidgetRegistry from './utils/useWidgetRegistry';

const coreGroupIds = ['section', 'basic', 'advanced'];
const tabs = [
    { id: 'all', title: 'All' },
    { id: 'section', title: 'Section' },
    { id: 'basic', title: 'Basic' },
    { id: 'advanced', title: 'Advanced' },
];

function isModuleOrAddonGroup(group) {
    return !coreGroupIds.includes(group.id);
}

function showGroupInTab(group, activeTab) {
    if (activeTab === 'all') return true;
    if (activeTab === 'section') return group.id === 'section' || isModuleOrAddonGroup(group);

    return group.id === activeTab;
}

function getGroupOrder(group) {
    if (group.id === 'section') return 1;
    if (isModuleOrAddonGroup(group)) return 2;
    if (group.id === 'basic') return 3;
    if (group.id === 'advanced') return 4;

    return 5;
}

export default function WidgetLibrary({
    builderContext = 'page',
    collapsed = false,
    darkMode = false,
    onCollapsedChange,
}) {
    const normalizedBuilderContext = String(builderContext || '').trim().toLowerCase();
    const detailsModuleId = normalizedBuilderContext.endsWith('-details')
        ? normalizedBuilderContext.slice(0, -'-details'.length)
        : '';
    const [search, setSearch] = useState('');
    const [activeTab, setActiveTab] = useState('all');
    const [openGroupIds, setOpenGroupIds] = useState(
        () => new Set(['section', detailsModuleId].filter(Boolean))
    );
    const { error, loading, widgetGroups } = useWidgetRegistry(builderContext);
    const hasSearch = search.trim().length > 0;

    const visibleGroups = useMemo(() => {
        const keyword = search.trim().toLowerCase();

        return [...widgetGroups]
            .filter((group) => showGroupInTab(group, activeTab))
            .sort((a, b) => getGroupOrder(a) - getGroupOrder(b))
            .map((group) => ({
                ...group,
                title: detailsModuleId && group.id === 'section'
                    ? 'Global Sections'
                    : detailsModuleId && group.id === detailsModuleId
                        ? `${group.title} Details`
                        : group.title,
                widgets: keyword
                    ? group.widgets.filter((widget) => widget.label.toLowerCase().includes(keyword))
                    : group.widgets,
            }))
            .filter((group) => group.widgets.length > 0);
    }, [activeTab, detailsModuleId, search, widgetGroups]);

    const toggleGroup = (groupId) => {
        setOpenGroupIds((prev) => {
            const next = new Set(prev);

            if (next.has(groupId)) {
                next.delete(groupId);
            } else {
                next.add(groupId);
            }

            return next;
        });
    };

    if (collapsed) {
        return (
            <div className={`flex h-screen w-14 flex-col items-center border-r px-2 py-3 ${darkMode ? 'border-gray-800 bg-gray-900 text-gray-100' : 'border-gray-200 bg-white text-gray-700'}`}>
                <button
                    type="button"
                    onClick={() => onCollapsedChange?.(false)}
                    className={`mb-4 rounded p-2 transition ${darkMode ? 'text-gray-300 hover:bg-gray-800 hover:text-blue-300' : 'text-gray-500 hover:bg-gray-100 hover:text-blue-600'}`}
                    title="Expand widget panel"
                >
                    <PanelLeftOpen className="h-5 w-5" />
                </button>
                <div className={`rounded p-2 ${darkMode ? 'bg-gray-800 text-blue-300' : 'bg-blue-50 text-blue-600'}`} title="Widgets">
                    <Blocks className="h-5 w-5" />
                </div>
                <div className="mt-3 [writing-mode:vertical-rl] rotate-180 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                    Widgets
                </div>
            </div>
        );
    }

    return (
        <div className={`flex h-screen w-64 flex-col overflow-hidden border-r ${darkMode ? 'border-gray-800 bg-gray-900 text-gray-100' : 'border-gray-200 bg-white'}`}>
            <div className={`sticky top-0 z-10 shrink-0 p-2 ${darkMode ? 'bg-gray-900' : 'bg-white'}`}>
                <div className={`mb-2 flex items-center justify-between border-b pb-2 ${darkMode ? 'border-gray-700' : 'border-gray-200'}`}>
                    <div className="flex items-center gap-2">
                        <Blocks className={`h-4 w-4 ${darkMode ? 'text-blue-300' : 'text-blue-600'}`} />
                        <span className={`text-sm font-semibold ${darkMode ? 'text-gray-100' : 'text-gray-800'}`}>Widgets</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => onCollapsedChange?.(true)}
                        className={`rounded p-1.5 transition ${darkMode ? 'text-gray-300 hover:bg-gray-800 hover:text-blue-300' : 'text-gray-500 hover:bg-gray-100 hover:text-blue-600'}`}
                        title="Collapse widget panel"
                    >
                        <PanelLeftClose className="h-4 w-4" />
                    </button>
                </div>
                <div className={`mb-3 grid grid-cols-4 rounded-md border p-0.5 ${darkMode ? 'border-gray-700 bg-gray-800' : 'border-gray-200 bg-gray-50'}`}>
                    {tabs.map((tab) => {
                        const isActive = activeTab === tab.id;

                        return (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setActiveTab(tab.id)}
                                disabled={loading}
                                className={`h-8 rounded text-[11px] font-semibold transition ${
                                    isActive
                                        ? darkMode
                                            ? 'bg-blue-500 text-white shadow-sm'
                                            : 'bg-white text-blue-700 shadow-sm'
                                        : darkMode
                                            ? 'text-gray-300 hover:bg-gray-700 hover:text-blue-300'
                                            : 'text-gray-500 hover:bg-white hover:text-blue-600'
                                } ${loading ? 'cursor-not-allowed opacity-60' : ''}`}
                                title={`Show ${tab.title} widgets`}
                            >
                                {tab.title}
                            </button>
                        );
                    })}
                </div>
                <div>
                    <input
                        type="search"
                        placeholder="Search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        disabled={loading}
                        title="Search widgets"
                        className={`w-full rounded-md border px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-60 ${darkMode ? 'border-gray-700 bg-gray-800 text-gray-100 placeholder:text-gray-500' : 'border-gray-300 bg-white text-gray-700'}`}
                    />
                </div>
            </div>
            <div className="flex-1 overflow-y-auto p-2 pt-0 scrollbar-hide" aria-busy={loading}>
                {loading ? (
                    <WidgetLibrarySkeleton darkMode={darkMode} />
                ) : error ? (
                    <div className="flex flex-col items-center justify-center space-y-3 py-8">
                        <div className={`rounded-full p-3 ${darkMode ? 'bg-gray-800 text-gray-300' : 'bg-gray-100 text-gray-500'}`}><SearchAlert className="h-5 w-5" /></div>
                        <div className="text-center">
                            <h3 className={`text-sm font-semibold ${darkMode ? 'text-gray-100' : 'text-gray-800'}`}>Widgets failed to load</h3>
                            <p className={`text-xs ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>Please refresh and try again.</p>
                        </div>
                    </div>
                ) : visibleGroups.length > 0 ? (
                    visibleGroups.map((group) => {
                        const showGroupHeader = activeTab === 'all' || activeTab === 'section';
                        const isOpen = hasSearch || !showGroupHeader || openGroupIds.has(group.id);
 
                        return (
                        <section key={group.id} className={`mb-3 ${showGroupHeader ? `rounded border ${darkMode ? 'border-gray-800' : 'border-gray-200'}` : ''}`}>
                            {showGroupHeader && (
                                <button
                                    type="button"
                                    onClick={() => toggleGroup(group.id)}
                                    className={`flex w-full items-center justify-between px-2 py-2 text-left text-sm font-semibold transition ${darkMode ? 'text-gray-200 hover:bg-gray-800' : 'text-gray-700 hover:bg-gray-50'}`}
                                    title={isOpen ? `Collapse ${group.title}` : `Expand ${group.title}`}
                                >
                                    <span className="truncate">{group.title}</span>
                                    <span className="ml-2 flex shrink-0 items-center gap-1 text-[11px] font-medium text-gray-400">
                                        {group.widgets.length}
                                        {isOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                                    </span>
                                </button>
                            )}

                            {isOpen && (
                                <div className={`grid grid-cols-2 gap-2 ${showGroupHeader ? 'px-2 pb-2' : ''}`}>
                                    {group.widgets.map((widget) => (
                                        <Widget key={`${group.id}-${widget.type}`} widget={widget} darkMode={darkMode} />
                                    ))}
                                </div>
                            )}
                        </section>
                        );
                    })
                ) : (
                    <div className="flex flex-col items-center justify-center space-y-3 py-8">
                        <div className={`rounded-full p-3 ${darkMode ? 'bg-gray-800 text-gray-300' : 'bg-gray-100 text-gray-500'}`}><SearchAlert className="h-5 w-5" /></div>
                        <div className="text-center">
                            <h3 className={`text-sm font-semibold ${darkMode ? 'text-gray-100' : 'text-gray-800'}`}>Widgets not found</h3>
                            <p className={`text-xs ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>Try a different keyword.</p>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

function WidgetLibrarySkeleton({ darkMode = false }) {
    const pulseClass = darkMode ? 'bg-gray-800' : 'bg-gray-100';
    const borderClass = darkMode ? 'border-gray-800' : 'border-gray-200';

    return (
        <div className="space-y-3" role="status" aria-label="Loading widgets">
            {Array.from({ length: 4 }).map((_, sectionIndex) => (
                <div key={sectionIndex} className={`rounded border p-2 ${borderClass}`}>
                    <div className={`mb-2 h-4 w-2/3 animate-pulse rounded ${pulseClass}`} />
                    <div className="grid grid-cols-2 gap-2">
                        {Array.from({ length: 4 }).map((__, widgetIndex) => (
                            <div key={widgetIndex} className={`h-20.5 animate-pulse rounded-md ${pulseClass}`} />
                        ))}
                    </div>
                </div>
            ))}
        </div>
    );
}

// Small component representing a Widget item (draggable source)
function Widget({ widget, darkMode = false }) {
    const { setSections, setDraggedWidget, setActiveDrag, saveToHistory, setIsDirty } = useBuilder();

    //when drag start set drag widget id for dropable section
    const handleWidgetDragStart = (e, widget) => {
        setDraggedWidget(widget);
        e.dataTransfer.effectAllowed = 'copy';
        e.dataTransfer.setData('application/json', JSON.stringify(widget));
        setActiveDrag(true);
    };

    //when click to widget add widget quickly
    const clickToAddWidget = (widget) => {
        saveToHistory();

        setSections((prev) => {
            const nextWidget = createWidget(widget);

            if (!Array.isArray(prev) || prev.length === 0) {
                const section = createSection();
                return [{
                    ...section,
                    columns: [{ ...section.columns[0], widgets: [nextWidget] }],
                }];
            }

            const editableSectionIndex = prev.findIndex(
                (section) => section?._builder?.read_only !== true
            );

            if (editableSectionIndex < 0) {
                const section = createSection();
                return [
                    ...prev,
                    {
                        ...section,
                        columns: [{ ...section.columns[0], widgets: [nextWidget] }],
                    },
                ];
            }

            const next = prev.map((section, sectionIndex) => {
                if (sectionIndex !== editableSectionIndex) return section;
                const columns = Array.isArray(section.columns) && section.columns.length > 0
                    ? section.columns.map((column, columnIndex) => {
                        if (columnIndex !== 0) return column;
                        return {
                            ...column,
                            widgets: [...(column.widgets || []), nextWidget],
                        };
                    })
                    : [{ ...createSection().columns[0], widgets: [nextWidget] }];

                return {
                    ...section,
                    columns,
                    layout: { ...(section.layout || {}), columns: columns.length },
                };
            });

            return next;
        });

        setIsDirty(true);
        toastNotify.success('Widget added');
    };
    return (
        <div className="touch-none">
            <button
                type="button"
                className={`group relative flex h-20.5 w-full flex-col items-center justify-center rounded-md border text-center transition ${darkMode ? 'border-gray-700 bg-gray-800 hover:border-red-500' : 'border-[#e1e3e8] bg-[#f1f2f6] hover:border-red-400'}`}
                key={widget.type}
                draggable
                onClick={() => clickToAddWidget(widget)}
                onDragStart={(e) => handleWidgetDragStart(e, widget)}
                onDragEnd={() => {
                    setActiveDrag(false);
                    setDraggedWidget(null);
                }}
            >
                <DynamicIcon name={widget.icon} className={`h-5 w-5 group-hover:text-red-400 ${darkMode ? 'text-gray-300' : 'text-gray-500'}`} />
                <span className={`mt-1 text-xs group-hover:text-red-400 ${darkMode ? 'text-gray-200' : 'text-gray-700'}`}>{widget.label}</span>
            </button>
        </div>
    );
}
