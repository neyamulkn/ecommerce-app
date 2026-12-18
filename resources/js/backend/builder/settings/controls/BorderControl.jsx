import ColorPickerBox from "./ColorPickerBox";

const BorderControl = ({ settings = {}, onChange }) => {
    return (
        <div className="space-y-2">
            <div className="flex flex-col mb-2 rounded ">
            <span className="text-xs  text-gray-500  mb-2">Border Type</span>
            <select
                value={settings?.borderStyle || "none"}
                onChange={(e) => onChange('borderStyle', e.target.value)}
                className="border rounded px-2 py-1 text-gray-500 "
            >
                <option value="none">None</option>
                <option value="solid">Solid</option>
                <option value="dashed">Dashed</option>
                <option value="dotted">Dotted</option>
            </select>
            </div>

            <div className="flex items-center justify-between  py-2">
                <span className="text-xs  text-gray-500 ">Border Color</span>
                <ColorPickerBox
                    value={settings?.borderColor}
                    onChange={(val) => onChange('borderColor', val || 'transparent')}
                    defaultColor="transparent"
                />
            </div>
        </div>
    );
}

export default BorderControl;
