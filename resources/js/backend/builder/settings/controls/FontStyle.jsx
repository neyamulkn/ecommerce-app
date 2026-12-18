const FontStyle = ({ value = {}, onChange }) => {
     const update = (key, val) => {
        onChange({
        ...value,
        [key]: val,
        });
    };
    return (
        <div className="space-y-2">

            {/* Font Size */}
            <div className="flex items-center justify-between">
                <label className="text-xs  text-gray-500">Font Size (px)</label>
                <input type="number" min="8" max="120" step="1" value={value?.fontSize || 16} onChange={(e) => update("fontSize", parseInt(e.target.value))} className="border rounded px-2 py-1 w-18 text-xs text-gray-500" />
            </div>

            {/* Line Height */}
            <div className="flex items-center justify-between">
                <label className="text-xs  text-gray-500">Line Height (px)</label>
                <input type="number" min="0.5" max="3" step="0.1" value={value?.lineHeight || 1.5} onChange={(e) => update("lineHeight", parseFloat(e.target.value))} className="border rounded px-2 py-1 w-18 text-xs text-gray-500" />
            </div>

            {/* Letter Spacing */}
            <div className="flex items-center justify-between">
                <label className="text-xs  text-gray-500">Letter Spacing (px)</label>
                <input type="number" min="-2" max="5" step="0.1" value={value?.letterSpacing || 0} onChange={(e) => update("letterSpacing", parseFloat(e.target.value))} className="border rounded px-2 py-1 w-18 text-xs text-gray-500" />
            </div>

            {/* Font Family */}
            <div className="flex items-center justify-between">
                <label className="text-xs  text-gray-500">Font Family</label>
                <select value={value?.fontFamily || 'system'} onChange={(e) => update("fontFamily", e.target.value)} className="border rounded px-2 py-2 w-auto text-gray-500 text-xs ">
                    <option value="system">System Font</option>
                    <option value="serif">Serif (Georgia, serif)</option>
                    <option value="monospace">Monospace</option>
                    <option value="'Trebuchet MS', sans-serif">Trebuchet MS</option>
                    <option value="'Manrope', sans-serif">Manrope</option>
                    <option value="'DM Sans', sans-serif">DM Sans</option>
                    <option value="'Plus Jakarta Sans', sans-serif">Plus Jakarta Sans</option>
                    <option value="'Poppins', sans-serif">Poppins</option>
                    <option value="'Inter', sans-serif">Inter</option>
                </select>
            </div>

            {/* Font Weight */}
            <div className="flex items-center justify-between">
                <label className="text-xs  text-gray-500">Font Weight</label>
                <select value={value?.fontWeight || 400} onChange={(e) => update("fontWeight", e.target.value)} className="border rounded px-2 py-2 w-auto text-gray-500 text-xs">
                    <option value="300">Light (300)</option>
                    <option value="400">Normal (400)</option>
                    <option value="500">Medium (500)</option>
                    <option value="600">Semibold (600)</option>
                    <option value="700">Bold (700)</option>
                    <option value="800">Extra Bold (800)</option>
                    <option value="900">Black (900)</option>
                </select>
            </div>

            {/* Text Transform */}
            <div className="flex items-center justify-between">
                <label className="text-xs  text-gray-500">Text Transform</label>
                <select value={value?.textTransform || 'none'} onChange={(e) => update("textTransform", e.target.value)} className="border rounded px-2 py-2 w-auto text-gray-500 text-xs">
                    <option value="none">None</option>
                    <option value="uppercase">Uppercase</option>
                    <option value="lowercase">Lowercase</option>
                    <option value="capitalize">Capitalize</option>
                </select>
            </div>

            {/* Text Decoration */}
            <div className="flex items-center justify-between">
                <label className="text-xs  text-gray-500">Text Decoration</label>
                <select value={value?.textDecoration || 'none'} onChange={(e) => update("textDecoration", e.target.value)} className="border rounded px-2 py-2 w-auto text-gray-500 text-xs">
                    <option value="none">None</option>
                    <option value="underline">Underline</option>
                    <option value="overline">Overline</option>
                    <option value="line-through">Line Through</option>
                </select>
            </div>


        </div>
    );
}
export default FontStyle;
