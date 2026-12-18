import { useBuilderDevice } from '@backend/contexts/BuilderContext';

import DeviceLabel from '../controls/DeviceLabel';
import GroupHeader from '../controls/GroupHeader';
import RangeControl from '../controls/RangeControl';
import SelectControl from '../controls/SelectControl';
import { hasContent } from '../utils/contentVisibility';
import { getResponsiveValue, toResponsiveObject } from '../utils/responsiveValues';

export default function ImageStyle({ settings = {}, content = {}, onChange }) {
    const image = settings?.image || {};
    const { deviceType = 'desktop' } = useBuilderDevice();
    const responsive = (key, fallback) => getResponsiveValue(image[key], deviceType, fallback);
    const defaultHeightMode = image.height != null || content.height != null ? 'fixed' : 'auto';
    const autoHeight = responsive('heightMode', defaultHeightMode) === 'auto';

    const updateImage = (key, value) => {
        onChange('image', {
            ...image,
            [key]: value,
        });
    };
    const updateResponsive = (key, value) => updateImage(key, { ...toResponsiveObject(image[key]), [deviceType]: value });

    return (
        <GroupHeader title="Image Style" visible={hasContent(content.src)}>
            <RangeControl
                label={<DeviceLabel>Image Width</DeviceLabel>}
                value={Number(responsive('width', content.width || 100))}
                min={10}
                max={100}
                suffix="%"
                onChange={(value) => updateResponsive('width', value)}
            />
            <SelectControl label={<DeviceLabel>Image Height</DeviceLabel>} value={responsive('heightMode', defaultHeightMode)}
                options={[{ value: 'auto', label: 'Auto (original ratio)' }, { value: 'fixed', label: 'Fixed height' }]}
                onChange={(value) => updateResponsive('heightMode', value)} />
            <RangeControl
                visible={!autoHeight}
                label={<DeviceLabel>Image Height</DeviceLabel>}
                value={Number(responsive('height', content.height || 420))}
                min={80}
                max={1800}
                step={10}
                suffix="px"
                onChange={(value) => updateResponsive('height', value)}
            />
            <SelectControl visible={Number(responsive('width', content.width || 100)) < 100}
                label={<DeviceLabel>Image Alignment</DeviceLabel>} value={responsive('align', 'left')}
                options={['left', 'center', 'right'].map((value) => ({ value, label: value.charAt(0).toUpperCase() + value.slice(1) }))}
                onChange={(value) => updateResponsive('align', value)} />
            <SelectControl
                visible={!autoHeight}
                label="Object Fit"
                value={image?.objectFit || content.objectFit || 'cover'}
                onChange={(value) => updateImage('objectFit', value)}
                options={[
                    { value: 'cover', label: 'Cover' },
                    { value: 'contain', label: 'Contain' },
                    { value: 'fill', label: 'Fill' },
                    { value: 'none', label: 'None' },
                ]}
            />
            <SelectControl visible={!autoHeight && (image.objectFit || content.objectFit || 'cover') !== 'fill'}
                label={<DeviceLabel>Vertical Position</DeviceLabel>} value={responsive('positionY', 'center')}
                options={[{ value: 'top', label: 'Top' }, { value: 'center', label: 'Middle' }, { value: 'bottom', label: 'Bottom' }]}
                onChange={(value) => updateResponsive('positionY', value)} />
            <SelectControl visible={!autoHeight && (image.objectFit || content.objectFit || 'cover') !== 'fill'}
                label={<DeviceLabel>Horizontal Position</DeviceLabel>} value={responsive('positionX', 'center')}
                options={['left', 'center', 'right'].map((value) => ({ value, label: value.charAt(0).toUpperCase() + value.slice(1) }))}
                onChange={(value) => updateResponsive('positionX', value)} />
            {!autoHeight && (image.objectFit || content.objectFit || 'cover') !== 'fill' ? <p className="mb-3 text-xs leading-5 text-gray-500">Position controls the image and its caption inside the frame. To move the entire widget vertically, use the column’s Vertical Alignment setting.</p> : null}
            <SelectControl
                visible={hasContent(content.caption)} label="Caption Position"
                value={image?.captionPosition || 'bottom'}
                onChange={(value) => updateImage('captionPosition', value)}
                options={[
                    { value: 'top', label: 'Top' },
                    { value: 'bottom', label: 'Bottom' },
                ]}
            />
            <SelectControl
                visible={hasContent(content.caption)} label="Caption Align"
                value={image?.captionAlign || 'left'}
                onChange={(value) => updateImage('captionAlign', value)}
                options={[
                    { value: 'left', label: 'Left' },
                    { value: 'center', label: 'Center' },
                    { value: 'right', label: 'Right' },
                ]}
            />
        </GroupHeader>
    );
}
