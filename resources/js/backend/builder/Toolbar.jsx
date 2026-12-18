import { ChevronDown, ExternalLink, Eye, LogOut, Monitor, MonitorSmartphone, PanelLeft, Redo, RotateCcw, Rocket, TabletSmartphoneIcon, Undo } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import api from '@backend/api/axios';
import { useBuilderHistory, useBuilderDevice, useBuilderStatus } from '@backend/contexts/BuilderContext';
import { ROUTES } from '@backend/lib/routes';

import BuilderSyncSelect from './components/BuilderSyncSelect';
const deviceTypes = [
    { type: 'desktop', icon: <Monitor size={18} /> },
    { type: 'tablet', icon: <TabletSmartphoneIcon size={18} /> },
    { type: 'mobile', icon: <MonitorSmartphone size={18} /> }
];

export default function Toolbar({
    pageId,
    pageName,
    pages,
    locale,
    onLocaleChange,
    syncMode = 'structure_only',
    onSyncModeChange,
    onSave,
    onReset = null,
    onViewLive,
    onPreview,
    isSaving,
    builderSettings = {},
    onBuilderSettingChange,
    exitPath = ROUTES.page.list,
    showPageSelector = true,
    sourceSelector = null,
    canViewLive = true,
    previewContext = null,
    onPreviewEntityChange,
    isPreviewEntityLoading = false,
}) {
    const { undo, redo, undoHistory, redoHistory } = useBuilderHistory();
    const [ supportedLocales, setSupportedLocales ] = useState();
    const { deviceType, setDeviceType } = useBuilderDevice();
    const { isDirty } = useBuilderStatus();
    const navigate = useNavigate();
    const hasMultipleLocales = (supportedLocales?.length || 0) > 1;
    const previewValue = previewContext?.selected_value
        ?? previewContext?.selected_id
        ?? '';

    useEffect(() => {
        const controller = new AbortController();

        const fetchData = async () => {
            try {
                const res = await api.get("/languages", { signal: controller.signal });
                setSupportedLocales(res.data);
            } catch (error) {
                if (error.name === 'CanceledError' || error.code === 'ERR_CANCELED') return;
                console.error(error.message);
            }
        };

        fetchData();

        return () => controller.abort();
    }, []);


    const toggleBuilderSetting = useCallback((key) => {
        if (!onBuilderSettingChange) return;
        onBuilderSettingChange(key, !builderSettings[key]);
    }, [builderSettings, onBuilderSettingChange]);

    const handlePageChange = useCallback((e) => {
        const id = e.target.value;
        navigate(id ? `${ROUTES.page.builderEdit(id)}` : `${ROUTES.page.list}`);
    }, [navigate]);

    const handleLocaleChange = useCallback((e) => {
        if (!onLocaleChange) return;
        onLocaleChange(e.target.value);
    }, [onLocaleChange]);

    return (
        <div className="fixed w-full h-12 z-50 bg-gray-800 text-white flex items-center justify-between gap-2 overflow-x-auto whitespace-nowrap px-2 text-xs xl:text-sm 2xl:px-4 2xl:text-base border-b border-gray-700">
            {/* Left Section */}
            <div className="flex shrink-0 items-center gap-2 2xl:gap-4">
                <h1 className="text-sm font-bold 2xl:text-xl">
                    <Link to={exitPath} className="flex items-center gap-1">
                        <LogOut className="h-4 w-4 rotate-180 2xl:h-6 2xl:w-6" /> Exit
                    </Link>
                </h1>
            </div>

            {sourceSelector ? (
                <div className="flex shrink-0 items-center gap-1.5 2xl:gap-2">
                    <span>{sourceSelector.label || 'Template'}:</span>
                    <select
                        value={sourceSelector.value || ''}
                        onChange={(event) => sourceSelector.onChange?.(event.target.value)}
                        className="w-40 xl:w-48 2xl:w-56 rounded border border-[#374050] bg-[#374050] px-2 py-1 text-white 2xl:px-3"
                        title={sourceSelector.title || 'Choose template'}
                    >
                        {(sourceSelector.options || []).map((option) => (
                            <option key={option.value} value={option.value}>
                                {option.label}
                            </option>
                        ))}
                    </select>
                </div>
            ) : showPageSelector && <div className="shrink-0">
                Page:
                <select
                    value={pageId}
                    onChange={handlePageChange}
                    className="border bg-[#374050] border-[#374050] text-white rounded px-2 py-1 w-32 xl:w-40 2xl:w-50 ml-1.5 2xl:ml-2"
                    title="Choose page"
                >
                    {pages && pages.map(page => (
                        <option key={page.id} value={page.id}>
                            {page.name}
                        </option>
                    ))}
                </select>
            </div>}
            {!sourceSelector && !showPageSelector && pageName ? (
                <div className="min-w-0 max-w-40 xl:max-w-56 2xl:max-w-sm truncate font-semibold" title={pageName}>
                    {pageName}
                </div>
            ) : null}

            {previewContext ? (
                <div className="flex shrink-0 items-center gap-1.5 2xl:gap-2">
                    <span className="text-gray-300">Preview:</span>
                    {previewContext.options?.length ? (
                        <select
                            value={previewValue}
                            onChange={(event) => onPreviewEntityChange?.(event.target.value)}
                            disabled={isPreviewEntityLoading}
                            className="max-w-32 xl:max-w-40 2xl:max-w-56 rounded border border-[#374050] bg-[#374050] px-2 py-1 text-white disabled:opacity-60"
                            title="Choose a package to preview this template"
                        >
                            <option value="">Example layout</option>
                            {previewContext.options.map((option) => (
                                <option
                                    key={option.value ?? option.id}
                                    value={option.value ?? option.id}
                                >
                                    {option.label}
                                </option>
                            ))}
                        </select>
                    ) : (
                        <span
                            className="rounded bg-gray-700 px-2.5 py-1 text-gray-200"
                            title="Example content is shown because no active package exists"
                        >
                            Example package
                        </span>
                    )}
                </div>
            ) : null}

            {hasMultipleLocales && (
            <div className="flex shrink-0 items-center gap-2 2xl:gap-3">
            <div className="flex items-center gap-1.5 2xl:gap-2">
                Language:
                <div className="relative">
                <select
                    value={locale}
                    onChange={handleLocaleChange}
                    className="cursor-pointer appearance-none rounded border border-gray-700 bg-gray-700 py-1 pl-2 pr-8 text-white transition-colors hover:bg-gray-600"
                    title="Choose language"
                    aria-label="Choose language"
                >
                    {supportedLocales?.map((item) => (
                        <option key={item.code} value={item.code}>{item.code === 'en' ? 'English' : item.code === 'bn' ? 'বাংলা' : (item.label || item.code.toUpperCase())}</option>
                    ))}
                </select>
                <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2" />
                </div>
            </div>
                <BuilderSyncSelect value={syncMode} onChange={onSyncModeChange} />
            </div>
            )}

            {/* View controls, editing actions, navigation, and publishing */}
            <div className="flex shrink-0 items-center gap-1 2xl:gap-2">

                <div className="flex items-center gap-1 2xl:gap-2">
                {deviceTypes.map(device => (
                    <button
                        type="button"
                        key={device.type}
                        onClick={() => setDeviceType(device.type)}
                        className={`flex items-center gap-1 px-1.5 py-1 2xl:px-3 rounded transition-colors ${
                            deviceType === device.type
                                ? 'bg-blue-600 text-white'
                                : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                        }`}
                        title={`Switch to ${device.type.charAt(0).toUpperCase() + device.type.slice(1)}`}
                    >
                        {device.icon}

                        <span className="text-[10px] font-bold uppercase 2xl:text-xs">{device.type[0]}</span>
                    </button>
                ))}
                </div>
                <div className="w-px shrink-0 h-6 bg-gray-600 mx-1 2xl:h-8 2xl:mx-2" />
                <button
                    type="button"
                    onClick={undo}
                    disabled={undoHistory.length === 0}
                    className="p-1.5 2xl:p-2 hover:bg-gray-600 rounded-lg transition-colors"
                    title="Undo"
                >
                    <Undo className={`w-4 h-4 2xl:w-5 2xl:h-5 ${undoHistory.length > 0 ? 'text-white' : 'text-gray-400'}`} />
                </button>
                <button
                    type="button"
                    onClick={redo}
                    disabled={redoHistory.length === 0}
                    className="p-1.5 2xl:p-2 hover:bg-gray-600 rounded-lg transition-colors"
                    title="Redo"
                >
                    <Redo className={`w-4 h-4 2xl:w-5 2xl:h-5 ${redoHistory.length > 0 ? 'text-white' : 'text-gray-400'}`} />
                </button>
                {onReset ? (
                    <button
                        type="button"
                        onClick={onReset}
                        disabled={isSaving}
                        className="rounded-lg p-1.5 2xl:p-2 text-gray-200 transition-colors hover:bg-gray-600 hover:text-white disabled:opacity-50"
                        title="Reset this page to default template"
                        aria-label="Reset this page to default template"
                    >
                        <RotateCcw className="w-4 h-4 2xl:w-5 2xl:h-5" />
                    </button>
                ) : null}
                <button
                    onClick={() => toggleBuilderSetting('navigator')}
                    className={`p-1.5 2xl:p-2 rounded-lg transition-colors ${builderSettings.navigator ? 'bg-blue-600 text-white' : 'text-gray-300 hover:bg-gray-600'}`}
                    title="Toggle navigator"
                    type="button"
                >
                    <PanelLeft className="w-4 h-4 2xl:w-5 2xl:h-5" />
                </button>
                <div className="w-px shrink-0 h-6 bg-gray-600 mx-1 2xl:h-8 2xl:mx-2" />

                <button
                    type="button"
                    onClick={onPreview}
                    className="flex items-center gap-1.5 px-2 py-1.5 2xl:gap-2 2xl:px-4 2xl:py-2 text-white hover:bg-gray-600 rounded-lg transition-colors"
                    title="Preview Page"
                >
                    <Eye className="w-4 h-4 2xl:w-5 2xl:h-5" />
                    <span>Preview</span>
                </button>

                <button
                    type="button"
                    onClick={onSave}
                    disabled={isSaving || !isDirty}
                    className={`flex items-center gap-1.5 px-2 py-1.5 2xl:gap-2 2xl:px-4 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed bg-blue-600 text-white hover:bg-blue-700 ${
                        (isDirty) ? 'opacity-100 cursor-pointer' : 'opacity-50  cursor-not-allowed'
                    }`}
                >
                    <Rocket className="w-4 h-4 2xl:w-5 2xl:h-5" />
                    <span>{isSaving ? 'Publishing…' : 'Publish'}</span>
                </button>

                {canViewLive && <button
                    type="button"
                    onClick={onViewLive}
                    className="flex items-center gap-2 rounded-lg px-1.5 py-1.5 2xl:px-3 text-gray-200 transition-colors hover:bg-gray-600 hover:text-white"
                    title="Open the live page in a new tab"
                >
                    <ExternalLink className="h-4 w-4 2xl:h-5 2xl:w-5" />
                </button>}
            </div>
        </div>
    );
}
