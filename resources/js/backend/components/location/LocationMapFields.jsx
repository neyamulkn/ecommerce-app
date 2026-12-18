import { useEffect, useState } from "react";

import { buildLocationMapUrl, isValidGoogleMapsEmbedUrl } from '@/shared/utils/locationMap';

import { formatLocationPath } from "./LocationPicker";

const defaultInputClass = "common-input-text min-h-10 w-full rounded-br8 border border-cGray200 bg-white px-3 py-2 text-sm leading-5 outline-none transition-all duration-200 focus:border-cPrimary600 dark:border-cDarkCharcoal dark:bg-cDarkView";

const clampNumber = (value, min, max, fallback) => {
    const number = Number(value);

    if (!Number.isFinite(number)) return fallback;
    return Math.min(max, Math.max(min, number));
};

const formatLocationQuery = (location) => formatLocationPath(location)
    .split("/")
    .map((item) => item.trim())
    .filter(Boolean)
    .reverse()
    .join(", ");

export const buildLocationMapQuery = ({ realAddress, selectedLocation, placeName = "" }) => {
    const address = String(realAddress || "").trim();
    const locationQuery = formatLocationQuery(selectedLocation);

    return [String(placeName || "").trim(), address, locationQuery].filter(Boolean).join(", ");
};

export { isValidGoogleMapsEmbedUrl };

export const buildLocationMapSrc = ({ mapSource, realAddress, selectedLocation, mapEmbedUrl, mapZoom, placeName = "" }) => {
    return buildLocationMapUrl({
        source: mapSource || 'address',
        embedUrl: mapEmbedUrl,
        query: buildLocationMapQuery({ realAddress, selectedLocation, placeName: mapSource === "name" ? placeName : "" }),
        zoom: mapZoom,
    });
};

/** With `placeName` given (`placeLabel` names what it is), the map can also search by that name. */
export default function LocationMapFields({
    value,
    selectedLocation,
    onChange,
    errors = {},
    inputClassName = defaultInputClass,
    placeName = null,
    placeLabel = "Name",
}) {
    const [mapSource, setMapSource] = useState(value?.map_source || "address");
    const mapZoom = clampNumber(value?.map_zoom, 1, 22, 13);
    const mapHeight = clampNumber(value?.map_height, 180, 700, 320);
    const mapEmbedUrl = value?.map_embed_url || "";
    const nameSearch = mapSource === "name" ? placeName : "";
    const mapQuery = buildLocationMapQuery({
        realAddress: value?.real_address,
        selectedLocation,
        placeName: nameSearch,
    });
    const hasRealAddress = String(value?.real_address || "").trim() !== "";
    const hasSelectedLocation = Boolean(selectedLocation?.id || selectedLocation?.name);
    const hasPreviewInput = mapSource === "embed" ? mapEmbedUrl.trim() !== "" : hasSelectedLocation || hasRealAddress || String(nameSearch || "").trim() !== "";
    const hasInvalidEmbedUrl = mapSource === "embed" && mapEmbedUrl.trim() !== "" && !isValidGoogleMapsEmbedUrl(mapEmbedUrl);
    const mapSrc = buildLocationMapSrc({
        mapSource,
        realAddress: value?.real_address,
        selectedLocation,
        mapEmbedUrl,
        mapZoom,
        placeName: nameSearch,
    });

    const setField = (field, nextValue) => {
        onChange?.(field, nextValue);
    };

    useEffect(() => {
        setMapSource(value?.map_source || "address");
    }, [value?.map_source]);

    const updateMapSource = (nextValue) => {
        setMapSource(nextValue);
        setField("map_source", nextValue);
    };

    return (
        <div className="space-y-4">
            <label className="block space-y-1.5">
                <span className="text-fs14 font-medium text-cGray700 dark:text-cGray300">Map Source</span>
                <select
                    key={`map-source-${mapSource}`}
                    name="map_source"
                    className={inputClassName}
                    defaultValue={mapSource}
                    onChange={(event) => updateMapSource(event.target.value)}
                >
                    {placeName !== null ? <option value="name">{placeLabel} Search (listed on Google Maps)</option> : null}
                    <option value="address">Location / Address Search</option>
                    <option value="embed">Embed URL</option>
                </select>
                {mapSource === "name" ? <span className="block text-xs text-cTextLightGray">Check the preview shows its pin. If Google doesn't know this name, it shows other places nearby: use Location / Address Search instead.</span> : null}
                {errors.map_source ? <span className="block text-xs text-red-600">{errors.map_source}</span> : null}
            </label>

            {mapSource === "embed" ? (
                <label className="block space-y-1.5">
                    <span className="text-fs14 font-medium text-cGray700 dark:text-cGray300">Google Maps Embed URL</span>
                    <textarea
                        name="map_embed_url"
                        rows={3}
                        className={inputClassName}
                        value={mapEmbedUrl}
                        onChange={(event) => setField("map_embed_url", event.target.value)}
                        placeholder="https://www.google.com/maps/embed?..."
                    />
                    {errors.map_embed_url ? <span className="block text-xs text-red-600">{errors.map_embed_url}</span> : null}
                    {hasInvalidEmbedUrl ? <span className="block text-xs text-red-600">Enter a valid Google Maps embed URL.</span> : null}
                </label>
            ) : (
                <label className="block space-y-1.5">
                    <span className="text-fs14 font-medium text-cGray700 dark:text-cGray300">Street / Place Address</span>
                    <input
                        name="real_address"
                        className={inputClassName}
                        value={value?.real_address || ""}
                        onChange={(event) => setField("real_address", event.target.value)}
                        placeholder="House 12, Road 5, Dhanmondi"
                    />
                    {errors.real_address ? <span className="block text-xs text-red-600">{errors.real_address}</span> : null}
                </label>
            )}

            {hasPreviewInput && mapSrc ? (
                <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <span className="block text-fs14 font-medium text-cGray700 dark:text-cGray300">Map Preview</span>
                        
                    </div>

                    <div className={`grid gap-4 ${mapSource !== "embed" ? "md:grid-cols-2" : ""}`}>
                        <label className="block space-y-1.5">
                            <span className="flex items-center justify-between text-fs14 font-medium text-cGray700 dark:text-cGray300">
                                <span>Map Height</span>
                                <span className="text-xs text-cTextLightGray">{mapHeight}px</span>
                            </span>
                            <input
                                name="map_height"
                                type="range"
                                min="180"
                                max="700"
                                step="20"
                                className="w-full"
                                value={mapHeight}
                                onChange={(event) => setField("map_height", event.target.value)}
                            />
                            {errors.map_height ? <span className="block text-xs text-red-600">{errors.map_height}</span> : null}
                        </label>

                        {mapSource !== "embed" ? (
                            <label className="block space-y-1.5">
                                <span className="flex items-center justify-between text-fs14 font-medium text-cGray700 dark:text-cGray300">
                                    <span>Zoom</span>
                                    <span className="text-xs text-cTextLightGray">{mapZoom}</span>
                                </span>
                                <input
                                    name="map_zoom"
                                    type="range"
                                    min="1"
                                    max="22"
                                    step="1"
                                    className="w-full"
                                    value={mapZoom}
                                    onChange={(event) => setField("map_zoom", event.target.value)}
                                />
                                {errors.map_zoom ? <span className="block text-xs text-red-600">{errors.map_zoom}</span> : null}
                            </label>
                        ) : null}
                    </div>

                    <iframe
                        title="location-map-preview"
                        src={mapSrc}
                        width="100%"
                        height={mapHeight}
                        loading="lazy"
                        referrerPolicy="no-referrer-when-downgrade"
                        className="block rounded-br8 border border-cGray200 bg-cGray50 dark:border-cDarkCharcoal dark:bg-cDarkView"
                    />

                    <div className="text-xs">
                        {mapSource !== "embed" && mapQuery ? (
                            <p className="min-w-0 flex-1 text-cTextLightGray">
                                <span className="font-medium text-cGray700 dark:text-cGray300">Map search:</span>{" "}
                                <span className="break-words">{mapQuery}</span>
                            </p>
                        ) : null}
                    </div>
                </div>
            ) : null}
        </div>
    );
}
