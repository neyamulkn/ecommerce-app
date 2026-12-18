import { useEffect, useRef } from "react";

import { VideoSource, VideoUpload } from "@backend/components/media/video/VideoField";

import BuilderImageUploadControl from "./BuilderImageUploadControl";
import ColorPickerBox from "./ColorPickerBox";

const BACKGROUND_PRESETS = [
    {
        id: 'deep-blue',
        label: 'Deep Blue',
        preview: 'linear-gradient(135deg, #02091b, #0a2a6b)',
        colors: ['#02091b', '#061b4f', '#0a2a6b', '#04102e'],
        stops: [0, 42, 72, 100],
        motion: { style: 'none' },
    },
    {
        id: 'soft-glow',
        label: 'Soft Glow',
        preview: 'linear-gradient(135deg, #eff8ff, #bfe7ff)',
        colors: ['#f5fbff', '#e3f5ff', '#ccecff'],
        stops: [0, 52, 100],
        motion: {
            style: 'floating-glow',
            speed: 'slow',
            color: '#23A9F2',
            intensity: 20,
            disableOnMobile: true,
        },
    },
    {
        id: 'premium-flow',
        label: 'Premium Flow',
        preview: 'linear-gradient(135deg, #061b4f, #0a2a6b, #23a9f2)',
        colors: ['#02091b', '#061b4f', '#0a2a6b', '#04102e'],
        stops: [0, 40, 74, 100],
        motion: {
            style: 'flowing-glow',
            speed: 'slow',
            direction: 'clockwise',
            color: '#23A9F2',
            intensity: 18,
            disableOnMobile: true,
        },
    },
];

const createPresetBackground = (preset) => {
    const timestamp = Date.now();

    return {
        type: 'gradient',
        gradient: {
            type: 'linear',
            angle: 125,
            position: 'center',
            colors: preset.colors.map((color, index) => ({
                id: timestamp + index,
                color,
                stop: preset.stops[index],
            })),
        },
        motion: preset.motion,
    };
};

const BackgroundControl = ({ value = {}, onChange }) => {
    const colorRefs = useRef([]);

    // helpers for transition parsing and applying
    const parseTransition = (t) => {
        if (!t) return { prop: 'background', duration: 0.3, easing: 'ease' };
        const parts = String(t).split(/\s+/).filter(Boolean);
        // expect: property duration[s] easing
        let prop = parts[0] || 'background';
        let duration = 0.3;
        let easing = 'ease';
        if (parts[1]) {
            const m = String(parts[1]).match(/([0-9.]+)s/);
            if (m) duration = parseFloat(m[1]);
            else if (!isNaN(parseFloat(parts[1]))) duration = parseFloat(parts[1]);
        }
        if (parts[2]) easing = parts[2];
        return { prop, duration, easing };
    };

    const applyTransitionChange = (propVal, durationVal, easingVal) => {
        const current = value.hover || {};
        const parsed = parseTransition(current.transition);
        const prop = propVal ?? (current._prop || parsed.prop);
        const duration = durationVal !== null && durationVal !== undefined ? Number(durationVal) : (current._duration ?? parsed.duration);
        const easing = easingVal ?? (current._easing || parsed.easing);

        const transitionStr = `${prop} ${duration}s ${easing}`;

        // store helpers for local control values and the final transition
        update('hover', { ...(current || {}), transition: transitionStr, _prop: prop, _duration: duration, _easing: easing });
    };

    // Initialize type-specific values only after the user chooses a background.
    useEffect(() => {
        if (value.type === "gradient" && !value.gradient) {
        onChange({
            ...value,
            gradient: {
            type: "linear",
            angle: 180,
            position: "center",
            colors: [
                { id: Date.now(), color: "#000000", stop: 0 },
                { id: Date.now() + 1, color: "#ffffff", stop: 100 },
            ],
            },
        });
        }

        if (value.type === "image" && value.overlayColor === undefined) {
            onChange({
                ...value,
                overlayColor: "transparent",
                overlayOpacity: 0.5,
            });
        }


        if (value.type === "video" && value.loop === undefined) {
            onChange({
                ...value,
                autoplay: true,
                loop: true,
                muted: true,
                playbackRate: 1,
                overlayColor: "transparent",
                overlayOpacity: 0.5,
            });
        }

    }, [onChange, value]);

    const update = (key, val) => {
        onChange({
        ...value,
        [key]: val,
        });
    };

    const updateMotion = (key, val) => {
        onChange({
            ...value,
            motion: {
                ...(value.motion || {}),
                [key]: val,
            },
        });
    };

    const applyPreset = (preset) => {
        onChange({
            ...value,
            ...createPresetBackground(preset),
        });
    };

    const updateVideoSource = (source) => {
        onChange({
            ...value,
            videoSource: source || 'local',
            video: '',
        });
    };

    const updateVideoUrl = (videoUrl) => {
        onChange({
            ...value,
            video: typeof videoUrl === 'string' || typeof videoUrl === 'number' ? String(videoUrl) : '',
        });
    };

    const updateGradientColor = (index, field, val) => {
        const updated = [...(value.gradient?.colors || [])];
        const nextValue = field === 'stop'
            ? Math.max(0, Math.min(100, Number(val) || 0))
            : val;
        updated[index] = { ...updated[index], [field]: nextValue };
        onChange({
        ...value,
        gradient: { ...value.gradient, colors: updated },
        });
    };

    const addColorStop = () => {
        const newStop = { id: Date.now(), color: "#ffffff", stop: 50 };
        const updatedColors = [...(value.gradient.colors || []), newStop];

        onChange({
        ...value,
        gradient: { ...value.gradient, colors: updatedColors },
        });

        // Open color picker for newly added stop
        setTimeout(() => {
        const lastIndex = updatedColors.length - 1;
        colorRefs.current[lastIndex]?.click();
        }, 0);
    };

    return (
        <div className="space-y-2 mb-2">
            <label className="text-xs  text-gray-500">
                Background
            </label>

            {/* Type Selector */}
            <select
                value={value.type || "none"}
                onChange={(e) => update("type", e.target.value)}
                className="border rounded px-2 w-full text-gray-500 text-sm py-1.5"
            >
                <option value="none">No Background</option>
                <option value="color">Color</option>
                <option value="image">Image</option>
                <option value="gradient">Gradient</option>
                <option value="video">Video</option>
            </select>

            {value.type === 'gradient' && (
                <div className="rounded-md border border-gray-200 bg-gray-50 p-2">
                    <div className="mb-2">
                        <p className="text-xs font-medium text-gray-600">Quick Styles</p>
                        <p className="text-[10px] leading-4 text-gray-400">
                            Start with a ready-made gradient, then customize it below.
                        </p>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                        {BACKGROUND_PRESETS.map((preset) => (
                            <button
                                key={preset.id}
                                type="button"
                                onClick={() => applyPreset(preset)}
                                className="group rounded border border-gray-200 bg-white p-1.5 text-left transition hover:border-blue-400 hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
                                title={`Apply ${preset.label} gradient`}
                            >
                                <span
                                    aria-hidden="true"
                                    className="mb-1 block h-7 rounded border border-black/5"
                                    style={{ background: preset.preview }}
                                />
                                <span className="block truncate text-[10px] font-medium text-gray-600 group-hover:text-blue-600">
                                    {preset.label}
                                </span>
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* COLOR */}
            {(value.type === "color") && (
                <>
                <div className="w-full flex items-center justify-between">
                    <label className="text-xs  text-gray-500">
                        Background Color:
                    </label>

                    <ColorPickerBox value={value?.color} onChange={(val) => update("color", val)}/>
                </div>
                {/* HOVER */}
                <div className="pt-2">
                    <div className="flex items-center justify-between">
                    <label className=" gap-1 text-xs  text-gray-500">
                    Enable Hover Background   </label>  <input type="checkbox" className="w-5 h-5" checked={!!value.hover} onChange={(e) => update('hover', e.target.checked ? { type: 'color', color: '#a39f9f', transition: 'background 0.3s ease', _prop: 'background', _duration: 0.3, _easing: 'ease' } : null)} />

                    </div>
                    {value.hover && (
                        <div className="space-y-2 mt-2">
                            <label className="text-xs  text-gray-500">Hover Type</label>
                            <select value={value.hover.type || 'color'} onChange={(e) => update('hover', { ...(value.hover||{}), type: e.target.value })} className="border rounded px-2 py-1 w-full text-gray-500">
                                <option value="color">Color</option>
                                <option value="image">Image</option>
                                <option value="gradient">Gradient</option>
                            </select>

                            {value.hover.type === 'color' && (
                                <div className="flex items-center justify-between">
                                    <label className="text-xs  text-gray-500">Hover Color</label>
                                    <ColorPickerBox value={value.hover.color} onChange={(val) => update('hover', { ...(value.hover||{}), color: val })} />
                                </div>
                            )}

                            {value.hover.type === 'image' && (
                                <div>
                                    <label className="text-xs  text-gray-500">Hover Image URL</label>
                                    <input type="text" value={value.hover.image || ''} onChange={(e) => update('hover', { ...(value.hover||{}), image: e.target.value })} className="border rounded px-2 py-1 w-full text-gray-500" />
                                </div>
                            )}

                            {value.hover.type === 'gradient' && (
                                <div className="space-y-2">
                                    {/* Initialize hover gradient if not exists */}
                                    {!value.hover.gradient && (
                                        <button
                                            onClick={() => update('hover', {
                                                ...(value.hover||{}),
                                                gradient: {
                                                    type: "linear",
                                                    angle: 180,
                                                    position: "center",
                                                    colors: [
                                                        { id: Date.now(), color: "#ff0000", stop: 0 },
                                                        { id: Date.now() + 1, color: "#0000ff", stop: 100 },
                                                    ],
                                                }
                                            })}
                                            className="text-xs text-blue-600 hover:text-blue-800 font-semibold"
                                        >
                                            Initialize Gradient
                                        </button>
                                    )}

                                    {value.hover.gradient && (
                                        <>
                                            <label className="text-xs font-semibold text-gray-500">Gradient Type</label>
                                            <select
                                                value={value.hover.gradient.type || 'linear'}
                                                onChange={(e) => update('hover', { ...(value.hover||{}), gradient: { ...value.hover.gradient, type: e.target.value } })}
                                                className="border rounded px-2 py-1 w-full text-gray-500"
                                            >
                                                <option value="linear">Linear</option>
                                                <option value="radial">Radial</option>
                                            </select>

                                            {value.hover.gradient.type === "linear" && (
                                                <div>
                                                    <label className="text-xs">Angle: {value.hover.gradient.angle || 180}°</label>
                                                    <input
                                                        type="range"
                                                        min="0"
                                                        max="360"
                                                        value={value.hover.gradient.angle || 180}
                                                        onChange={(e) => update('hover', { ...(value.hover||{}), gradient: { ...value.hover.gradient, angle: parseInt(e.target.value, 10) } })}
                                                        className="w-full"
                                                    />
                                                </div>
                                            )}

                                            <label className="text-xs font-semibold text-gray-500 block mt-2">Color Stops</label>
                                            {(value.hover.gradient.colors || []).map((c, i) => (
                                                <div key={c.id || i} className="flex gap-2 items-center">
                                                    <ColorPickerBox
                                                        value={c.color}
                                                        onChange={(val) => {
                                                            const updated = [...(value.hover.gradient.colors || [])];
                                                            updated[i] = { ...updated[i], color: val || '#ffffff' };
                                                            update('hover', { ...(value.hover||{}), gradient: { ...value.hover.gradient, colors: updated } });
                                                        }}
                                                        defaultColor="#ffffff"
                                                    />
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        max="100"
                                                        value={c.stop}
                                                        onChange={(e) => {
                                                            const updated = [...(value.hover.gradient.colors || [])];
                                                            updated[i] = { ...updated[i], stop: parseInt(e.target.value, 10) };
                                                            update('hover', { ...(value.hover||{}), gradient: { ...value.hover.gradient, colors: updated } });
                                                        }}
                                                        className="border w-16 px-1 text-xs"
                                                    />
                                                    <button
                                                        onClick={() => {
                                                            if ((value.hover.gradient.colors || []).length <= 2) return;
                                                            const updated = (value.hover.gradient.colors || []).filter((_, idx) => idx !== i);
                                                            update('hover', { ...(value.hover||{}), gradient: { ...value.hover.gradient, colors: updated } });
                                                        }}
                                                        className="text-red-500 text-sm"
                                                    >
                                                        ✕
                                                    </button>
                                                </div>
                                            ))}

                                            <button
                                                onClick={() => {
                                                    const newStop = { id: Date.now(), color: "#ffffff", stop: 50 };
                                                    const updatedColors = [...(value.hover.gradient.colors || []), newStop];
                                                    update('hover', { ...(value.hover||{}), gradient: { ...value.hover.gradient, colors: updatedColors } });
                                                }}
                                                className="text-xs text-blue-600 hover:text-blue-800 font-semibold mt-1"
                                            >
                                                + Add Color Stop
                                            </button>
                                        </>
                                    )}
                                </div>
                            )}

                            <label className="text-xs  text-gray-500">Hover Blend Mode</label>
                            <select value={value.hover.blendMode || 'normal'} onChange={(e) => update('hover', { ...(value.hover||{}), blendMode: e.target.value })} className="border rounded px-2 py-2 text-xs w-full text-gray-500">
                                <option value="normal">normal</option>
                                <option value="multiply">multiply</option>
                                <option value="screen">screen</option>
                                <option value="overlay">overlay</option>
                            </select>

                            <label className="text-xs  text-gray-500">Transition</label>
                            <div className="flex gap-2">
                                <select
                                    value={(value.hover && value.hover._prop) || parseTransition(value.hover?.transition).prop}
                                    onChange={(e) => applyTransitionChange(e.target.value, null, null)}
                                    className="border text-xs w-28 rounded px-2 py-2 text-gray-500"
                                >
                                    <option value="background">background</option>
                                    <option value="color">color</option>
                                    <option value="opacity">opacity</option>
                                    <option value="transform">transform</option>
                                    <option value="all">all</option>
                                </select>

                                <input
                                    type="number"
                                    step="0.1"
                                    min="0"
                                    value={(value.hover && value.hover._duration) ?? parseTransition(value.hover?.transition).duration}
                                    onChange={(e) => applyTransitionChange(null, e.target.value, null)}
                                    className="border text-xs rounded px-2 py-2 w-13 text-gray-500"
                                />

                                <select
                                    value={(value.hover && value.hover._easing) || parseTransition(value.hover?.transition).easing}
                                    onChange={(e) => applyTransitionChange(null, null, e.target.value)}
                                    className="border text-xs w-25 rounded px-2 py-2 text-gray-500"
                                >
                                    <option value="ease">ease</option>
                                    <option value="linear">linear</option>
                                    <option value="ease-in">ease-in</option>
                                    <option value="ease-out">ease-out</option>
                                    <option value="ease-in-out">ease-in-out</option>
                                </select>
                            </div>
                        </div>
                    )}
                </div>
                </>
            )}

            {/* IMAGE */}
            {value.type === "image" && (
                <div className="space-y-2">

                    {/* Upload */}
                    <BuilderImageUploadControl value={value} update={update} />

                    <div className="flex items-center justify-between">
                        <label className="text-xs text-gray-500">Background Color</label>
                        <ColorPickerBox value={value.color || 'transparent'} onChange={(val) => update('color', val)} />
                    </div>

                    <div className="flex justify-between items-center">
                    <label className="text-xs  text-gray-500">
                        Background Size
                    </label>
                    <select
                        value={value.size || "cover"}
                        onChange={(e) => update("size", e.target.value)}
                        className="border rounded px-2 py-2 text-xs w-30 text-gray-500"
                    >
                        <option value="cover">Cover</option>
                        <option value="contain">Contain</option>
                        <option value="100% 100%">Stretch</option>
                        <option value="auto">Auto</option>
                    </select>
                    </div>
                    <div className="flex justify-between items-center">
                    <label className="text-xs  text-gray-500">
                        Background Position
                    </label>
                    <select
                        value={value.position || "center"}
                        onChange={(e) => update("position", e.target.value)}
                        className="border rounded px-2 py-2 text-xs w-30 text-gray-500 mb-2">
                        <option value="center">Center</option>
                        <option value="top">Top</option>
                        <option value="bottom">Bottom</option>
                    </select>
                    </div>

                    <div className="flex justify-between items-center">
                        <span className="text-xs text-gray-500">Parallax</span>
                        <input
                            type="checkbox"
                            checked={value.parallax || false}
                            onChange={(e) => update("parallax", e.target.checked)}
                            className="w-5 h-5"
                        />
                    </div>

                    {value.parallax && (
                        <div className="space-y-2 rounded border border-gray-200 bg-gray-50 p-2">
                            <div className="grid grid-cols-2 gap-1">
                                <label className="text-xs text-gray-500">Speed</label>
                                <span className="text-right text-xs text-gray-400">{Number(value.parallaxSpeed ?? value.speed ?? 0.25).toFixed(2)}</span>
                                <input
                                    type="range"
                                    min={0.05}
                                    max={0.8}
                                    step={0.01}
                                    value={Number(value.parallaxSpeed ?? value.speed ?? 0.25)}
                                    onChange={(e) => update('parallaxSpeed', parseFloat(e.target.value))}
                                    className="col-span-2 w-full"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-1">
                                <label className="text-xs text-gray-500">Scale</label>
                                <span className="text-right text-xs text-gray-400">{Math.max(100, Math.min(160, Number(value.parallaxScale) || 115))}%</span>
                                <input
                                    type="range"
                                    min={100}
                                    max={160}
                                    step={1}
                                    value={Math.max(100, Math.min(160, Number(value.parallaxScale) || 115))}
                                    onChange={(e) => update('parallaxScale', Number(e.target.value))}
                                    className="col-span-2 w-full"
                                />
                            </div>

                            <div className="flex justify-between items-center">
                                <label className="text-xs text-gray-500">Direction</label>
                                <select
                                    value={value.parallaxDirection || 'vertical'}
                                    onChange={(e) => update('parallaxDirection', e.target.value)}
                                    className="border rounded px-2 py-1 text-xs text-gray-500 w-28"
                                >
                                    <option value="vertical">Vertical</option>
                                    <option value="horizontal">Horizontal</option>
                                    <option value="both">Both</option>
                                </select>
                            </div>

                            <div className="flex justify-between items-center">
                                <label className="text-xs text-gray-500">Disable on Mobile</label>
                                <input
                                    type="checkbox"
                                    checked={value.parallaxDisableOnMobile !== false}
                                    onChange={(e) => update('parallaxDisableOnMobile', e.target.checked)}
                                    className="w-4 h-4"
                                />
                            </div>

                            <div className="flex justify-between items-center">
                                <label className="text-xs text-gray-500">Respect Reduced Motion</label>
                                <input
                                    type="checkbox"
                                    checked={value.parallaxRespectReducedMotion !== false}
                                    onChange={(e) => update('parallaxRespectReducedMotion', e.target.checked)}
                                    className="w-4 h-4"
                                />
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* VIDEO */}
            {value.type === 'video' && (
                <div className="space-y-3">
                    <VideoSource
                        value={value.videoSource || 'local'}
                        onChange={updateVideoSource}
                        inputClassName="border rounded px-2 py-2 text-xs w-full text-gray-500"
                    />
                    <VideoUpload
                        source={value.videoSource || 'local'}
                        value={value.video || ''}
                        onChange={updateVideoUrl}
                    />
                </div>
            )}

            {/* GRADIENT */}
            {value.type === "gradient" && value.gradient && (
                <div className="space-y-2">
                    {/* Gradient Type */}
                    <label className="text-xs  text-gray-500">Gradient Type</label>
                    <select
                        value={value.gradient.type}
                        onChange={(e) =>
                        update("gradient", { ...value.gradient, type: e.target.value })
                        }
                        className="border text-gray-500 rounded px-2 py-1 w-full"
                    >
                        <option value="linear">Linear</option>
                        <option value="radial">Radial</option>
                    </select>

                    {/* Angle */}
                    {value.gradient.type === "linear" && (
                        <div>
                        <label className="text-xs">Angle: {value.gradient.angle}°</label>
                        <input
                            type="range"
                            min="0"
                            max="360"
                            value={value.gradient.angle || 180}
                            onChange={(e) =>
                            update("gradient", {
                                ...value.gradient,
                                angle: parseInt(e.target.value, 10),
                            })
                            }
                            className="w-full"
                        />
                        </div>
                    )}

                    {/* Color Stops */}
                    {(value.gradient.colors || []).map((c, i) => (
                        <div key={c.id || i} className="flex gap-2 items-center">
                        <ColorPickerBox
                            value={c.color}
                            onChange={(val) => updateGradientColor(i, "color", val || '#ffffff')}
                            defaultColor="#ffffff"
                            inputRef={(el) => (colorRefs.current[i] = el)}
                        />
                        <input
                            type="number" title="Opacity"
                            min="0"
                            max="100"
                            value={c.stop}
                            onChange={(e) =>
                            updateGradientColor(i, "stop", parseInt(e.target.value, 10))
                            }
                            className="border w-16 px-1"
                        />
                        <button
                            onClick={() => {
                            if (value.gradient.colors.length <= 2) return;
                            const updated = value.gradient.colors.filter((_, idx) => idx !== i);
                            update("gradient", { ...value.gradient, colors: updated });
                            }}
                            className="text-red-500" title="Remove color"
                        >
                            ✕
                        </button>
                        </div>
                    ))}

                    {/* Add Stop */}
                    <div className="flex items-center gap-2 ml-0.5 ">
                    <div onClick={addColorStop} title="Add color stop" className="grid grid-cols-4 gap-0 w-6.5 h-5 cursor-pointer">
                    {["#FF0000", "#FF7F00", "#7FFF00",
                    "#00FF7F", "#00FFFF", "#007FFF",
                    "#0000FF", "#7F00FF","#FF00FF",
                    "#FF007F",  "#CCCCCC", "#666666",
                    ].map(code => <div key={code} className="w-2 h-2" style={{backgroundColor: code}} />)}
                    </div>
                    <span className="text-xs text-gray-500">Pick a color to add a stop</span>
                    </div>
                </div>
            )}

            {value.type && value.type !== 'none' && (
                <div className="space-y-2 rounded-md border border-gray-200 bg-gray-50 p-2.5">
                    <div>
                        <label className="mb-1 block text-xs font-medium text-gray-600">
                            Background Motion
                        </label>
                        <select
                            value={value.motion?.style || 'none'}
                            onChange={(e) => updateMotion('style', e.target.value)}
                            className="w-full rounded border border-gray-300 bg-white px-2 py-1.5 text-xs text-gray-600"
                        >
                            <option value="none">No Motion</option>
                            {value.type === 'gradient' && (
                                <option value="gradient-flow">Gradient Flow</option>
                            )}
                            <option value="rotating-glow">Rotating Glow</option>
                            <option value="soft-pulse">Soft Pulse</option>
                            <option value="floating-glow">Floating Glow</option>
                            {value.type === 'gradient' && (
                                <option value="flowing-glow">Flowing Gradient + Glow</option>
                            )}
                        </select>
                    </div>

                    {value.motion?.style && value.motion.style !== 'none' && (
                        <>
                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <label className="mb-1 block text-[11px] text-gray-500">Speed</label>
                                    <select
                                        value={value.motion?.speed || 'normal'}
                                        onChange={(e) => updateMotion('speed', e.target.value)}
                                        className="w-full rounded border border-gray-300 bg-white px-2 py-1.5 text-xs text-gray-600"
                                    >
                                        <option value="slow">Slow</option>
                                        <option value="normal">Normal</option>
                                        <option value="fast">Fast</option>
                                    </select>
                                </div>

                                {(value.motion.style === 'rotating-glow' || value.motion.style === 'flowing-glow') && (
                                    <div>
                                        <label className="mb-1 block text-[11px] text-gray-500">Direction</label>
                                        <select
                                            value={value.motion?.direction || 'clockwise'}
                                            onChange={(e) => updateMotion('direction', e.target.value)}
                                            className="w-full rounded border border-gray-300 bg-white px-2 py-1.5 text-xs text-gray-600"
                                        >
                                            <option value="clockwise">Clockwise</option>
                                            <option value="counter-clockwise">Counter-clockwise</option>
                                        </select>
                                    </div>
                                )}
                            </div>

                            {value.motion.style !== 'gradient-flow' && (
                                <>
                                    <div className="flex items-center justify-between">
                                        <label className="text-xs text-gray-500">Glow Color</label>
                                        <ColorPickerBox
                                            value={value.motion?.color || '#23A9F2'}
                                            onChange={(color) => updateMotion('color', color || '#23A9F2')}
                                        />
                                    </div>

                                    <div>
                                        <div className="mb-1 flex items-center justify-between">
                                            <label className="text-xs text-gray-500">Glow Strength</label>
                                            <span className="text-[10px] text-gray-400">
                                                {Math.max(5, Math.min(60, Number(value.motion?.intensity) || 18))}%
                                            </span>
                                        </div>
                                        <input
                                            type="range"
                                            min="5"
                                            max="60"
                                            step="1"
                                            value={Math.max(5, Math.min(60, Number(value.motion?.intensity) || 18))}
                                            onChange={(e) => updateMotion('intensity', Number(e.target.value))}
                                            className="w-full"
                                        />
                                    </div>
                                </>
                            )}

                            <label className="flex items-center justify-between gap-3 text-xs text-gray-500">
                                <span>Pause on Mobile (Recommended)</span>
                                <input
                                    type="checkbox"
                                    checked={value.motion?.disableOnMobile !== false}
                                    onChange={(e) => updateMotion('disableOnMobile', e.target.checked)}
                                    className="h-4 w-4"
                                />
                            </label>
                            <p className="text-[10px] leading-4 text-gray-400">
                                Motion automatically pauses for visitors who prefer reduced motion.
                            </p>
                        </>
                    )}
                </div>
            )}

            {/* Overlay */}
            {(value.type === 'video' || value.type === 'image') && (
                <>
                {/* Blend Mode */}
                <div className="flex justify-between items-center">
                <label className="text-xs  text-gray-500">Blend Mode</label>
                <select value={value.blendMode || "normal"} onChange={(e) => update('blendMode', e.target.value)} className="border rounded px-2 py-2 text-xs w-30 text-gray-500">
                    <option value="normal">normal</option>
                    <option value="multiply">multiply</option>
                    <option value="screen">screen</option>
                    <option value="overlay">overlay</option>
                    <option value="darken">darken</option>
                    <option value="lighten">lighten</option>
                    <option value="color-dodge">color-dodge</option>
                    <option value="color-burn">color-burn</option>
                    <option value="hard-light">hard-light</option>
                    <option value="soft-light">soft-light</option>
                    <option value="difference">difference</option>
                    <option value="exclusion">exclusion</option>
                </select>
                </div>
                </>
            )}
        </div>
    );
};

export default BackgroundControl;
