import { useCallback, useEffect, useState } from "react";

import { ecommerceStorefrontService } from "../services/ecommerceStorefrontService";

const STORAGE_KEY = "ecommerce_delivery_area";
const CHANGED = "ecommerce:delivery-area-changed";

let areasRequest = null;

/** Countries and areas the store delivers to; asked once per visit. Empty when the store has no shipping zones. */
const loadAreas = () => {
    areasRequest ??= ecommerceStorefrontService.deliveryAreas()
        .then(({ data }) => data.data)
        .catch(() => {
            areasRequest = null;
            return { countries: [] };
        });

    return areasRequest;
};

/** An area id is usable on its own, except for a country that has areas to choose from. */
const isKnownArea = (countries, id) => countries.some((country) =>
    country.areas.length ? country.areas.some((area) => area.id === id) : country.id === id);

export const rememberDeliveryArea = (id) => {
    if (id) localStorage.setItem(STORAGE_KEY, String(id));
    else localStorage.removeItem(STORAGE_KEY);
    window.dispatchEvent(new CustomEvent(CHANGED));
};

/** Where this visitor wants deliveries, shared by the product page, cart and checkout. */
export default function useDeliveryArea() {
    const [options, setOptions] = useState(null);
    const [storedId, setStoredId] = useState(() => Number(localStorage.getItem(STORAGE_KEY)) || null);

    useEffect(() => {
        let active = true;
        loadAreas().then((data) => active && setOptions(data));
        const sync = () => setStoredId(Number(localStorage.getItem(STORAGE_KEY)) || null);
        window.addEventListener(CHANGED, sync);

        return () => {
            active = false;
            window.removeEventListener(CHANGED, sync);
        };
    }, []);

    const countries = options?.countries || [];
    const setAreaId = useCallback((id) => rememberDeliveryArea(id), []);

    return {
        loaded: options !== null,
        countries,
        defaultCountryId: options?.default_country_id || null,
        areaId: storedId && isKnownArea(countries, storedId) ? storedId : null,
        setAreaId,
    };
}
