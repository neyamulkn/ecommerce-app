import { ExternalLink, MonitorSmartphone } from "lucide-react";

export default function InboxEnquiryDetails({ details }) {
    if (!details) return null;

    const location = formatLocation(details.visitor_location);
    const sourceUrl = safeExternalUrl(details.source_url);

    return (
        <section className="border-t border-slate-200 pt-5 dark:border-slate-800">
            <div className="mb-3 flex items-center gap-2">
                <MonitorSmartphone size={15} className="text-cPrimary600" />
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Visit Details</h3>
            </div>
            <div className="space-y-3">
                <Meta label="Submitted from">{sourceUrl ? <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1 break-all text-cPrimary600 hover:underline">{details.source_url}<ExternalLink size={12} className="shrink-0" /></a> : null}</Meta>
                <div className="grid grid-cols-2 gap-3">
                    <Meta label="Language" value={details.locale?.toUpperCase() || details.visitor_location?.browser_language} />
                    <Meta label="Timezone" value={details.visitor_location?.timezone} />
                    <Meta label="Approx. location" value={location} />
                    <Meta label="IP address" value={details.submitted_from_ip} />
                </div>
                <Meta label="Device / browser" value={details.user_agent} />
            </div>
        </section>
    );
}

function Meta({ children, label, value }) {
    return <div className="min-w-0"><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p><div className="mt-1 break-words text-xs leading-5 text-slate-600 dark:text-slate-300">{children || value || "Not available"}</div></div>;
}

function formatLocation(location = {}) {
    const values = [location.city, location.region, location.country_name || location.country_code].filter(Boolean);
    return [...new Set(values)].join(", ") || location.timezone || "";
}

function safeExternalUrl(value) {
    try {
        const url = new URL(String(value || ""));
        return ["http:", "https:"].includes(url.protocol) ? url.href : null;
    } catch {
        return null;
    }
}
