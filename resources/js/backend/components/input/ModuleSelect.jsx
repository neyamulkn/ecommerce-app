import { useEffect, useMemo, useState } from "react";

import api from "@backend/api/axios";
import MultiSelectDropdown from "@backend/components/input/MultiSelectDropdown";

let cachedModuleOptions = null;
let moduleOptionsRequest = null;
const EMPTY_OPTIONS = [];

function loadModuleOptions() {
    if (cachedModuleOptions) return Promise.resolve(cachedModuleOptions);

    if (!moduleOptionsRequest) {
        moduleOptionsRequest = api.get("/modules/options")
            .then((response) => {
                cachedModuleOptions = normalizeModuleOptions(response.data?.data || []);
                return cachedModuleOptions;
            })
            .finally(() => {
                moduleOptionsRequest = null;
            });
    }

    return moduleOptionsRequest;
}


export function useModuleOptions(config = {}) {
    const enabled = config.enabled ?? true;
    const fallbackOptions = Array.isArray(config) ? config : config.fallbackOptions || EMPTY_OPTIONS;
    const customOptions = Array.isArray(config?.customOptions) ? config.customOptions : EMPTY_OPTIONS;
    const baseOptions = useMemo(
        () => mergeModuleOptions(fallbackOptions, customOptions, cachedModuleOptions || []),
        [customOptions, fallbackOptions],
    );
    const [options, setOptions] = useState(baseOptions);
    const [loading, setLoading] = useState(enabled && !cachedModuleOptions);

    useEffect(() => {
        let active = true;

        if (!enabled) {
            setOptions(baseOptions);
            setLoading(false);

            return () => {
                active = false;
            };
        }

        loadModuleOptions()
            .then((items) => {
                if (active) {
                    setOptions(mergeModuleOptions(fallbackOptions, customOptions, items));
                }
            })
            .catch(() => {
                if (active) setOptions((current) => current.length ? current : baseOptions);
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, [baseOptions, customOptions, enabled, fallbackOptions]);

    return { options, loading };
}

export default function ModuleSelect({
    customOptions,
    fallbackOptions = EMPTY_OPTIONS,
    includeCustom: _includeCustom,
    includeInstalled: _includeInstalled,
    multiple = false,
    options: providedOptions,
    scopePath: _scopePath,
    value,
    onChange,
    placeholder = "Select module",
    className = "flex min-h-10 w-full items-center justify-between gap-2 rounded-md border bg-white px-3 py-2 text-left text-sm",
    ...props
}) {
    const { options: loadedOptions, loading } = useModuleOptions({
        customOptions,
        enabled: !providedOptions,
        fallbackOptions,
    });
    const [selectedValue, setSelectedValue] = useState(() => String(value ?? ""));
    const options = providedOptions ? normalizeModuleOptions(providedOptions) : loadedOptions;
    const normalizedOptions = useMemo(() => {
        const currentValues = (multiple ? value || [] : [value]).filter(Boolean).map(String);
        const missing = currentValues
            .filter((item) => !options.some((option) => String(option.value) === item))
            .map((item) => ({ value: item, label: item.replace(/[-_]/g, " ") }));

        return mergeModuleOptions(missing, options);
    }, [multiple, options, value]);

    useEffect(() => {
        if (!multiple) setSelectedValue(String(value ?? ""));
    }, [multiple, value]);

    if (multiple) {
        return (
            <MultiSelectDropdown
                value={value || []}
                options={normalizedOptions}
                placeholder={loading ? "Loading modules..." : placeholder}
                onChange={onChange}
                {...props}
            />
        );
    }

    return (
        <select
            value={selectedValue}
            className={className}
            disabled={loading || props.disabled}
            onChange={(event) => {
                const nextValue = event.target.value;
                setSelectedValue(nextValue);
                onChange?.(nextValue);
            }}
            required={props.required}
            title={props.title || placeholder}
        >
            <option value="">{loading ? "Loading modules..." : placeholder}</option>
            {normalizedOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
            ))}
        </select>
    );
}

function normalizeModuleOptions(options = []) {
    return options
        .map((option) => {
            const value = String(option?.value ?? option?.slug ?? option?.key ?? "").trim();

            return value ? {
                ...option,
                value,
                label: option?.label || option?.name || formatModuleLabel(value),
            } : null;
        })
        .filter(Boolean);
}

function mergeModuleOptions(...groups) {
    const modules = new Map();

    groups.flatMap((group) => normalizeModuleOptions(group)).forEach((module) => {
        if (!modules.has(module.value)) {
            modules.set(module.value, module);
        }
    });

    return Array.from(modules.values());
}

function formatModuleLabel(moduleKey) {
    return String(moduleKey || "")
        .replace(/[_-]/g, " ")
        .replace(/\b\w/g, (char) => char.toUpperCase());
}
