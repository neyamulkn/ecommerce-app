import { useMemo } from "react";

import { formatDateTime as adminFormatDateTime } from "@backend/utils/adminDateTimeFormat";

import { useSellerAuth } from "./SellerAuthContext";

export default function useSellerDateTime() {
    const { seller } = useSellerAuth();
    const timezone = seller?.user?.timezone || null;

    return useMemo(() => {
        const settings = timezone ? { business_timezone: timezone } : {};
        const formatDateTime = (value, format = null, mode = "datetime") =>
            adminFormatDateTime(value, format, mode, settings);

        return {
            formatDateTime,
            formatDate: (value, format = null) => formatDateTime(value, format, "date"),
        };
    }, [timezone]);
}
