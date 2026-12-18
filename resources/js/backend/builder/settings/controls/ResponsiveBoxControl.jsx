import { Link, Link2Off, Monitor, MonitorSmartphone, TabletSmartphoneIcon } from "lucide-react";
import { useState } from "react";

import { useBuilderDevice } from "@backend/contexts/BuilderContext";

const SIDES = ['top', 'right', 'bottom', 'left'];
const ZERO = { top: '0px', right: '0px', bottom: '0px', left: '0px' };

const toNumber = (stored) => String(stored ?? '').replace(/[^0-9.-]/g, '');

/**
 * Four-side px box (padding, margin, ...). Margin accepts negative values so a block can overlap its neighbour
 * (for example -50px); CSS has no negative padding, so padding is kept at 0 or more. The inputs are text fields
 * because a number input reports "" while "-" is being typed, which made negative values impossible to enter.
 */
const ResponsiveBoxControl = ({ label, values = {}, onChange }) => {
    const { deviceType } = useBuilderDevice();
    const [linked, setLinked] = useState(true);
    const [draft, setDraft] = useState({});
    const allowNegative = /margin/i.test(String(label));

    const currentValues = values[deviceType] || ZERO;

    const commit = (side, number) => {
        const cleanVal = `${number}px`;

        onChange({
            ...values,
            [deviceType]: linked
                ? { top: cleanVal, right: cleanVal, bottom: cleanVal, left: cleanVal }
                : { ...currentValues, [side]: cleanVal },
        });
    };

    const handleChange = (side, raw) => {
        const pattern = allowNegative ? /^-?\d*\.?\d*$/ : /^\d*\.?\d*$/;

        if (!pattern.test(raw)) return;

        setDraft((current) => ({ ...current, [side]: raw }));

        // "", "-" and "." are half-typed numbers; keep them in the field without saving.
        if (raw === '' || raw === '-' || raw === '.' || raw === '-.') return;

        commit(side, Number(raw));
    };

    const handleKey = (side, event) => {
        if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;

        event.preventDefault();

        const base = Number(toNumber(currentValues[side])) || 0;
        const next = base + (event.key === 'ArrowUp' ? 1 : -1);

        setDraft((current) => ({ ...current, [side]: undefined }));
        commit(side, allowNegative ? next : Math.max(0, next));
    };

    const handleBlur = (side) => setDraft((current) => ({ ...current, [side]: undefined }));

    const handleReset = () => {
        setDraft({});
        onChange({ ...values, [deviceType]: ZERO });
    };

    return (
        <div className="mb-4">
            <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1">
                    <span className="text-xs  text-gray-500 ">{label}</span>
                    {deviceType == 'mobile' ?
                    <MonitorSmartphone className="w-3.5 h-3.5 text-blue-400" />
                    : deviceType == 'tablet' ?
                    <TabletSmartphoneIcon className="w-3.5 h-3.5 text-blue-400"  />
                    : <Monitor className="w-3.5 h-3.5 text-blue-400" />
                    }
                </div>
                <button onClick={handleReset} className="px-2 py-1 text-xs font-semi-bold rounded bg-gray-200 hover:bg-gray-300" >
                    Reset
                </button>

            </div>

            <div className="flex items-start gap-1">
                {SIDES.map(side => (
                <div key={side} className="flex-1 flex flex-col items-center">
                    <input
                    type="text"
                    inputMode={allowNegative ? 'text' : 'decimal'}
                    autoComplete="off"
                    value={draft[side] ?? toNumber(currentValues[side])}
                    onChange={(e) => handleChange(side, e.target.value)}
                    onKeyDown={(e) => handleKey(side, e)}
                    onBlur={() => handleBlur(side)}
                    className="w-12 h-8 border border-gray-200 rounded-sm text-center text-xs focus:ring-1 focus:ring-blue-400 focus:border-blue-400 outline-none transition-all"
                    />
                    <span className="text-[9px] text-gray-400 block text-center mt-1 uppercase">{side}</span>
                </div>
                ))}

                <div className="flex flex-col items-center">
                <button
                    onClick={() => setLinked(!linked)}
                    className={`h-8 w-8 flex items-center justify-center rounded-sm border transition-colors ${linked ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-gray-200 text-gray-400 hover:border-gray-400'}`}
                >
                    {linked ? <Link className="w-3.5 h-3.5" /> : <Link2Off className="w-3.5 h-3.5" />}
                </button>
                <span className="text-[9px] text-gray-400 mt-1 uppercase font-bold px-1">px</span>
                </div>
            </div>
        </div>
    );
};

export default ResponsiveBoxControl;
