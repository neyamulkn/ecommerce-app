import useCan from "@backend/hooks/useCan";

export default function Can({ permission, children, fallback = null }) {
    const can = useCan();

    return can(permission) ? children : fallback;
}
