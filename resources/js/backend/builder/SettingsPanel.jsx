import ColumnSetting from './settings/ColumnSetting';
import { CollapseProvider } from './settings/controls/CollapseContext';
import useSelectedBuilderElement from './settings/hooks/useSelectedBuilderElement';
import SectionSetting from './settings/SectionSetting';
import WidgetSetting from './settings/WidgetSetting';
import useBuilderSettingsActions from './utils/useBuilderSettingsActions';

function SelectedElementSettings({ darkMode = false }) {
    const {
        type,
        section,
        column,
        columnIndex,
        widget,
        selectedColumnPath,
        selectedWidgetPath,
        clearSelection,
    } = useSelectedBuilderElement();

    const actions = useBuilderSettingsActions({
        section,
        selectedColumnPath,
        selectedWidgetPath,
    });
    const standaloneWidgetType = section?.type || section?.widget_type;
    const isStandaloneWidget = Boolean(
        type === 'section'
        && standaloneWidgetType
        && standaloneWidgetType !== 'SectionLayout'
        && !Array.isArray(section?.columns)
    );

    if (!section) {
        return (
            <div className={`w-80 border-l p-6 h-screen ${darkMode ? 'bg-gray-900 border-gray-700 text-gray-300' : 'bg-white border-gray-200 text-gray-400'}`}>
                <div className="text-center mt-20">
                    <p>Select a section or widget to edit settings</p>
                </div>
            </div>
        );
    }

    if (type === 'widget') {
        return (
            <WidgetSetting
                selectedWidget={widget}
                darkMode={darkMode}
                onClose={clearSelection}
                actions={actions}
            />
        );
    }

    if (isStandaloneWidget) {
        return (
            <WidgetSetting
                selectedWidget={{
                    ...section,
                    type: standaloneWidgetType,
                }}
                darkMode={darkMode}
                onClose={clearSelection}
                actions={{
                    ...actions,
                    handleWidgetContentChange: actions.handleSectionContentChange,
                    handleWidgetSettingChange: actions.handleSectionSettingChange,
                }}
            />
        );
    }

    if (type === 'column' && columnIndex >= 0) {
        return (
            <ColumnSetting
                column={column}
                columnIndex={columnIndex}
                darkMode={darkMode}
                onClose={clearSelection}
                actions={actions}
            />
        );
    }

    return (
        <SectionSetting
            section={section}
            darkMode={darkMode}
            onClose={clearSelection}
            actions={actions}
        />
    );
}

export default function SettingsPanel({ darkMode = false }) {
    return (
        <CollapseProvider>
            <SelectedElementSettings darkMode={darkMode} />
        </CollapseProvider>
    );
}
