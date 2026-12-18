import { ArrowUpCircle, Box, ChevronRight, Download, Palette, Puzzle } from "lucide-react";
import { Link } from "react-router-dom";

import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@backend/components/ui/dropdown-menu";
import { useUpdateSummary } from "@backend/contexts/UpdateSummaryContext";
import { requestUpdateSummaryCheck } from "@backend/services/updateSummaryService";

import UpdateCountBadge from "./UpdateCountBadge";

const readyToInstall = (count) => `${count} ready to install`;

export default function GlobalUpdateIndicator() {
    const { total, counts, latest_core_version: latestCoreVersion } = useUpdateSummary();
    if (!total) return null;

    const groups = [
        {
            key: "core",
            label: "App version",
            detail: latestCoreVersion ? `New version v${String(latestCoreVersion).replace(/^v/i, "")}` : "New version ready",
            Icon: Download,
            to: "/admin/settings?tab=system-update",
        },
        { key: "modules", label: "Modules", detail: readyToInstall(counts.modules), Icon: Box, to: "/admin/modules-addons?filter=updates&type=module" },
        { key: "addons", label: "Add-ons", detail: readyToInstall(counts.addons), Icon: Puzzle, to: "/admin/modules-addons?filter=updates&type=addon" },
        { key: "themes", label: "Themes", detail: readyToInstall(counts.themes), Icon: Palette, to: "/admin/themes" },
    ];
    const summary = `${total} ${total === 1 ? "update" : "updates"} available`;

    return (
        <DropdownMenu onOpenChange={(open) => { if (open) requestUpdateSummaryCheck(); }}>
            <DropdownMenuTrigger asChild>
                <button
                    type="button"
                    title={summary}
                    aria-label={summary}
                    className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border bg-card px-3 text-sm font-medium text-slate-700 outline-none transition hover:bg-background focus-visible:ring-2 focus-visible:ring-primary/30"
                >
                    <ArrowUpCircle className="size-[18px] text-indigo-600" strokeWidth={1.7} />
                    <span className="hidden lg:inline">Updates</span>
                    <UpdateCountBadge count={total} />
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-80 p-2">
                <div className="px-2 py-1.5">
                    <p className="text-sm font-semibold text-slate-900">{summary}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                        Your site keeps working as it is. Nothing changes until you install an update.
                    </p>
                </div>
                <DropdownMenuSeparator />
                {groups.filter((group) => counts[group.key] > 0).map(({ key, label, detail, Icon, to }) => (
                    <DropdownMenuItem key={key} asChild>
                        <Link to={to} title={`Review ${label.toLowerCase()} updates`} className="flex items-center gap-3 py-2">
                            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                                <Icon className="size-4 text-indigo-600" />
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium text-slate-900">{label}</span>
                                <span className="block truncate text-xs text-muted-foreground">{detail}</span>
                            </span>
                            <ChevronRight className="size-4 shrink-0 text-slate-400" />
                        </Link>
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
