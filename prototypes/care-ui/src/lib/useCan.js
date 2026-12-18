// Same as the core project's resources/js/backend/hooks/useCan.js — line for line.
// Only the useAuth import differs: here lib/auth.js (demo), in the real build '@backend/contexts/AuthContext'.
//   const can = useCan();  can('pharmacy-dues-collect')  → true / false
// Screens check permission KEYS only (lib/permissions.js), never role names. Rules: docs/cross/ui-by-permission.md.
import { useCallback } from 'react';

import { useAuth } from './auth';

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

            return permissionKeys.includes('*') || permissionKeys.includes(permission);
        },
        [user]
    );
}
