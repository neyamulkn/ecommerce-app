import AnimationControl from '../controls/AnimationControl';
import BackgroundControl from '../controls/BackgroundControl';
import BorderControl from '../controls/BorderControl';
import BoxShadowControl from '../controls/BoxShadowControl';
import DeveloperToolsControl from '../controls/DeveloperToolsControl';
import GroupHeader from '../controls/GroupHeader';
import OpacityControl from '../controls/OpacityControl';
import ResponsiveBoxControl from '../controls/ResponsiveBoxControl';
import TransformControl from '../controls/TransformControl';
import TransitionControl from '../controls/TransitionControl';
import VisibilityControl from '../controls/VisibilityControl';

export default function WidgetAdvancedTab({
    selectedWidget,
    handleWidgetSettingChange,
}) {
    const settings = selectedWidget?.settings || {};

    return (
        <div className="space-y-4">
            <GroupHeader title="Spacing">
                <ResponsiveBoxControl
                    label="Padding"
                    values={settings.padding || {}}
                    onChange={(value) => handleWidgetSettingChange('padding', value)}
                />
                <ResponsiveBoxControl
                    label="Margin"
                    values={settings.margin || {}}
                    onChange={(value) => handleWidgetSettingChange('margin', value)}
                />
            </GroupHeader>

            {selectedWidget?.type !== 'Breadcrumbs' ? <GroupHeader title="Background">
                <BackgroundControl
                    value={settings.background || {}}
                    onChange={(value) => handleWidgetSettingChange('background', value)}
                />
            </GroupHeader> : null}

            <GroupHeader title="Border">
                <BorderControl
                    settings={settings}
                    onChange={handleWidgetSettingChange}
                />
                <ResponsiveBoxControl
                    label="Border Width"
                    values={settings.borderWidth || {}}
                    onChange={(value) => handleWidgetSettingChange('borderWidth', value)}
                />
                <ResponsiveBoxControl
                    label="Border Radius"
                    values={settings.borderRadius || {}}
                    onChange={(value) => handleWidgetSettingChange('borderRadius', value)}
                />
            </GroupHeader>

            <GroupHeader title="Transform">
                <OpacityControl
                    value={settings.opacity}
                    onChange={(value) => handleWidgetSettingChange('opacity', value)}
                />
                <TransformControl
                    value={settings.transform || {}}
                    onChange={(value) => handleWidgetSettingChange('transform', value)}
                />
            </GroupHeader>

            <GroupHeader title="Box Shadow">
                <BoxShadowControl
                    value={settings.boxShadow || {}}
                    onChange={(value) => handleWidgetSettingChange('boxShadow', value)}
                />
            </GroupHeader>

            <GroupHeader title="Transition">
                <TransitionControl
                    value={settings.transition || {}}
                    onChange={(value) => handleWidgetSettingChange('transition', value)}
                />
            </GroupHeader>

            <GroupHeader title="Visibility">
                <VisibilityControl
                    value={settings.visibility || {}}
                    onChange={(value) => handleWidgetSettingChange('visibility', value)}
                />
            </GroupHeader>

            <AnimationControl
                settings={settings}
                onChange={handleWidgetSettingChange}
                scopeLabel="widget"
            />

            <DeveloperToolsControl
                settings={settings}
                onChange={handleWidgetSettingChange}
                scopeLabel="widget"
            />
        </div>
    );
}
