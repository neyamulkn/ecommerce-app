import { Suspense, useEffect, useState } from 'react';

import { getBuilderSectionAnchorId } from '@/shared/builderSectionAnchors';

import {
    buildGapAdjustedWidths,
    resolveLayoutColumnWidths,
} from '@backend/builder/canvas/utils/layoutWidths';
import { resolveResponsiveValue } from '@backend/builder/canvas/utils/responsiveValue';
import {
    getSectionWidthStyles,
    resolveSectionContentWidth,
    resolveSectionWidthMode,
    splitSectionSettings,
} from '@backend/builder/canvas/utils/sectionSurface';
import { isBuilderNodeHidden } from '@backend/builder/utils/builderNodeActions';
import CustomCss from '@backend/builder/widgets/helpers/CustomCss';
import { generateInlineStyle } from '@backend/builder/widgets/helpers/useInlineStyle';

import LoadingSkeleton from '@frontend/components/LoadingSkeleton';
import { resolveSectionComponent } from '@frontend/widgets/sectionImport';

import SectionRenderBoundary from './SectionRenderBoundary';

const getViewportDeviceType = () => {
    if (typeof window === 'undefined') return 'desktop';
    if (window.innerWidth < 768) return 'mobile';
    if (window.innerWidth < 1024) return 'tablet';
    return 'desktop';
};

function usePageDeviceType(deviceType) {
    const hasExplicitDevice = ['desktop', 'tablet', 'mobile'].includes(deviceType);
    const [viewportDevice, setViewportDevice] = useState(getViewportDeviceType);

    useEffect(() => {
        if (hasExplicitDevice) return undefined;

        let frameId = null;
        const updateDevice = () => {
            if (frameId !== null) window.cancelAnimationFrame(frameId);
            frameId = window.requestAnimationFrame(() => {
                frameId = null;
                setViewportDevice(getViewportDeviceType());
            });
        };

        window.addEventListener('resize', updateDevice);
        updateDevice();

        return () => {
            window.removeEventListener('resize', updateDevice);
            if (frameId !== null) window.cancelAnimationFrame(frameId);
        };
    }, [hasExplicitDevice]);

    return hasExplicitDevice ? deviceType : viewportDevice;
}

function WidgetRenderer({ widget, deviceType, contextData }) {
    if (!widget || isBuilderNodeHidden(widget)) return null;

    const Component = resolveSectionComponent(widget.type || widget.widget_type);
    if (!Component) return null;

    return (
        <Suspense fallback={<LoadingSkeleton />}>
            <CustomCss sectionId={`widget-${widget.id}`} settings={widget.settings || {}} deviceType={deviceType} className="min-w-0 max-w-full">
                <Component
                    data={widget.content || {}}
                    settings={widget.settings || {}}
                    deviceType={deviceType}
                    builderContext={contextData}
                    entity={contextData?.entity}
                />
            </CustomCss>
        </Suspense>
    );
}

function LayoutRenderer({ section, deviceType, contextData }) {
    const content = section.content || {};
    const layout = section.layout || content.layout || {};
    const columns = (Array.isArray(section.columns)
        ? section.columns
        : (Array.isArray(content.columns) ? content.columns : [])).filter((column) => !isBuilderNodeHidden(column));
    const gap = resolveResponsiveValue(layout.gap, deviceType, 20);
    const configuredWidth = resolveResponsiveValue(layout.width, deviceType, '100%');
    const width = resolveSectionContentWidth(layout, configuredWidth);
    const align = resolveResponsiveValue(layout.align, deviceType, 'center');
    const resolvedColumnWidths = columns.map((column) => (
        resolveResponsiveValue(column.width, deviceType, '100%') || '100%'
    ));
    const displayColumnWidths = resolveLayoutColumnWidths(resolvedColumnWidths);
    const gapPixels = Math.max(0, Number.parseFloat(gap) || 0);
    const adjustedColumnWidths = buildGapAdjustedWidths(displayColumnWidths, gapPixels);
    const sectionWidthMode = resolveSectionWidthMode(layout);
    const { spacingSettings, surfaceSettings } = splitSectionSettings(section.settings);
    const widthStyles = getSectionWidthStyles({
        mode: sectionWidthMode,
        width,
        align,
    });
    const sectionSpacingStyle = generateInlineStyle(spacingSettings, deviceType);

    return (
        <div style={sectionSpacingStyle}>
            <div style={widthStyles.surface}>
                <CustomCss sectionId={section.id} settings={surfaceSettings} deviceType={deviceType}>
                    <div
                        style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            alignItems: 'flex-start',
                            gap: typeof gap === 'number' ? `${gap}px` : gap,
                            ...widthStyles.content,
                        }}
                    >
                        {columns.map((column, columnIndex) => {
                            const columnSettings = column.settings || {};
                            const verticalAlign = resolveResponsiveValue(columnSettings.verticalAlign, deviceType, 'start');
                            const horizontalAlign = resolveResponsiveValue(columnSettings.horizontalAlign, deviceType, 'stretch');
                            const widgetDirection = resolveResponsiveValue(columnSettings.widgetDirection, deviceType, 'column');
                            const widgetGap = resolveResponsiveValue(columnSettings.widgetGap, deviceType, 0);
                            const minHeight = Math.max(
                                0,
                                Number.parseFloat(resolveResponsiveValue(columnSettings.minHeight, deviceType, 0)) || 0
                            );
                            const justifyContent = verticalAlign === 'center'
                                ? 'center'
                                : verticalAlign === 'end'
                                    ? 'flex-end'
                                    : 'flex-start';
                            const horizontalPosition = horizontalAlign === 'center'
                                ? 'center'
                                : horizontalAlign === 'end'
                                    ? 'flex-end'
                                    : 'flex-start';
                            const columnCrossAxisPosition = horizontalAlign === 'stretch'
                                ? 'stretch'
                                : horizontalPosition;

                            return (
                                <div
                                    key={column.id || `${section.id}-column-${columnIndex}`}
                                    style={{
                                        flex: '0 0 auto',
                                        order: resolveResponsiveValue(columnSettings.order, deviceType, 'default') === 'first' ? -1 : undefined,
                                        width: adjustedColumnWidths[columnIndex] || displayColumnWidths[columnIndex] || '100%',
                                        minWidth: 0,
                                        maxWidth: '100%',
                                        boxSizing: 'border-box',
                                    }}
                                >
                                    <CustomCss
                                        sectionId={`${section.id}-column-${column.id || columnIndex}`}
                                        settings={columnSettings}
                                        deviceType={deviceType}
                                    >
                                        <div
                                            style={{
                                                display: 'flex',
                                                flexDirection: widgetDirection,
                                                justifyContent: widgetDirection === 'row' ? horizontalPosition : justifyContent,
                                                alignItems: widgetDirection === 'row' ? justifyContent : columnCrossAxisPosition,
                                                flexWrap: widgetDirection === 'row' ? 'wrap' : 'nowrap',
                                                gap: typeof widgetGap === 'number' ? `${widgetGap}px` : widgetGap,
                                                width: '100%',
                                                minHeight: minHeight > 0 ? `${minHeight}px` : undefined,
                                            }}
                                        >
                                            {(column.widgets || []).map((widget, widgetIndex) => (
                                                <WidgetRenderer
                                                    key={widget.id || `${section.id}-widget-${widgetIndex}`}
                                                    widget={widget}
                                                    deviceType={deviceType}
                                                    contextData={contextData}
                                                />
                                            ))}
                                        </div>
                                    </CustomCss>
                                </div>
                            );
                        })}
                    </div>
                </CustomCss>
            </div>
        </div>
    );
}

function SimpleRenderer({ section, deviceType, contextData }) {
    const Component = resolveSectionComponent(section.type || section.widget_type);
    if (!Component) return null;

    return (
        <CustomCss sectionId={section.id} settings={section.settings || {}} deviceType={deviceType}>
            <Suspense fallback={<LoadingSkeleton />}>
                <Component
                    data={section.content || {}}
                    settings={section.settings || {}}
                    deviceType={deviceType}
                    builderContext={contextData}
                    entity={contextData?.entity}
                />
            </Suspense>
        </CustomCss>
    );
}

function SectionRenderer({ section, deviceType, contextData }) {
    if (Array.isArray(section.columns) || Array.isArray(section.content?.columns)) {
        return <LayoutRenderer section={section} deviceType={deviceType} contextData={contextData} />;
    }

    return <SimpleRenderer section={section} deviceType={deviceType} contextData={contextData} />;
}

export default function PageSectionsRenderer({
    sections = [],
    deviceType = null,
    onSectionSelect,
    contextData = null,
}) {
    const activeDeviceType = usePageDeviceType(deviceType);

    return (
        <div className="builder-page">
            {sections.filter((section) => !isBuilderNodeHidden(section)).map((section, index) => (
                <div
                    key={section.id || `section-${index}`}
                    id={getBuilderSectionAnchorId(section.id)}
                    data-builder-section-id={section.id}
                    onClick={onSectionSelect
                        ? (event) => {
                            event.stopPropagation();
                            onSectionSelect(section.id);
                        }
                        : undefined}
                >
                    <SectionRenderBoundary
                        resetKey={section}
                        sectionType={section.type || section.widget_type}
                        showFallback={Boolean(onSectionSelect) || import.meta.env.DEV}
                    >
                        <SectionRenderer section={section} deviceType={activeDeviceType} contextData={contextData} />
                    </SectionRenderBoundary>
                </div>
            ))}
        </div>
    );
}
