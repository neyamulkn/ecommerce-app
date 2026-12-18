import SearchableSelect from "@backend/components/input/SearchableSelect";
import { getBrowserTimezone, timezoneOptions } from "@frontend/utils/frontendDateTimeFormat";

export default function TimezoneSelect({ value = "", onChange, error = false }) {
    const browserTimezone = getBrowserTimezone();
    const options = browserTimezone && !timezoneOptions.some((option) => option.value === browserTimezone)
        ? [{ value: browserTimezone, label: browserTimezone.replaceAll("_", " ").replaceAll("/", " / ") }, ...timezoneOptions]
        : timezoneOptions;

    return (
        <SearchableSelect
            value={value}
            options={options}
            onChange={onChange}
            placeholder="Use device timezone"
            searchPlaceholder="Search timezone..."
            emptyText="No timezone found"
            clearable
            className={`mt-1.5 min-h-12 rounded-xl border-slate-200 px-3.5 py-3 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 ${
                error ? "border-rose-400 bg-rose-50" : ""
            }`}
        />
    );
}
