function normalizeTrackableUrl(value) {
    const candidate = String(value || "").replace(/[.,!?;:)]*$/, "");

    try {
        const url = new URL(candidate);

        return ["http:", "https:"].includes(url.protocol) ? candidate : null;
    } catch {
        return null;
    }
}

function urlsFromText(value) {
    return (String(value || "").match(/https?:\/\/[^\s<>"']+/gi) || [])
        .map(normalizeTrackableUrl)
        .filter(Boolean);
}

export function trackableLinks(channel) {
    if (!channel?.content) return [];
    if (channel.channel !== "email") return [...new Set(urlsFromText(channel.content))];

    const document = new DOMParser().parseFromString(channel.content, "text/html");
    const linkedDestinations = Array.from(document.querySelectorAll("a[href]"))
        .map((link) => normalizeTrackableUrl(link.getAttribute("href")))
        .filter(Boolean);
    const visibleDestinations = urlsFromText(document.body.textContent || "");

    return [...new Set([...linkedDestinations, ...visibleDestinations])];
}
