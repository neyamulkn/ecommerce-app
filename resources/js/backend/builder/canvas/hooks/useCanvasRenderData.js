import { useMemo } from 'react';

import { isBuilderNodeHidden } from '../../utils/builderNodeActions';
import { generateInlineStyle } from '../../widgets/helpers/useInlineStyle';
import { buildGapAdjustedWidths, resolveLayoutColumnWidths } from '../utils/layoutWidths';
import { resolveResponsiveValue } from '../utils/responsiveValue';
import {
    getSectionWidthStyles,
    resolveSectionContentWidth,
    resolveSectionWidthMode,
    splitSectionSettings,
} from '../utils/sectionSurface';

export default function useCanvasRenderData({
    sections = [],
    deviceType,
    recentlyAddedSectionIds,
    recentlyAddedColumnKeys,
    isPreview = false,
}) {
    return useMemo(() => {
        return (sections || []).filter((section) => !isPreview || !isBuilderNodeHidden(section)).map((section) => {
            const columns = (section.columns || []).filter((column) => !isPreview || !isBuilderNodeHidden(column));
            const sectionHoverClass = `builder-section-hover-${section.id}`;
            const resolvedColumnWidths = columns.map((column) => resolveResponsiveValue(column.width, deviceType, '100%') || '100%');
            const displayColumnWidths = resolveLayoutColumnWidths(resolvedColumnWidths);
            const sectionGap = Number(resolveResponsiveValue(section.layout?.gap, deviceType, 10)) || 0;
            const adjustedColumnWidths = buildGapAdjustedWidths(displayColumnWidths, sectionGap);
            const configuredSectionWidth = resolveResponsiveValue(section.layout?.width, deviceType, '100%');
            const sectionWidth = resolveSectionContentWidth(section.layout, configuredSectionWidth);
            const sectionAlign = resolveResponsiveValue(section.layout?.align, deviceType, 'center');
            const sectionWidthMode = resolveSectionWidthMode(section.layout);
            const { spacingSettings, surfaceSettings } = splitSectionSettings(section.settings);
            const widthStyles = getSectionWidthStyles({
                mode: sectionWidthMode,
                width: sectionWidth,
                align: sectionAlign,
            });
            const sectionSpacingStyle = generateInlineStyle(spacingSettings, deviceType);
            const sectionSurfaceStyle = {
                ...generateInlineStyle(surfaceSettings, deviceType),
                ...widthStyles.surface,
            };
            const sectionContainerStyle = widthStyles.content;

            const columnRenderData = columns.map((column, columnIndex) => {
                const columnAnimationKey = `${section.id}:${column.id}`;
                const currentColumnWidth = displayColumnWidths[columnIndex] || '100%';
                const columnSettings = column.settings || {};
                const verticalAlign = resolveResponsiveValue(columnSettings.verticalAlign, deviceType, 'start');
                const horizontalAlign = resolveResponsiveValue(columnSettings.horizontalAlign, deviceType, 'stretch');
                const widgetDirection = resolveResponsiveValue(columnSettings.widgetDirection, deviceType, 'column');
                const widgetGap = Number(resolveResponsiveValue(columnSettings.widgetGap, deviceType, 0)) || 0;
                const minHeight = Number(resolveResponsiveValue(columnSettings.minHeight, deviceType, 0)) || 0;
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
                const baseColumnBodyStyle = generateInlineStyle(column.settings || {}, deviceType);

                return {
                    column,
                    columnIndex,
                    columnHoverClass: `builder-column-hover-${section.id}-${column.id}`,
                    isNewColumn: recentlyAddedColumnKeys.has(columnAnimationKey),
                    currentColumnWidth,
                    currentLayoutWidth: adjustedColumnWidths[columnIndex] || currentColumnWidth,
                    columnBodyStyle: {
                        ...baseColumnBodyStyle,
                        display: 'flex',
                        flexDirection: 'column',
                        minHeight: minHeight > 0 ? `${minHeight}px` : baseColumnBodyStyle.minHeight,
                    },
                    columnContentStyle: {
                        flex: '1 1 auto',
                        display: 'flex',
                        flexDirection: widgetDirection,
                        justifyContent: widgetDirection === 'row' ? horizontalPosition : justifyContent,
                        alignItems: widgetDirection === 'row' ? justifyContent : columnCrossAxisPosition,
                        flexWrap: widgetDirection === 'row' ? 'wrap' : 'nowrap',
                        width: '100%',
                        gap: widgetGap,
                    },
                };
            });

            return {
                section,
                columns,
                sectionHoverClass,
                sectionGap,
                sectionSpacingStyle,
                sectionSurfaceStyle,
                sectionContainerStyle,
                isNewSection: recentlyAddedSectionIds.has(section.id),
                columnRenderData,
            };
        });
    }, [sections, deviceType, recentlyAddedSectionIds, recentlyAddedColumnKeys, isPreview]);
}
