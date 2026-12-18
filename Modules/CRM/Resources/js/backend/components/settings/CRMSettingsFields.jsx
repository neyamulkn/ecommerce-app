import { Card, CardContent } from "@backend/components/ui/card";
import { Input } from "@backend/components/ui/input";
import { Switch } from "@backend/components/ui/switch";

export function SettingsCard({ title, description, children }) {
    return (
        <Card className="rounded-xl border-slate-200 bg-white shadow-sm">
            <CardContent className="p-5">
                <div className="border-b border-slate-100 pb-4">
                    <h2 className="text-base font-semibold text-slate-950">{title}</h2>
                    {description ? <p className="mt-1 text-sm leading-5 text-muted-foreground">{description}</p> : null}
                </div>
                <div className="mt-5 space-y-4">{children}</div>
            </CardContent>
        </Card>
    );
}

export function Toggle({ label, value, onChange, embedded = false }) {
    return (
        <label className={`flex min-h-11 items-center justify-between gap-3 bg-white px-3 py-2 text-sm font-medium ${
            embedded ? "" : "rounded-md border border-slate-200 shadow-xs"
        }`}>
            <span>{label}</span>
            <Switch checked={Boolean(value)} onCheckedChange={onChange} title={label} />
        </label>
    );
}

export function NumberField({ label, value, onChange, allowEmpty = false, min, step = 1, placeholder }) {
    return (
        <label className="grid gap-1.5 text-sm font-medium">
            <span className="text-slate-700">{label}</span>
            <Input className="h-10 border-slate-200 bg-white" type="number" min={min} step={step} placeholder={placeholder} value={value ?? (allowEmpty ? "" : 0)} onChange={(event) => onChange(allowEmpty && event.target.value === "" ? null : Number(event.target.value))} />
        </label>
    );
}

export function ColorField({ value, onChange, fallback = "#2563eb" }) {
    const color = isHexColor(value) ? value : fallback;

    return (
        <div className="flex w-[120px] h-10 items-center gap-2 rounded-md border border-slate-200 bg-white px-2">
            <input
                type="color"
                value={color}
                title="Choose color"
                onChange={(event) => onChange(event.target.value)}
                className="h-8 w-10 shrink-0 cursor-pointer rounded border bg-background p-0.5"
            />
            <span className="min-w-0 truncate text-xs font-medium text-muted-foreground">{color}</span>
        </div>
    );
}

export function SelectField({ label, value, options, onChange, emptyLabel = "Select" }) {
    return (
        <label className="grid gap-1.5 text-sm font-medium">
            <span className="text-slate-700">{label}</span>
            <select
                value={value || ""}
                onChange={(event) => onChange(event.target.value)}
                className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm outline-none transition focus:border-primary"
            >
                <option value="">{emptyLabel}</option>
                {options.map((option) => (
                    <option key={option.id || option.key} value={option.key}>{option.name}</option>
                ))}
            </select>
        </label>
    );
}

export function CheckboxGroup({ label, value = [], options = [], onChange }) {
    const selected = Array.isArray(value) ? value : [];

    const toggle = (optionValue) => {
        onChange(selected.includes(optionValue)
            ? selected.filter((item) => item !== optionValue)
            : [...selected, optionValue]);
    };

    return (
        <div className="grid gap-1.5 text-sm font-medium md:col-span-2">
            <span className="text-slate-700">{label}</span>
            <div className="flex flex-wrap gap-2 rounded-md border border-slate-200 bg-white p-2">
                {options.map((option) => (
                    <label key={option.value} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm">
                        <input
                            type="checkbox"
                            checked={selected.includes(option.value)}
                            disabled={option.disabled}
                            onChange={() => toggle(option.value)}
                            className="rounded border-slate-300"
                        />
                        <span className={option.disabled ? "text-slate-400" : "text-slate-700"}>{option.label}</span>
                    </label>
                ))}
            </div>
        </div>
    );
}

function isHexColor(value) {
    return /^#[0-9a-f]{6}$/i.test(String(value || ""));
}
