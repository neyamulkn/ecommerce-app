import { CheckCircle2, Download, Eye, FileText, Pencil, Plus, Trash2 } from "lucide-react";

import CommonListDropdown from "@backend/components/dropdown/CommonListDropdown";
import { Button } from "@backend/components/ui/button";
import { TableMoreButton, TableViewButton } from "@backend/components/ui/buttons";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";

import EmptyState from "./EmptyState";
import { CrmBooleanBadge, CrmOptionBadge, CrmPriorityBadge } from "../../../../components/common/CrmBadges";
import { hasClosedFollowUpResult } from "../../../../components/common/FollowUpOutcomeModal";
import { display, formatMoney, formatSize, label } from "../../../../utils/crmFormatters";

export default function LeadManageTab({ config, downloading = false, followUpStatuses = [], meta, rows, onAdd, onDownloadAll, onEdit, onDelete, onPreview, onLogOutcome, onViewResult, onDetails }) {
    const canCreate = config.permissions?.create ?? true;
    const canEdit = config.permissions?.edit ?? true;
    const canDelete = config.permissions?.delete ?? true;
    const showActions = canEdit || canDelete || config.showPreviewAction !== false || Boolean(onDetails) || Boolean(onViewResult);
    const useCompactActions = ["documents", "tasks", "follow-ups"].includes(config.entity);

    return (
        <section className="rounded-md border bg-white">
            <div className="flex flex-col gap-3 border-b p-4 md:flex-row md:items-center md:justify-between">
                <div>
                    <h2 className="text-base font-semibold">{config.title}s</h2>
                    <p className="mt-1 text-sm text-muted-foreground">{rows.length} records linked with this lead.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                    {onDownloadAll && rows.length > 0 ? (
                        <Button type="button" variant="outline" title={`Download all ${config.title.toLowerCase()}s`} disabled={downloading} onClick={onDownloadAll}>
                            <Download className="size-4" />
                            {downloading ? "Preparing..." : "Download All"}
                        </Button>
                    ) : null}
                    {canCreate ? (
                        <Button type="button" title={`Add ${config.title}`} onClick={onAdd}>
                            <Plus className="size-4" />
                            Add
                        </Button>
                    ) : null}
                </div>
            </div>
            <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                    <thead className="bg-slate-50 text-xs uppercase text-muted-foreground">
                        <tr>
                            {config.columns.map((column) => <th key={column} className="px-4 py-3 text-left font-semibold">{config.columnLabels?.[column] || label(column)}</th>)}
                            {showActions ? <th className="px-4 py-3 text-right font-semibold">Actions</th> : null}
                        </tr>
                    </thead>
                    <tbody>
                        {rows.length === 0 ? (
                            <tr>
                                <td colSpan={config.columns.length + (showActions ? 1 : 0)} className="px-4 py-8">
                                    <EmptyState message={`No ${config.title.toLowerCase()} records yet.`} />
                                </td>
                            </tr>
                        ) : rows.map((row) => (
                            <tr key={row.id} className="border-t">
                                {config.columns.map((column) => (
                                    <td key={column} className="max-w-72 px-4 py-3 align-top">
                                        <CellValue row={row} column={column} config={config} meta={meta} />
                                    </td>
                                ))}
                                {showActions ? <td className="px-4 py-3 text-right align-top">
                                    <div className="flex justify-end gap-1">
                                        {onViewResult && hasClosedFollowUpResult(row, followUpStatuses) ? (
                                            <TableViewButton title="View follow-up details" onClick={() => onViewResult(row)}>
                                                View Details
                                            </TableViewButton>
                                        ) : canEdit && onLogOutcome ? (
                                            <Button type="button" size="sm" title="Update follow-up outcome and remarks" onClick={() => onLogOutcome(row)}>
                                                <CheckCircle2 className="size-4" />
                                                Update Follow-up
                                            </Button>
                                        ) : null}
                                        {row.url && onPreview ? (
                                            <Button type="button" size="sm" variant="outline" title="Preview document" onClick={() => onPreview(row)}>
                                                <FileText className="size-4" />
                                                Preview
                                            </Button>
                                        ) : row.url ? (
                                            <Button asChild size="sm" variant="outline" title="Preview document">
                                                <a href={row.url} target="_blank" rel="noreferrer">
                                                    <FileText className="size-4" />
                                                    Preview
                                                </a>
                                            </Button>
                                        ) : null}
                                        {!row.url && onPreview ? (
                                            config.previewActionLabel === "View" ? (
                                                <TableViewButton title={`View ${config.title.toLowerCase()} details`} onClick={() => onPreview(row)}>
                                                    View
                                                </TableViewButton>
                                            ) : (
                                                <Button type="button" size="sm" variant="outline" title={`Preview ${config.title}`} onClick={() => onPreview(row)}>
                                                    <FileText className="size-4" />
                                                    {config.previewActionLabel || "Preview"}
                                                </Button>
                                            )
                                        ) : null}
                                        {useCompactActions ? (
                                            <LeadManageActionDropdown
                                                canDelete={canDelete}
                                                canEdit={canEdit}
                                                config={config}
                                                onDelete={onDelete}
                                                onEdit={onEdit}
                                                onDetails={hasClosedFollowUpResult(row, followUpStatuses) ? undefined : onDetails}
                                                row={row}
                                            />
                                        ) : (
                                            <>
                                                {canEdit ? (
                                                    <Button type="button" size="sm" variant="outline" title={`Edit ${config.title}`} onClick={() => onEdit(row)}>
                                                        <Pencil className="size-4" />
                                                        Edit
                                                    </Button>
                                                ) : null}
                                                {canDelete ? (
                                                    <Button type="button" size="sm" variant="outline" title={`Delete ${config.title}`} className="border-red-200 bg-red-50 text-red-600 hover:bg-red-100" onClick={() => onDelete(row)}>
                                                        <Trash2 className="size-4" />
                                                        Delete
                                                    </Button>
                                                ) : null}
                                            </>
                                        )}
                                    </div>
                                </td> : null}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </section>
    );
}

function LeadManageActionDropdown({ canDelete, canEdit, config, onDelete, onEdit, onDetails, row }) {
    const items = [
        onDetails ? {
            iconComponent: <Eye size={16} />,
            label: "Details",
            onClick: () => onDetails(row),
        } : null,
        canEdit ? {
            iconComponent: <Pencil size={16} className="text-blue-500" />,
            label: "Edit",
            onClick: () => onEdit(row),
        } : null,
        canDelete ? {
            iconComponent: <Trash2 size={16} />,
            label: "Delete",
            onClick: () => onDelete(row),
            isRed: true,
        } : null,
    ].filter(Boolean);

    if (items.length === 0) {
        return null;
    }

    return (
        <CommonListDropdown
            button={<TableMoreButton title={`More ${config.title.toLowerCase()} actions`} />}
            position="bottom"
            width="w-[170px]"
            items={items}
        />
    );
}

function CellValue({ row, column, config, meta }) {
    const value = row[column];

    if (column === "items") {
        const count = Array.isArray(value) ? value.length : 0;

        return <span>{count ? `${count} item${count === 1 ? "" : "s"}` : "No items"}</span>;
    }

    if (column === "reminder") {
        return <span>{reminderSummary(row)}</span>;
    }

    if (column === "assigned_to" || column === "staff_id") {
        return <span>{row.assigned_staff?.name || row.staff?.name || display(value)}</span>;
    }

    if (column.endsWith("_at") || ["created_at", "follow_up_at", "deadline_at", "next_follow_up_at", "valid_until"].includes(column)) {
        return <span>{formatDateTime(value)}</span>;
    }

    if (["amount", "size"].includes(column)) {
        return <span>{column === "amount" ? formatMoney(value) : formatSize(value)}</span>;
    }

    if (["is_private", "is_pinned"].includes(column)) {
        return <CrmBooleanBadge value={value} trueLabel={column === "is_private" ? "Private" : "Pinned"} falseLabel={column === "is_private" ? "Public" : "Not Pinned"} />;
    }

    if (column === "priority") {
        return <CrmPriorityBadge value={value} />;
    }

    if (["status", "priority", "document_type", "channel", "direction", "follow_up_type"].includes(column)) {
        return <CrmOptionBadge value={value} group={config.optionGroups?.[column]} meta={meta} />;
    }

    return <span className="line-clamp-2">{display(value)}</span>;
}

function reminderSummary(row) {
    if (!row.remind_at) {
        return "No reminder";
    }

    const offsetLabels = {
        30: "30 minutes before",
        60: "1 hour before",
        120: "2 hours before",
        1440: "1 day before",
    };
    const channels = Array.isArray(row.reminder_channels) && row.reminder_channels.length > 0
        ? row.reminder_channels.map((channel) => display(channel)).join(", ")
        : "Email";

    return `${offsetLabels[row.reminder_offset_minutes] || formatDateTime(row.remind_at)} via ${channels}`;
}
