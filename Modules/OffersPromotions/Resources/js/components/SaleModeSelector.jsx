import { Archive, CalendarClock, CheckCircle2, Zap } from "lucide-react";

const icons = {
  standard: CalendarClock,
  flash: Zap,
  clearance: Archive,
};

export default function SaleModeSelector({
  value,
  options = [],
  onChange,
  error = "",
  disabled = false,
  showLabel = true,
  label = "Sale behavior",
}) {
  const selectedOption = options.find((option) => option.value === value);

  return (
    <div>
      {showLabel ? (
        <p className="mb-2 text-sm font-medium text-slate-700">
          {label} <span className="text-red-500">*</span>
        </p>
      ) : null}
      <div
        className="grid gap-2 sm:grid-cols-3"
        role="radiogroup"
        aria-label={label}
      >
        {options.map((option) => {
          const Icon = icons[option.value] || CalendarClock;
          const selected = option.value === value;

          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={disabled}
              onClick={() => onChange(option.value)}
              className={`flex min-h-24 items-start gap-3 rounded-xl border p-3 text-left transition focus:outline-none focus:ring-2 focus:ring-blue-200 disabled:cursor-not-allowed disabled:opacity-60 ${
                selected
                  ? "border-blue-500 bg-blue-50 text-blue-950"
                  : "border-slate-200 bg-white text-slate-800 hover:border-blue-300 hover:bg-slate-50"
              }`}
            >
              <span
                className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg ${
                  selected
                    ? "bg-blue-600 text-white"
                    : "bg-slate-100 text-slate-500"
                }`}
              >
                <Icon className="size-4" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold">
                  {option.label}
                </span>
                <span className="mt-1 block text-xs leading-5 text-slate-500">
                  {option.description}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      {selectedOption?.behaviors?.length ? (
        <div
          key={selectedOption.value}
          role="status"
          className="mt-3 rounded-xl bg-blue-50 px-4 py-3 text-blue-950"
        >
          <p className="text-sm font-semibold">What changes</p>
          <ul className="mt-2 grid gap-2 text-xs leading-5 sm:grid-cols-2">
            {selectedOption.behaviors.map((behavior) => (
              <li key={behavior} className="flex items-start gap-2">
                <CheckCircle2
                  className="mt-0.5 size-4 shrink-0 text-blue-600"
                  aria-hidden="true"
                />
                <span>{behavior}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {error ? (
        <p className="mt-2 text-sm text-red-600" role="alert">
          {Array.isArray(error) ? error[0] : error}
        </p>
      ) : null}
    </div>
  );
}

export function sortBenefitsForMode(
  benefits = [],
  modes = [],
  mode = "standard",
) {
  const recommended =
    modes.find((option) => option.value === mode)?.recommended_benefits || [];
  const positions = new Map(recommended.map((value, index) => [value, index]));

  return [...benefits].sort((left, right) => {
    const leftPosition = positions.get(left.value) ?? Number.MAX_SAFE_INTEGER;
    const rightPosition = positions.get(right.value) ?? Number.MAX_SAFE_INTEGER;
    return leftPosition - rightPosition;
  });
}
