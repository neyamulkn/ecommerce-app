import { CalendarDays, Check } from "lucide-react";
import { ToggleButton } from "@backend/components/input/toggle";

const days = [
    { value: 1, short: "Mon", label: "Monday" },
    { value: 2, short: "Tue", label: "Tuesday" },
    { value: 3, short: "Wed", label: "Wednesday" },
    { value: 4, short: "Thu", label: "Thursday" },
    { value: 5, short: "Fri", label: "Friday" },
    { value: 6, short: "Sat", label: "Saturday" },
    { value: 7, short: "Sun", label: "Sunday" },
];

export default function SendingScheduleFields({ value, onChange }) {
    const selectedDays = Array.isArray(value?.operating_days)
        ? value.operating_days.map(Number)
        : days.map(({ value: day }) => day);
    const hoursEnabled = Boolean(value?.sending_hours_enabled);
    const toggleDay = (day) => {
        const selected = selectedDays.includes(day);

        if (selected && selectedDays.length === 1) {
            return;
        }

        onChange(
            "operating_days",
            selected
                ? selectedDays.filter((item) => item !== day)
                : [...selectedDays, day].sort((a, b) => a - b),
        );
    };

    return (
        <div className="space-y-3">
            <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-violet-100 text-violet-700">
                            <CalendarDays className="size-4" />
                        </span>
                        <div>
                            <p className="text-sm font-semibold text-slate-800">
                                Operating days
                                <span className="ml-1 text-rose-600" aria-hidden="true">*</span>
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">
                                {selectedDays.length} days selected
                            </p>
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        {days.map((day) => {
                            const selected = selectedDays.includes(day.value);

                            return (
                                <button
                                    key={day.value}
                                    type="button"
                                    aria-label={day.label}
                                    aria-pressed={selected}
                                    onClick={() => toggleDay(day.value)}
                                    className={`flex h-9 min-w-[56px] items-center justify-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition ${
                                        selected
                                            ? "border-emerald-300 bg-emerald-50 text-emerald-700 shadow-sm"
                                            : "border-slate-200 bg-slate-50 text-slate-500 hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700"
                                    }`}
                                >
                                    {selected ? (
                                        <Check className="size-3.5" strokeWidth={2.5} />
                                    ) : null}
                                    <span>{day.short}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                <button
                    type="button"
                    role="switch"
                    aria-checked={hoursEnabled}
                    className="flex w-full cursor-pointer items-center justify-between gap-4 px-4 py-3 text-left transition hover:bg-white/70"
                    onClick={() => onChange("sending_hours_enabled", !hoursEnabled)}
                >
                    <span className="min-w-0">
                        <span className="block text-sm font-semibold text-slate-800">
                            Set daily sending hours
                        </span>
                        <span className="mt-0.5 block text-xs leading-5 text-slate-500">
                            Send only between these times on selected operating days.
                        </span>
                    </span>
                    <ToggleButton
                        isActive={hoursEnabled}
                        onClick={(active) => onChange("sending_hours_enabled", active)}
                        tooltip={false}
                    />
                </button>

                {hoursEnabled ? (
                    <div className="border-t border-slate-200 p-4">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <TimeField
                                label="Daily sending starts at"
                                value={value?.sending_hours_start || "09:00"}
                                onChange={(nextValue) =>
                                    onChange("sending_hours_start", nextValue)
                                }
                            />
                            <TimeField
                                label="Daily sending stops at"
                                value={value?.sending_hours_end || "21:00"}
                                onChange={(nextValue) => onChange("sending_hours_end", nextValue)}
                            />
                        </div>
                    </div>
                ) : null}
            </div>
        </div>
    );
}

function TimeField({ label, value, onChange }) {
    return (
        <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">
                {label}
                <span className="ml-1 text-rose-600" aria-hidden="true">*</span>
            </span>
            <input
                type="time"
                required
                className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
                value={value}
                onChange={(event) => onChange(event.target.value)}
            />
        </label>
    );
}
