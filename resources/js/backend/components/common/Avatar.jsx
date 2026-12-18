import * as AvatarPrimitive from "@radix-ui/react-avatar";
import { getAvatarColor, getInitials } from "@backend/utils/avatar";

const AVATAR_SIZES = {
    xs: 24,
    sm: 32,
    md: 40,
    lg: 48,
    xl: 64,
    "2xl": 80,
};

export default function Avatar({
    name = "User",
    imageUrl = null,
    size = "md",
    className = "",
    fallbackClassName = "",
}) {
    const initials = getInitials(name);
    const backgroundColor = getAvatarColor(name);

    const resolvedSize =
        typeof size === "number"
            ? size
            : AVATAR_SIZES[size] || AVATAR_SIZES.md;

    const fontSize =
        resolvedSize >= 64
            ? "1.125rem"
            : resolvedSize >= 48
                ? "1rem"
                : "0.875rem";

    return (
        <AvatarPrimitive.Root
            className={`inline-flex shrink-0 overflow-hidden rounded-full ${className}`}
            style={{
                width: resolvedSize,
                height: resolvedSize,
            }}
        >
            <AvatarPrimitive.Image
                src={imageUrl || undefined}
                alt={name}
                className="h-full w-full object-cover"
            />

            <AvatarPrimitive.Fallback
                delayMs={300}
                className={`flex h-full w-full items-center justify-center font-semibold text-white select-none ${fallbackClassName}`}
                style={{
                    backgroundColor,
                    fontSize,
                }}
            >
                {initials}
            </AvatarPrimitive.Fallback>
        </AvatarPrimitive.Root>
    );
}
