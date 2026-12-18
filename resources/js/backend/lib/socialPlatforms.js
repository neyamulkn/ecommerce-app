export const SOCIAL_PLATFORM_OPTIONS = [
    {
        value: "facebook",
        label: "Facebook",
        iconName: "Facebook",
        color: "#1877f2",
        settingsOrder: 2,
    },
    {
        value: "instagram",
        label: "Instagram",
        iconName: "Instagram",
        color: "#e1306c",
        settingsOrder: 3,
    },
    { value: "x", label: "X", iconName: "X", color: "#111827", settingsOrder: 9 },
    { value: "twitter", label: "Twitter", iconName: "Twitter", color: "#1d9bf0" },
    {
        value: "youtube",
        label: "YouTube",
        iconName: "Youtube",
        color: "#ff0000",
        settingsOrder: 4,
    },
    {
        value: "linkedin",
        label: "LinkedIn",
        iconName: "Linkedin",
        color: "#0a66c2",
        settingsOrder: 5,
    },
    {
        value: "whatsapp",
        label: "WhatsApp",
        iconName: "MessageCircle",
        color: "#25d366",
        settingsOrder: 6,
    },
    {
        value: "telegram",
        label: "Telegram",
        iconName: "Send",
        color: "#229ed9",
        settingsOrder: 7,
    },
    {
        value: "tiktok",
        label: "TikTok",
        iconName: "Music",
        color: "#111827",
        settingsOrder: 10,
    },
    {
        value: "pinterest",
        label: "Pinterest",
        iconName: "CircleParking",
        color: "#e60023",
        settingsOrder: 11,
    },
    {
        value: "location",
        label: "Location",
        iconName: "MapPin",
        color: "#ea4335",
        settingsOrder: 12,
    },
    {
        value: "google_business",
        label: "Google Business",
        iconName: "Store",
        color: "#4285f4",
        settingsOrder: 13,
    },
    {
        value: "trustpilot",
        label: "Trustpilot",
        iconName: "Star",
        color: "#00b67a",
        settingsOrder: 14,
    },
    {
        value: "threads",
        label: "Threads",
        iconName: "AtSign",
        color: "#111827",
        settingsOrder: 15,
    },
    {
        value: "snapchat",
        label: "Snapchat",
        iconName: "Ghost",
        color: "#c7bb00",
        settingsOrder: 16,
    },
    {
        value: "tripadvisor",
        label: "Tripadvisor",
        iconName: "Binoculars",
        color: "#34e0a1",
        settingsOrder: 8,
    },
    {
        value: "website",
        label: "Website",
        iconName: "Globe",
        color: "#2563eb",
        settingsOrder: 1,
    },
    { value: "email", label: "Email", iconName: "Mail", color: "#64748b" },
    { value: "phone", label: "Phone", iconName: "Phone", color: "#16a34a" },
    {
        value: "other",
        label: "Other",
        iconName: "Globe",
        color: "#64748b",
        settingsOrder: 17,
    },
];

export const SOCIAL_SETTINGS_PLATFORM_OPTIONS = SOCIAL_PLATFORM_OPTIONS.filter((option) =>
    Number.isInteger(option.settingsOrder)
).sort((first, second) => first.settingsOrder - second.settingsOrder);

export function getSocialPlatform(value, fallbackValue = "facebook") {
    const normalized = String(value || "")
        .trim()
        .toLowerCase();

    return (
        SOCIAL_PLATFORM_OPTIONS.find((option) => option.value === normalized) ||
        SOCIAL_PLATFORM_OPTIONS.find((option) => option.value === fallbackValue) ||
        SOCIAL_PLATFORM_OPTIONS[0]
    );
}

export function findSocialPlatformByIcon(iconName) {
    const normalized = String(iconName || "")
        .trim()
        .toLowerCase();

    return SOCIAL_PLATFORM_OPTIONS.find((option) => option.iconName.toLowerCase() === normalized);
}
