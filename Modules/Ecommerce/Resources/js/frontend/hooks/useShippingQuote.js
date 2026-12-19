import { useEffect, useRef, useState } from "react";

import { ecommerceStorefrontService } from "../services/ecommerceStorefrontService";

/** Delivery charge of a product or of cart items for an area. Null until known; `payload` null asks nothing. */
export default function useShippingQuote(payload, areaId) {
    const [quote, setQuote] = useState(null);
    const requestId = useRef(0);
    const body = payload && areaId ? JSON.stringify({ ...payload, location_id: areaId }) : "";

    useEffect(() => {
        const current = ++requestId.current;
        if (!body) {
            setQuote(null);
            return undefined;
        }
        // Waits a moment so stepping the quantity asks once.
        const timer = setTimeout(() => {
            ecommerceStorefrontService.shippingQuote(JSON.parse(body))
                .then(({ data }) => current === requestId.current && setQuote(data.data))
                .catch(() => current === requestId.current && setQuote(null));
        }, 250);

        return () => clearTimeout(timer);
    }, [body]);

    return quote;
}
