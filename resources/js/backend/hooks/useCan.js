import { useCallback } from "react";

import { useAuth } from "@backend/contexts/AuthContext";

export default function useCan() {
    const { user } = useAuth();

    return useCallback(
        (permission) => {
            if (!permission) {
                return true;
            }

            if (user?.is_super_admin) {
                return true;
            }

            const permissionKeys = user?.permission_keys || [];

            return permissionKeys.includes("*") || permissionKeys.includes(permission);
        },
        [user]
    );
}
