import { useEffect, useState } from "react";

const pad = (value) => String(value).padStart(2, "0");

/** HH:MM:SS boxes counting down to `target` (a Date). Days fold into the hours. `dark` for coloured backgrounds. */
export default function Countdown({ target, label = "", dark = false }) {
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 1000);

        return () => window.clearInterval(timer);
    }, []);

    const left = Math.max(0, Math.floor(((target?.getTime?.() || 0) - now) / 1000));
    const parts = [Math.floor(left / 3600), Math.floor((left % 3600) / 60), left % 60];
    const box = dark ? "bg-white/15 text-white" : "bg-slate-900 text-white";

    return (
        <div className={`flex items-center gap-2 text-xs font-semibold ${dark ? "text-white/80" : "text-slate-500"}`} aria-label={`${label} ${parts.map(pad).join(":")}`}>
            {label}
            {parts.map((part, index) => (
                <span key={index} className="flex items-center gap-1">
                    <span className={`grid h-7 min-w-7 place-items-center rounded-md px-1 text-xs font-extrabold tabular-nums sm:h-8 sm:min-w-8 sm:px-1.5 sm:text-sm ${box}`}>{pad(part)}</span>
                    {index < 2 ? <span className={`font-extrabold ${dark ? "text-white" : "text-slate-900"}`}>:</span> : null}
                </span>
            ))}
        </div>
    );
}
