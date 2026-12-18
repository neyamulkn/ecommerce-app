import { Check, ChevronDown } from "lucide-react";
import { memo, useEffect, useMemo, useRef, useState } from "react";

function DescriptiveSelect({
    label,
    value = "",
    options = [],
    placeholder = "Select option",
    disabled = false,
    className = "",
    optionClassName = "",
    onChange,
}) {
    const wrapperRef = useRef(null);
    const [open, setOpen] = useState(false);
    const preparedOptions = useMemo(() => prepareOptions(options), [options]);
    const selectedValue = value ? String(value) : "";
    const selectedOption = preparedOptions.find((option) => option.value === selectedValue);

    useEffect(() => {
        if (!open) return undefined;

        const closeOnOutsideClick = (event) => {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
                setOpen(false);
            }
        };

        document.addEventListener("mousedown", closeOnOutsideClick);
        return () => document.removeEventListener("mousedown", closeOnOutsideClick);
    }, [open]);

    const selectOption = (option) => {
        onChange?.(option.value, option);
        setOpen(false);
    };

    return (
        <div ref={wrapperRef} className={`relative w-full ${className}`}>
            {label ? <div className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div> : null}
            <button
                type="button"
                title={selectedOption?.label || placeholder}
                disabled={disabled}
                className={`flex w-full items-start justify-between gap-3 rounded border bg-white px-3 py-2 text-left transition ${
                    disabled ? "cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400" : open ? "border-primary ring-2 ring-primary/10" : "border-slate-300 hover:border-slate-400"
                }`}
                onClick={() => !disabled && setOpen((current) => !current)}
            >
                <span className="min-w-0">
                    <span className={`block text-sm font-medium ${selectedOption ? "text-slate-900" : "text-slate-400"}`}>
                        {selectedOption?.label || placeholder}
                    </span>
                    {selectedOption?.description ? (
                        <span className="mt-0.5 block text-xs leading-5 text-slate-500">{selectedOption.description}</span>
                    ) : null}
                </span>
                <ChevronDown size={16} className={`mt-1 shrink-0 text-slate-500 transition ${open ? "rotate-180" : ""}`} />
            </button>

            {open ? (
                <div className="absolute z-50 mt-1 w-full overflow-hidden rounded border border-slate-200 bg-white shadow-lg">
                    <div className="max-h-72 overflow-y-auto py-1">
                        {preparedOptions.length ? preparedOptions.map((option) => {
                            const selected = option.value === selectedValue;

                            return (
                                <button
                                    key={option.value}
                                    type="button"
                                    title={option.label}
                                    className={`flex w-full items-start gap-3 px-3 py-2 text-left transition ${selected ? "bg-primary/5" : "hover:bg-slate-50"} ${optionClassName}`}
                                    onMouseDown={(event) => event.preventDefault()}
                                    onClick={() => selectOption(option)}
                                >
                                    <span className={`mt-1 flex size-4 shrink-0 items-center justify-center rounded-full border ${selected ? "border-primary" : "border-slate-300"}`}>
                                        {selected ? <span className="size-2 rounded-full bg-primary" /> : null}
                                    </span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block text-sm font-medium text-slate-900">{option.label}</span>
                                        {option.description ? (
                                            <span className="mt-0.5 block text-xs leading-5 text-slate-500">{option.description}</span>
                                        ) : null}
                                    </span>
                                    {selected ? <Check size={15} className="mt-1 shrink-0 text-primary" /> : null}
                                </button>
                            );
                        }) : (
                            <div className="px-3 py-4 text-center text-sm text-slate-400">No options found.</div>
                        )}
                    </div>
                </div>
            ) : null}
        </div>
    );
}

function prepareOptions(options = []) {
    return options.map((option) => ({
        ...option,
        value: String(option?.value ?? ""),
        label: String(option?.label ?? ""),
        description: option?.description ?? "",
    }));
}

export default memo(DescriptiveSelect);
