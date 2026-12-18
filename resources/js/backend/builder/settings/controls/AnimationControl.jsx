import GroupHeader from './GroupHeader';
import RangeControl from './RangeControl';
import SelectControl from './SelectControl';

/** Entrance animations a theme can play when the element scrolls into view (class names match animate.css). */
export const ENTRANCE_ANIMATIONS = [
    { value: '', label: 'None' },
    { value: 'fadeIn', label: 'Fade in' },
    { value: 'fadeInDown', label: 'Fade in from top' },
    { value: 'fadeInUp', label: 'Fade in from bottom' },
    { value: 'fadeInLeft', label: 'Fade in from left' },
    { value: 'fadeInRight', label: 'Fade in from right' },
    { value: 'zoomIn', label: 'Zoom in' },
];

export default function AnimationControl({ settings = {}, onChange, scopeLabel = 'element' }) {
    const animation = settings.animation || {};
    const update = (key, value) => onChange('animation', { ...animation, [key]: value });

    return (
        <GroupHeader id={`entrance_animation_${scopeLabel}`} title="Entrance Animation" defaultOpen={false}>
            <p className="mb-3 text-[10px] leading-4 text-gray-400">
                Plays once when this {scopeLabel} scrolls into view. Themes without animation support show it normally.
            </p>
            <SelectControl label="Animation" value={animation.type || ''} onChange={(value) => update('type', value)} options={ENTRANCE_ANIMATIONS} />
            {animation.type ? (
                <>
                    <RangeControl label="Delay" value={Number(animation.delay ?? 200)} min={0} max={2000} step={100} suffix="ms" onChange={(value) => update('delay', value)} />
                    <RangeControl label="Duration" value={Number(animation.duration ?? 1500)} min={300} max={3000} step={100} suffix="ms" onChange={(value) => update('duration', value)} />
                </>
            ) : null}
        </GroupHeader>
    );
}
