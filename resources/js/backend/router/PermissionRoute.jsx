import useCan from "@backend/hooks/useCan";
import Forbidden from "@backend/pages/Forbidden";

export default function PermissionRoute({ permission, children }) {
    const can = useCan();

    const hasPermission = permission && typeof permission === "object" && !Array.isArray(permission)
        ? (permission.allOf || []).every((key) => can(key))
            && (!(permission.anyOf || []).length || permission.anyOf.some((key) => can(key)))
        : Array.isArray(permission)
            ? permission.some((key) => can(key))
            : can(permission);

    if (hasPermission) {
        return children;
    }

    return <Forbidden />;
}
