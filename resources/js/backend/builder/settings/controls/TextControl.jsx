import ColorPickerBox from "./ColorPickerBox";

const TextControl = ({ value = {}, onChange }) => {
     const update = (key, val) => {
        onChange({
        ...value,
        [key]: val,
        });
    };
    return (
        <div className="space-y-2">
            <div className="flex items-center justify-between">
                <span className="text-xs  text-gray-500">Text Color</span>
                <ColorPickerBox value={value?.color} onChange={(val) => update("color", val)} defaultColor="#000000" />
            </div>

            {/* Text Hover Color */}
            <div className="flex items-center justify-between">
                <label className="text-xs  text-gray-500">Text Hover Color</label>
                <ColorPickerBox value={value?.textHoverColor} onChange={(val) => update("textHoverColor", val)} />
            </div>

            {/* Text Shadow */}
            <div className="space-y-2 ">
                <div className="flex items-center justify-between">
                    <label className="text-xs text-gray-500">Shadow Color</label>
                    <ColorPickerBox value={value?.textShadowColor || '#00000040'} onChange={(val) => update("textShadowColor", val)} />
                </div>
                <div className="flex items-center gap-2">
                <div className="flex items-center gap-1">
                    <label className="text-xs text-gray-500 w-12">X Offset</label>
                    <input type="number" min="-10" max="10" step="1" value={value?.textShadowX || 0} onChange={(e) => update("textShadowX", parseInt(e.target.value))} className="border rounded px-2 py-1 w-11 text-xs text-gray-500" />
                </div>
                <div className="flex items-center gap-1">
                    <label className="text-xs text-gray-500 w-12">Y Offset</label>
                    <input type="number" min="-10" max="10" step="1" value={value?.textShadowY || 0} onChange={(e) => update("textShadowY", parseInt(e.target.value))} className="border rounded px-2 py-1 w-11 text-xs text-gray-500" />
                </div>
                <div className="flex items-center gap-1">
                    <label className="text-xs text-gray-500 w-6">Blur</label>
                    <input type="number" min="0" max="20" step="1" value={value?.textShadowBlur || 0} onChange={(e) => update("textShadowBlur", parseInt(e.target.value))} className="border rounded px-2 py-1 w-11 text-xs text-gray-500" />
                </div>
                </div>
            </div>
        </div>
    );
}

export default TextControl;
