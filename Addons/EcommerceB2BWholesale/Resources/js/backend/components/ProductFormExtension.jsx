import { useEffect, useState } from "react";
import axios from "axios";

import { apiUrl } from "@/shared/utils/apiUrl";

import B2BWholesaleProductSection from "./B2BWholesaleProductSection";
import { b2bWholesaleService } from "../services/b2bWholesaleService";

export default function ProductFormExtension({ portal = "admin", ...props }) {
    const [configuration, setConfiguration] = useState({ enabled: portal !== "seller" });

    useEffect(() => {
        if (portal === "seller") {
            let active = true;
            axios.get(apiUrl("/api/v1/seller/b2b-wholesale/product-form"), { withCredentials: true })
                .then(({ data }) => { if (active) setConfiguration(data.data || { enabled: false }); })
                .catch(() => { if (active) setConfiguration({ enabled: false }); });
            return () => { active = false; };
        }
        let active = true;
        b2bWholesaleService.availability().then(({ data }) => {
            if (active) setConfiguration(data.data?.product_form || { enabled: true });
        }).catch(() => {});
        return () => { active = false; };
    }, [portal]);

    if (!configuration.enabled) return null;
    return <B2BWholesaleProductSection {...props} portal={portal} configuration={configuration} />;
}
