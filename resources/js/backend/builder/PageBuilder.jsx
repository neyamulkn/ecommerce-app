import { GripVertical, Plus, Settings, Settings2, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';

import Canvas from '@backend/builder/Canvas';
import BuilderNavigator from '@backend/builder/navigator/BuilderNavigator';
import BuilderPreviewFrame from '@backend/builder/preview/BuilderPreviewFrame';
import SettingsPanel from '@backend/builder/SettingsPanel';
import Toolbar from '@backend/builder/Toolbar';
import WidgetLibrary from '@backend/builder/WidgetLibrary';
import { BuilderProvider, useBuilder  } from '@backend/contexts/BuilderContext';
import { hasBuilderCustomizations, normalizeBuilderSections, prepareBuilderSectionsForSave } from '@backend/contexts/BuilderContext';
import { ConfirmAlertModal, useConfirmAlertModalHook } from '@backend/modal/ConfirmAlertModal';
import pageBuilderService from '@backend/services/pageBuilderService';
import { toastNotify } from "@backend/utils/toast";

import { FrontendSettingsProvider } from '@frontend/context/FrontendSettingsContext';

const CANVAS_SKELETON_SECTIONS = [
    { columns: ['100%'], widgets: [2] },
    { columns: ['50%', '50%'], widgets: [2, 1] },
    { columns: ['33.33%', '33.33%', '33.33%'], widgets: [1, 2, 1] },
];

function PageBuilderContent({
    builderContext = 'page',
    builderService = pageBuilderService,
    exitPath = '/admin/pages',
    onPreviewSourceChange,
    showPageSelector = true,
    showPreviewSelector = true,
    sourceSelector = null,
    sourceId: configuredSourceId,
}) {
    const {
        clearHistory,
        clearSelection,
        setPageId,
        sections,
        setSections,
        selectedSection,
        selectedColumnPath,
        selectedWidgetPath,
        isDirty,
        setIsDirty,
        locale,
        setLocale,
        syncMode,
        setSyncMode,
        deviceType,
        setDeviceType,
        selectSectionSettings,
    } = useBuilder();
    const [pages, setPages] = useState([]);
    const [templateSectionKeys, setTemplateSectionKeys] = useState(null);
    const confirmModal = useConfirmAlertModalHook();
    const [page, setPage] = useState();
    const [entity, setEntity] = useState(null);
    const [previewContext, setPreviewContext] = useState(null);
    const [isPreviewEntityLoading, setIsPreviewEntityLoading] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [showPreview, setShowPreview] = useState(false);
    const [loading, setLoading] = useState(true);
    const [builderSettings, setBuilderSettings] = useState(() => ({
        darkMode: false,
        navigator: false,
        navigatorPinned: false,
        navigatorWidth: 288,
        widgetPanelCollapsed: false,
    }));
    const [collapsedSectionIds, setCollapsedSectionIds] = useState(() => new Set());
    const [collapsedColumnKeys, setCollapsedColumnKeys] = useState(() => new Set());
    const saveInFlightRef = useRef(false);
    const sectionChangeSequenceRef = useRef(0);
    const { id: routeId } = useParams();
    const pageId = configuredSourceId ?? routeId;
    const canResetToMain = useMemo(() => (
        !loading && Boolean(builderService?.reset)
        && hasBuilderCustomizations(sections, templateSectionKeys)
    ), [builderService, loading, sections, templateSectionKeys]);
    const hasSettingsSelection = useMemo(() => (
        selectedSection !== null ||
        selectedColumnPath !== null ||
        selectedWidgetPath !== null
    ), [selectedColumnPath, selectedSection, selectedWidgetPath]);

    useEffect(() => {
        sectionChangeSequenceRef.current += 1;
    }, [sections]);

    useEffect(() => {
        if (!pageId) return;
        const controller = new AbortController();

        setPageId(pageId);
        clearSelection();
        setSections([]); // Reset sections on locale change
        setEntity(null);
        setPreviewContext(null);
        setLoading(true);

        builderService.edit(pageId, { locale, signal: controller.signal })
        .then(res => {
            setPage(res.data.page);
            setPages(res.data.pages);
            setEntity(res.data.entity || null);
            setPreviewContext(res.data.preview || null);
            setSections(normalizeBuilderSections(res.data.sections));
            setTemplateSectionKeys(res.data.template_section_keys ?? null);
            clearHistory();
            setIsDirty(false);
        })
        .catch(err => {
            if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
            console.error(err.message);
            toastNotify.error('Failed to load page builder data.');
        })
        .finally(() => {
            if (!controller.signal.aborted) {
                setLoading(false);
            }
        });

        return () => controller.abort();
    }, [builderService, clearHistory, clearSelection, locale, pageId, setIsDirty, setPageId, setSections]);

    const handlePreviewEntityChange = useCallback(async (previewEntityId) => {
        if (!pageId || !previewEntityId) return;

        setIsPreviewEntityLoading(true);
        try {
            const response = await builderService.edit(pageId, {
                locale,
                previewEntityId,
            });

            setEntity(response.data.entity || null);
            setPreviewContext(response.data.preview || null);
        } catch (error) {
            console.error(error.message);
            toastNotify.error('Unable to change the preview package.');
        } finally {
            setIsPreviewEntityLoading(false);
        }
    }, [builderService, locale, pageId]);

    const performSave = useCallback(async ({ silent = false } = {}) => {
        if (saveInFlightRef.current || !pageId) return null;

        const requestSequence = sectionChangeSequenceRef.current;
        saveInFlightRef.current = true;
        setIsSaving(true);
        try {
            const response = await builderService.save(pageId, {
                page_id: pageId,
                locale,
                sync_mode: syncMode,
                sections: prepareBuilderSectionsForSave(sections),
                template_section_keys: templateSectionKeys,
            });

            const result = response.data?.data;
            if (!result) throw new Error('Save returned no data.');

            if (requestSequence === sectionChangeSequenceRef.current) {
                if (Array.isArray(result.sections)) {
                    setSections(normalizeBuilderSections(result.sections));
                }
                setTemplateSectionKeys(result.template_section_keys ?? null);
                setIsDirty(false);
            }

            if (!silent) {
                toastNotify.success(response.data.message || 'Page saved successfully.');
            }
            return result;
        } catch (error) {
            console.error('Error saving page:', error);
            const message = error.response?.data?.message || 'Failed to save page.';
            toastNotify.error(message);
            return null;
        } finally {
            saveInFlightRef.current = false;
            setIsSaving(false);
        }
    }, [
        builderService,
        locale,
        pageId,
        sections,
        setIsDirty,
        setSections,
        syncMode,
        templateSectionKeys,
    ]);

    const handleSave = useCallback(async () => {
        if (!pageId) return;
        await performSave();
    }, [pageId, performSave]);

    // Details builders that keep per-package overrides expose `reset` to drop them again.
    const handleReset = useCallback(async () => {
        if (!pageId || !builderService.reset || saveInFlightRef.current) return;
        const confirmed = await confirmModal.configAlertModal({
            title: 'Reset entire page to default?',
            message: 'This removes all custom sections, edits, hidden sections and custom order from this page, and restores the main template for the selected language.',
            confirmText: 'Reset to default',
        });
        confirmModal.handleAlertClose();
        if (!confirmed || saveInFlightRef.current) return;

        saveInFlightRef.current = true;
        setIsSaving(true);
        try {
            const response = await builderService.reset(pageId, { locale });

            setSections(normalizeBuilderSections(response.data?.data?.sections || []));
            setTemplateSectionKeys(response.data?.data?.template_section_keys ?? null);
            clearSelection();
            clearHistory();
            setIsDirty(false);
            toastNotify.success('This page now follows the main template.');
        } catch (error) {
            console.error(error.message);
            toastNotify.error('Unable to reset this package.');
        } finally {
            saveInFlightRef.current = false;
            setIsSaving(false);
        }
    }, [builderService, clearHistory, clearSelection, confirmModal, locale, pageId, setIsDirty, setSections]);

    const handleLocaleChange = useCallback(async (nextLocale) => {
        if (!nextLocale || nextLocale === locale) return;

        if (isDirty) {
            const saved = await performSave({ silent: true });
            if (!saved) return;
        }

        setLocale(nextLocale);
    }, [isDirty, locale, performSave, setLocale]);

    const handlePreviewSelectionChange = useCallback(async (previewSource) => {
        if (!onPreviewSourceChange) {
            await handlePreviewEntityChange(previewSource);
            return;
        }

        if (isDirty) {
            const saved = await performSave({ silent: true });
            if (!saved) return;
        }

        onPreviewSourceChange(previewSource);
    }, [
        handlePreviewEntityChange,
        isDirty,
        onPreviewSourceChange,
        performSave,
    ]);

    useEffect(() => {
        const warnBeforeUnload = (event) => {
            if (!isDirty) return;
            event.preventDefault();
            event.returnValue = '';
        };

        window.addEventListener('beforeunload', warnBeforeUnload);
        return () => window.removeEventListener('beforeunload', warnBeforeUnload);
    }, [isDirty]);

    const handlePreview = useCallback(() => {
        setShowPreview((value) => !value);
    }, []);

    const handleBuilderSettingChange = useCallback((key, value) => {
        setBuilderSettings((prev) => ({ ...prev, [key]: value }));
    }, []);

    const handleToggleSectionCollapse = useCallback((sectionId) => {
        setCollapsedSectionIds((prev) => {
            const next = new Set(prev);
            if (next.has(sectionId)) {
                next.delete(sectionId);
            } else {
                next.add(sectionId);
            }
            return next;
        });
    }, []);

    const handleCollapseAll = useCallback(() => {
        setCollapsedSectionIds(new Set(sections.map((section) => section.id)));
        setCollapsedColumnKeys(new Set(sections.flatMap((section) => (
            (section.columns || []).map((column) => `${section.id}:${column.id}`)
        ))));
    }, [sections]);

    const handleExpandAll = useCallback(() => {
        setCollapsedSectionIds(new Set());
        setCollapsedColumnKeys(new Set());
    }, []);

    const handleToggleColumnCollapse = useCallback((sectionId, columnId) => {
        const key = `${sectionId}:${columnId}`;
        setCollapsedColumnKeys((prev) => {
            const next = new Set(prev);
            if (next.has(key)) {
                next.delete(key);
            } else {
                next.add(key);
            }
            return next;
        });
    }, []);

    const livePath = useMemo(() => (
        page?.live_url
        || (page?.slug ? `/${encodeURIComponent(locale)}/${encodeURIComponent(page.slug)}` : null)
    ), [locale, page?.live_url, page?.slug]);

    const handleViewLive = useCallback(() => {
        if (!livePath) return;

        window.open(livePath, '_blank', 'noopener,noreferrer');
    }, [livePath]);

    if (showPreview) {
        return (
            <BuilderPreviewFrame
                entity={entity}
                sections={sections}
                page={page}
                locale={locale}
                deviceType={deviceType}
                onDeviceTypeChange={setDeviceType}
                onClose={() => setShowPreview(false)}
                onSectionSelect={selectSectionSettings}
            />
        );
    }

    return (
    <div className={`fixed inset-0 h-screen w-full overflow-hidden ${builderSettings.darkMode ? 'bg-[#111827] text-gray-100' : 'bg-[#f2f5fa]'}`}>
        <ConfirmAlertModal
            alertModalContent={confirmModal.alertModalContent}
            handleAlertConfirm={confirmModal.handleAlertConfirm}
            handleAlertClose={confirmModal.handleAlertClose}
        />
        <Toolbar
        pages={pages}
        pageId={pageId}
        pageName={page?.name}
        locale={locale}
        onLocaleChange={handleLocaleChange}
        syncMode={syncMode}
        onSyncModeChange={setSyncMode}
        onSave={handleSave}
        onReset={canResetToMain ? handleReset : null}
        onViewLive={handleViewLive}
        onPreview={handlePreview}
        isSaving={isSaving}
        builderSettings={builderSettings}
        onBuilderSettingChange={handleBuilderSettingChange}
        exitPath={exitPath}
        showPageSelector={showPageSelector}
        sourceSelector={sourceSelector}
        canViewLive={Boolean(page?.live_url || page?.slug)}
        previewContext={showPreviewSelector ? previewContext : null}
        onPreviewEntityChange={handlePreviewSelectionChange}
        isPreviewEntityLoading={isPreviewEntityLoading}
        />

        {builderSettings.darkMode && (
            <style>
                {`
                .builder-dark-sidebar input,
                .builder-dark-sidebar select,
                .builder-dark-sidebar textarea {
                    background: #111827 !important;
                    color: #e5e7eb !important;
                    border-color: #374151 !important;
                }
                .builder-dark-sidebar .bg-white { background-color: #111827 !important; }
                .builder-dark-sidebar .bg-gray-100,
                .builder-dark-sidebar .bg-gray-50 { background-color: #1f2937 !important; }
                .builder-dark-sidebar .text-gray-900,
                .builder-dark-sidebar .text-gray-800,
                .builder-dark-sidebar .text-gray-700,
                .builder-dark-sidebar .text-gray-600 { color: #e5e7eb !important; }
                .builder-dark-sidebar .text-gray-500,
                .builder-dark-sidebar .text-gray-400 { color: #9ca3af !important; }
                .builder-dark-sidebar .border-gray-200,
                .builder-dark-sidebar .border-gray-300 { border-color: #374151 !important; }
                `}
            </style>
        )}

        {builderSettings.navigator && !builderSettings.navigatorPinned && (
            <BuilderNavigator
                collapsedColumnKeys={collapsedColumnKeys}
                collapsedSectionIds={collapsedSectionIds}
                darkMode={builderSettings.darkMode}
                isPinned={false}
                width={builderSettings.navigatorWidth}
                onWidthChange={(value) => handleBuilderSettingChange('navigatorWidth', value)}
                onCollapseAll={handleCollapseAll}
                onExpandAll={handleExpandAll}
                onClose={() => handleBuilderSettingChange('navigator', false)}
                onPinnedChange={(value) => handleBuilderSettingChange('navigatorPinned', value)}
                onToggleColumnCollapse={handleToggleColumnCollapse}
                onToggleSectionCollapse={handleToggleSectionCollapse}
            />
        )}

        <div className="relative flex h-screen overflow-hidden overflow-x-auto pt-18">
            {builderSettings.navigator && builderSettings.navigatorPinned && (
                <BuilderNavigator
                    collapsedColumnKeys={collapsedColumnKeys}
                    collapsedSectionIds={collapsedSectionIds}
                    darkMode={builderSettings.darkMode}
                    isPinned={true}
                    width={builderSettings.navigatorWidth}
                    onWidthChange={(value) => handleBuilderSettingChange('navigatorWidth', value)}
                    onCollapseAll={handleCollapseAll}
                    onExpandAll={handleExpandAll}
                    onClose={() => handleBuilderSettingChange('navigator', false)}
                    onPinnedChange={(value) => handleBuilderSettingChange('navigatorPinned', value)}
                    onToggleColumnCollapse={handleToggleColumnCollapse}
                    onToggleSectionCollapse={handleToggleSectionCollapse}
                />
            )}

            {/* LEFT SIDEBAR */}
            <div className={`builder-dark-sidebar sticky top-0 h-full scrollbar-hide pb-15 ${builderSettings.darkMode ? 'bg-gray-900 text-gray-100 border-r border-gray-800' : 'bg-background'}`} >
                <WidgetLibrary
                    builderContext={builderContext}
                    collapsed={builderSettings.widgetPanelCollapsed}
                    darkMode={builderSettings.darkMode}
                    onCollapsedChange={(value) => handleBuilderSettingChange('widgetPanelCollapsed', value)}
                />
            </div>

            {/* MIDDLE CANVAS */}
            <div
                data-builder-canvas-scroll
                className={`relative isolate h-full flex-1 overflow-y-auto overscroll-contain scroll-pt-8 scrollbar-hide pb-15 px-2 ${builderSettings.darkMode ? 'bg-gray-950/80' : 'bg-muted/40'}`}
            >
                {loading ? <CanvasSkeleton darkMode={builderSettings.darkMode} /> : <Canvas entity={entity} />}
            </div>

            {/* RIGHT SIDEBAR */}
            {hasSettingsSelection && (
            <div className={`builder-dark-sidebar fixed z-60 right-0 top-12 bottom-0 shadow-md ${builderSettings.darkMode ? 'bg-gray-900 text-gray-100 border-l border-gray-800' : 'bg-background'}`} >
            <SettingsPanel darkMode={builderSettings.darkMode} />
            </div>
            )}
        </div>
    </div>
    )
}

function CanvasSkeleton({ darkMode = false }) {
    const canvasClass = darkMode
        ? 'border-gray-800 bg-gray-950 text-gray-500'
        : 'border-gray-300 text-gray-400';
    const sectionClass = darkMode ? 'border-gray-800 bg-gray-900' : 'border-gray-200 bg-white';
    const sectionToolbarClass = darkMode ? 'border-gray-800 bg-gray-900' : 'border-gray-200 bg-white';
    const columnClass = darkMode ? 'border-gray-700 bg-gray-900/80' : 'border-gray-400 bg-white';
    const columnToolbarClass = darkMode ? 'border-gray-800 bg-gray-900' : 'border-gray-200 bg-white';
    const bodyClass = darkMode ? 'bg-gray-950' : 'bg-white';
    const pulseClass = darkMode ? 'bg-gray-800' : 'bg-gray-100';
    const lineClass = darkMode ? 'bg-gray-700' : 'bg-gray-200';
    const iconClass = darkMode ? 'text-gray-700' : 'text-gray-300';

    return (
        <div
            className={`relative flex min-h-[88vh] items-start justify-center rounded-lg border-2 border-dashed p-[15px_10px] ${canvasClass}`}
            role="status"
            aria-label="Loading page builder canvas"
        >
            <div className="w-full space-y-4">
                {CANVAS_SKELETON_SECTIONS.map((section, sectionIndex) => (
                    <div key={sectionIndex} className={`overflow-hidden rounded border ${sectionClass}`}>
                        <div className={`flex items-center justify-between rounded-t border-b px-2 py-1 ${sectionToolbarClass}`}>
                            <div className="flex items-center gap-2">
                                <GripVertical className={`h-4 w-4 ${iconClass}`} />
                                <Settings className={`h-4 w-4 ${iconClass}`} />
                                <Plus className={`h-4 w-4 ${iconClass}`} />
                            </div>
                            <Trash2 className={`h-4 w-4 ${iconClass}`} />
                        </div>

                        <div className={`relative flex flex-wrap items-start gap-3 p-2 ${bodyClass}`}>
                            {section.columns.map((widthLabel, columnIndex) => (
                                <div
                                    key={columnIndex}
                                    className={`relative rounded border border-dashed ${columnClass}`}
                                    style={{ width: `calc(${widthLabel} - ${section.columns.length > 1 ? 8 : 0}px)` }}
                                >
                                    <div className={`flex items-center justify-between border-b px-2 py-1 ${columnToolbarClass}`}>
                                        <div className="flex items-center">
                                            <GripVertical className={`h-4 w-4 ${iconClass}`} />
                                            <Settings2 className={`h-4 w-4 ${iconClass}`} />
                                        </div>
                                        <span className={`text-[11px] ${darkMode ? 'text-gray-600' : 'text-gray-400'}`}>{widthLabel}</span>
                                        <Trash2 className={`h-4 w-4 ${iconClass}`} />
                                    </div>

                                    <div className="min-h-30 space-y-2 overflow-hidden p-2">
                                        {Array.from({ length: section.widgets[columnIndex] }).map((_, widgetIndex) => (
                                            <div key={widgetIndex} className="relative mb-2 overflow-hidden">
                                                <div className={`absolute left-0 top-0 z-10 flex items-center gap-1 rounded-br px-1 py-0.5 shadow ${darkMode ? 'bg-gray-900' : 'bg-white'}`}>
                                                    <GripVertical className={`h-3.5 w-3.5 ${iconClass}`} />
                                                    <div className={`h-3 w-14 animate-pulse rounded ${lineClass}`} />
                                                    <Settings2 className={`h-3.5 w-3.5 ${iconClass}`} />
                                                </div>
                                                <div className={`rounded border p-3 pt-8 ${darkMode ? 'border-gray-800 bg-gray-900/70' : 'border-gray-100 bg-white'}`}>
                                                    <div className={`mb-2 h-4 w-1/3 animate-pulse rounded ${lineClass}`} />
                                                    <div className={`mb-2 h-10 animate-pulse rounded ${pulseClass}`} />
                                                    <div className="flex gap-2">
                                                        <div className={`h-3 w-1/2 animate-pulse rounded ${lineClass}`} />
                                                        <div className={`h-3 w-1/4 animate-pulse rounded ${lineClass}`} />
                                                    </div>
                                                </div>
                                            </div>
                                        ))}

                                        {section.widgets[columnIndex] === 0 && (
                                            <div className={`rounded border border-dashed py-15 text-center text-xs ${darkMode ? 'border-gray-800 text-gray-600' : 'border-gray-200 text-gray-400'}`}>
                                                Drop widgets here
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                ))}

                <div className="mb-3 flex justify-center">
                    <div className="inline-flex items-center gap-1 rounded bg-blue-600/70 px-3 py-1.5 text-xs font-medium text-white">
                        <Plus className="h-4 w-4" />
                        <span>Add New Section</span>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default function PageBuilder(props) {
    return (
        <BuilderProvider>
            <FrontendSettingsProvider>
                <PageBuilderContent {...props} />
            </FrontendSettingsProvider>
        </BuilderProvider>
    );
}
