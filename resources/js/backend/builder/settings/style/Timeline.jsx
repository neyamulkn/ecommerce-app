import { useBuilderDevice } from '@backend/contexts/BuilderContext';

import { getTimelineSettings } from '../../widgets/Timeline';
import ColorControl from '../controls/ColorControl';
import SelectControl from '../controls/SelectControl';
import { hasContent } from '../utils/contentVisibility';

const LEFT_CENTER_RIGHT = [{ value: 'left', label: 'Left' }, { value: 'center', label: 'Center' }, { value: 'right', label: 'Right' }];

/** Few settings, so no groups. Each one shows only when there are items to apply it to. */
export default function TimelineStyle({ settings = {}, content = {}, onChange }) {
    const { deviceType } = useBuilderDevice();
    const config = getTimelineSettings(settings, deviceType || 'desktop');
    const hasItems = hasContent(content.items);

    if (!hasItems) return null;

    const bothSides = !config.horizontal && settings.side !== 'one' && settings.side !== 'dated';

    return (
        <div>
            <SelectControl label="Layout" value={config.horizontal ? 'horizontal' : 'vertical'} onChange={(value) => onChange('layout', value)} options={[{ value: 'vertical', label: 'Vertical' }, { value: 'horizontal', label: 'Horizontal' }]} />
            <SelectControl
                visible={!config.horizontal}
                label="Items on"
                value={settings.side || 'alternate'}
                onChange={(value) => onChange('side', value)}
                options={[{ value: 'alternate', label: 'Both sides' }, { value: 'one', label: 'One side' }, { value: 'dated', label: 'Label on the left' }]}
            />
            <SelectControl
                visible={config.horizontal}
                label="Items on"
                value={settings.horizontalSide || 'one'}
                onChange={(value) => onChange('horizontalSide', value)}
                options={[{ value: 'one', label: 'One side' }, { value: 'alternate', label: 'Above and below the line' }]}
            />
            <SelectControl
                label="Text alignment"
                value={config.align}
                onChange={(value) => onChange('contentAlign', value)}
                options={bothSides ? [{ value: 'line', label: 'Towards the line' }, ...LEFT_CENTER_RIGHT] : LEFT_CENTER_RIGHT}
            />
            <SelectControl label="Marker" value={config.numbered ? 'number' : 'dot'} onChange={(value) => onChange('markerStyle', value)} options={[{ value: 'dot', label: 'Dot' }, { value: 'number', label: 'Number' }]} />
            <ColorControl label="Line color" value={config.lineColor} onChange={(value) => onChange('lineColor', value)} defaultColor="#d1d5db" />
            <ColorControl label="Marker & label color" value={config.markerColor} onChange={(value) => onChange('markerColor', value)} defaultColor="#2563eb" />
        </div>
    );
}
