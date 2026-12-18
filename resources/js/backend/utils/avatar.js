const AVATAR_COLORS = [
    "#2563EB",
    "#7C3AED",
    "#059669",
    "#DC2626",
    "#EA580C",
    "#0891B2",
    "#BE185D",
    "#4338CA",
    "#15803D",
    "#B45309",
];

export function getInitials(name = "User") {
    return name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => word[0])
        .join("")
        .toUpperCase() || "U";
}

export function getAvatarColor(name = "User") {
    let hash = 0;

    for (let i = 0; i < name.length; i++) {
        hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }

    return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}
