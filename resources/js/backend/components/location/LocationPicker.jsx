import { Globe, MapPin, Search, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { locationService } from "@backend/services/locationService";

const defaultInputClass = "common-input-text min-h-10 w-full rounded-br8 border border-cGray200 bg-white px-3 py-2 text-sm leading-5 outline-none transition-all duration-200 focus:border-cPrimary600 dark:border-cDarkCharcoal dark:bg-cDarkView";
const errorClass = "mt-1 block text-xs text-red-600";
const emptyLocations = [];
const idValue = (value) => (value === null || value === undefined ? "" : String(value));

export const formatLocationPath = (location) => {
    if (!location) return "";

    const names = [];
    let current = location;
    const seenIds = new Set();

    while (current?.name && !seenIds.has(current.id)) {
        names.unshift(current.name);
        seenIds.add(current.id);
        current = current.parent;
    }

    return names.join(" / ") || location.name || "";
};

const mergeLocations = (...groups) => {
    const map = new Map();

    groups.flat().filter(Boolean).forEach((location) => {
        map.set(String(location.id), location);
    });

    return Array.from(map.values());
};

export default function LocationPicker({
    value,
    onChange,
    module,
    label = "Location",
    name = "location_id",
    placeholder = "Search location...",
    inputClassName = defaultInputClass,
    initialOptions = emptyLocations,
    error = null,
    required = false,
    disabled = false,
    allowClear = true,
    minSearchLength = 2,
    // Offers places from the map (OpenStreetMap) for saving as new locations, with their coordinates.
    allowCreate = false,
}) {
    const [search, setSearch] = useState("");
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [locations, setLocations] = useState(initialOptions || []);
    const [places, setPlaces] = useState(emptyLocations);
    const [placesLoading, setPlacesLoading] = useState(false);
    const [savingPlace, setSavingPlace] = useState(null);
    const [placeError, setPlaceError] = useState("");
    const stableInitialOptions = useMemo(() => initialOptions || emptyLocations, [initialOptions]);

    const selectedLocation = useMemo(
        () => mergeLocations(locations, stableInitialOptions).find((location) => idValue(location.id) === idValue(value)) || null,
        [locations, stableInitialOptions, value],
    );
    const selectedLabel = formatLocationPath(selectedLocation);

    useEffect(() => {
        setLocations((current) => mergeLocations(current, stableInitialOptions));
    }, [stableInitialOptions]);

    useEffect(() => {
        if (disabled) return undefined;

        const searchTerm = search.trim();

        if (searchTerm.length > 0 && searchTerm.length < minSearchLength) {
            setLocations(stableInitialOptions);
            setLoading(false);
            return undefined;
        }

        const timer = window.setTimeout(async () => {
            setLoading(true);

            try {
                const response = await locationService.options({
                    module: module || undefined,
                    search: searchTerm || undefined,
                    include_id: value || undefined,
                    limit: 25,
                });
                setLocations((current) => mergeLocations(response.data?.data?.locations || [], current, stableInitialOptions));
            } catch {
                setLocations((current) => mergeLocations(current, stableInitialOptions));
            } finally {
                setLoading(false);
            }
        }, 250);

        return () => window.clearTimeout(timer);
    }, [disabled, minSearchLength, module, search, stableInitialOptions, value]);

    useEffect(() => {
        const searchTerm = search.trim();
        setPlaceError("");

        if (!allowCreate || !open || searchTerm.length < 3) {
            setPlaces(emptyLocations);
            setPlacesLoading(false);
            return undefined;
        }

        let active = true;
        setPlacesLoading(true);
        const timer = window.setTimeout(async () => {
            try {
                const response = await locationService.searchPlaces(searchTerm, module);
                if (active) setPlaces(response.data?.data?.places || emptyLocations);
            } catch {
                if (active) setPlaces(emptyLocations);
            } finally {
                if (active) setPlacesLoading(false);
            }
        }, 600);

        return () => {
            active = false;
            window.clearTimeout(timer);
        };
    }, [allowCreate, module, open, search]);

    const addPlace = async (place) => {
        setSavingPlace(place.label);
        setPlaceError("");

        try {
            const response = await locationService.createFromPlace(place, module);
            const location = response.data?.data;
            setLocations((current) => mergeLocations([location], current));
            selectLocation(location);
        } catch (requestError) {
            setPlaceError(requestError.response?.data?.message || "Could not save this place.");
        } finally {
            setSavingPlace(null);
        }
    };

    const selectLocation = (location) => {
        onChange?.(idValue(location.id), location);
        setSearch("");
        setOpen(false);
    };

    const clearSelection = () => {
        onChange?.("", null);
        setSearch("");
        setOpen(false);
    };

    return (
        <div
            className="space-y-1.5"
            onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) {
                    setOpen(false);
                }
            }}
        >
            {label ? (
                <label className="block text-fs14 font-medium text-cGray700 dark:text-cGray300" htmlFor={`${name}_search`}>
                    {label}
                    {required ? <span className="ml-1 text-red-500">*</span> : null}
                </label>
            ) : null}

            <input
                type="hidden"
                name={name}
                value={idValue(value)}
                required={required}
                data-error={`${label} is required`}
                readOnly
            />

            <div className="relative">
                <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-cTextLightGray" />
                <input
                    id={`${name}_search`}
                    type="text"
                    className={`${inputClassName} pl-9 pr-10`}
                    value={open ? search : selectedLabel}
                    disabled={disabled}
                    onChange={(event) => {
                        setSearch(event.target.value);
                        setOpen(true);
                    }}
                    onFocus={() => {
                        setSearch("");
                        setOpen(true);
                    }}
                    placeholder={selectedLabel || placeholder}
                    autoComplete="off"
                />
                {allowClear && value ? (
                    <button
                        type="button"
                        className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-br8 text-cTextLightGray hover:bg-cGray100 hover:text-cMainBlack dark:hover:bg-cDarkView dark:hover:text-white"
                        onClick={clearSelection}
                    >
                        <X size={15} />
                    </button>
                ) : null}

                {open ? (
                    <div className="absolute left-0 right-0 z-30 mt-1 max-h-72 overflow-y-auto rounded-br8 border border-cGray200 bg-white py-1 shadow-sales-report dark:border-cDarkCharcoal dark:bg-cDarkCard">
                        {search.trim().length > 0 && search.trim().length < minSearchLength ? (
                            <div className="px-3 py-2 text-sm text-cTextLightGray">
                                Type at least {minSearchLength} characters to search.
                            </div>
                        ) : null}
                        {loading ? (
                            <div className="px-3 py-2 text-sm text-cTextLightGray">Loading locations...</div>
                        ) : null}
                        {!loading && search.trim().length >= minSearchLength && locations.length === 0 && !allowCreate ? (
                            <div className="px-3 py-2 text-sm text-cTextLightGray">No locations found.</div>
                        ) : null}
                        {locations.map((location) => (
                            <button
                                key={location.id}
                                type="button"
                                className={`flex w-full items-start gap-2 px-3 py-2 text-left text-sm hover:bg-cGray50 dark:hover:bg-cDarkView ${idValue(location.id) === idValue(value) ? "bg-cGray100 text-cPrimary600 dark:bg-cDarkView" : "text-cMainBlack dark:text-white"}`}
                                onClick={() => selectLocation(location)}
                            >
                                <MapPin size={15} className="mt-0.5 shrink-0 text-cTextLightGray" />
                                <span>
                                    <span className="block font-medium">{location.name}</span>
                                    {formatLocationPath(location) !== location.name ? (
                                        <span className="block text-xs text-cTextLightGray">{formatLocationPath(location)}</span>
                                    ) : null}
                                </span>
                            </button>
                        ))}
                        {allowCreate && search.trim().length >= 3 ? (
                            <div className="border-t border-cGray200 pt-1 dark:border-cDarkCharcoal">
                                <div className="px-3 py-1.5 text-xs font-medium uppercase text-cTextLightGray">Add a new place</div>
                                {placesLoading ? (
                                    <div className="px-3 py-2 text-sm text-cTextLightGray">Searching the map...</div>
                                ) : null}
                                {!placesLoading && places.length === 0 ? (
                                    <div className="px-3 py-2 text-sm text-cTextLightGray">No places found on the map.</div>
                                ) : null}
                                {!placesLoading
                                    ? places.map((place) => (
                                          <button
                                              key={place.label + place.latitude + place.longitude}
                                              type="button"
                                              disabled={savingPlace !== null}
                                              className="flex w-full items-start gap-2 px-3 py-2 text-left text-sm text-cMainBlack hover:bg-cGray50 disabled:opacity-60 dark:text-white dark:hover:bg-cDarkView"
                                              onClick={() => addPlace(place)}
                                          >
                                              <Globe size={15} className="mt-0.5 shrink-0 text-cPrimary600" />
                                              <span>
                                                  <span className="block font-medium">
                                                      {savingPlace === place.label ? "Saving..." : `Add "${place.name}"`}
                                                  </span>
                                                  <span className="block text-xs text-cTextLightGray">{place.label}</span>
                                              </span>
                                          </button>
                                      ))
                                    : null}
                                {placeError ? <div className="px-3 py-2 text-xs text-red-600">{placeError}</div> : null}
                            </div>
                        ) : null}
                    </div>
                ) : null}
            </div>

            {error ? <span className={errorClass}>{error}</span> : null}
            {/* {module ? (
                <Button type="button" variant="outline" asChild className="h-8 px-2 text-xs">
                    <a href={`/admin/locations?module=${module}`}>Manage Locations</a>
                </Button>
            ) : null} */}
        </div>
    );
}
