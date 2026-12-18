import { useCallback } from "react";

import { useSellerAuth } from "./SellerAuthContext";

export default function useSellerCan() {
    const { seller } = useSellerAuth();

    return useCallback((permission) => {
        if (!permission) return true;
        if (seller?.is_owner) return true;

        const permissionKeys = seller?.permission_keys || [];
        return permissionKeys.includes("*") || permissionKeys.includes(permission);
    }, [seller]);
}
