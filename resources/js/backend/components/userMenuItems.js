import { Bell, Settings, UserRound } from "lucide-react";

import { ROUTES } from "@backend/lib/routes";

export function getUserMenuItems(user, can) {
    return [
        user?.id
            ? {
                  label: "My Profile",
                  icon: UserRound,
                  to: ROUTES.profile,
              }
            : null,
        can("settings")
            ? {
                  label: "Settings",
                  icon: Settings,
                  to: ROUTES.setting.list,
              }
            : null,
        can("notifications")
            ? {
                  label: "Notifications",
                  icon: Bell,
                  to: ROUTES.notifications,
              }
            : null,
    ].filter(Boolean);
}
