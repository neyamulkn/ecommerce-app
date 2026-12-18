import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";

import CommonListDropdown from "@backend/components/dropdown/CommonListDropdown";
import DataTable, { DataTableCell, DataTableRow } from "@backend/components/table/DataTable";
import { Button } from "@backend/components/ui/button";
import { TableMoreButton, TableViewButton } from "@backend/components/ui/buttons";
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@backend/components/ui/dialog";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { toastNotify } from "@backend/utils/toast";

import EcommerceRecordViewDialog from "../common/EcommerceRecordViewDialog";

const inputClass =
    "common-input-text h-10 w-full rounded-br8 border border-cGray200 bg-white px-3 text-sm outline-none transition focus:border-cPrimary600 dark:border-cDarkCharcoal dark:bg-cDarkView";
const labelClass = "space-y-1.5 text-sm font-medium text-cMainBlack dark:text-white";

export function StatusPill({ value }) {
    const active = value === "active";

    return (
        <span
            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}
        >
            {active ? "Active" : "Inactive"}
        </span>
    );
}

export function ChipList({ values = [], limit = 4 }) {
    const visible = values.slice(0, limit);
    const remaining = Math.max(values.length - visible.length, 0);

    return (
        <div className="flex flex-wrap gap-1.5">
            {visible.map((value) => (
                <span
                    key={value}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-600"
                >
                    {value}
                </span>
            ))}
            {remaining ? (
                <span className="px-1 py-1 text-xs font-semibold text-cPrimary600">
                    +{remaining}
                </span>
            ) : null}
        </div>
    );
}

export default function CatalogStaticManager({
    title,
    description,
    icon: Icon,
    entityName,
    seedRows,
    columns,
    formFields,
}) {
    const confirmModal = useConfirmAlertModalHook();
    const [rows, setRows] = useState(seedRows);
    const [search, setSearch] = useState("");
    const [status, setStatus] = useState("");
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [form, setForm] = useState({});
    const [viewingRow, setViewingRow] = useState(null);

    const filteredRows = useMemo(() => {
        const query = search.trim().toLowerCase();

        return rows.filter((row) => {
            const matchesStatus = !status || row.status === status;
            const matchesSearch =
                !query ||
                Object.values(row).some((value) => {
                    const normalized = Array.isArray(value) ? value.join(" ") : value;

                    return String(normalized ?? "")
                        .toLowerCase()
                        .includes(query);
                });

            return matchesStatus && matchesSearch;
        });
    }, [rows, search, status]);

    const openCreate = () => {
        setEditingId(null);
        setForm(
            Object.fromEntries(formFields.map((field) => [field.name, field.defaultValue ?? ""]))
        );
        setDialogOpen(true);
    };

    const openEdit = (row) => {
        setEditingId(row.id);
        setForm(
            Object.fromEntries(
                formFields.map((field) => {
                    const value = row[field.name];

                    return [
                        field.name,
                        field.type === "tags" && Array.isArray(value)
                            ? value.join(", ")
                            : (value ?? field.defaultValue ?? ""),
                    ];
                })
            )
        );
        setDialogOpen(true);
    };

    const save = (event) => {
        event.preventDefault();
        const payload = Object.fromEntries(
            formFields.map((field) => {
                const value = form[field.name];

                return [
                    field.name,
                    field.type === "tags"
                        ? String(value || "")
                              .split(",")
                              .map((item) => item.trim())
                              .filter(Boolean)
                        : field.type === "number"
                          ? Number(value || 0)
                          : value,
                ];
            })
        );

        if (editingId) {
            setRows((current) =>
                current.map((row) => (row.id === editingId ? { ...row, ...payload } : row))
            );
        } else {
            setRows((current) => [{ id: Date.now(), ...payload }, ...current]);
        }

        setDialogOpen(false);
        toastNotify.success(
            `${entityName} ${editingId ? "updated" : "created"} in static preview.`
        );
    };

    const remove = async (row) => {
        const confirmed = await confirmModal.configAlertModal({
            title: `Delete ${entityName}`,
            message: `Delete “${row.name}” from this static preview?`,
            type: "danger",
            confirmText: "Delete",
            cancelText: "Cancel",
        });

        if (!confirmed) return;

        setRows((current) => current.filter((item) => item.id !== row.id));
        toastNotify.success(`${entityName} removed from static preview.`);
        confirmModal.handleAlertClose();
    };

    const activeCount = rows.filter((row) => row.status === "active").length;

    return (
        <div className="min-h-screen space-y-5 bg-slate-50 p-4 md:p-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="flex items-start gap-3">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-cPrimary50 text-cPrimary600">
                        <Icon size={21} />
                    </span>
                    <div>
                        <h1 className="text-2xl font-semibold text-slate-950">{title}</h1>
                        <p className="mt-1 max-w-3xl text-sm text-slate-500">{description}</p>
                    </div>
                </div>
                <Button type="button" className="gap-2" onClick={openCreate}>
                    <Plus size={16} /> Add {entityName}
                </Button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <SummaryCard label={`Total ${title}`} value={rows.length} />
                <SummaryCard label="Active" value={activeCount} tone="emerald" />
                <SummaryCard label="Inactive" value={rows.length - activeCount} tone="slate" />
                <SummaryCard label="Data Source" value="Static preview" tone="amber" small />
            </div>

            <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:flex-row md:items-center md:justify-between">
                <div className="relative w-full md:max-w-md">
                    <Search
                        size={16}
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                        className={`${inputClass} pl-9`}
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder={`Search ${title.toLowerCase()}...`}
                    />
                </div>
                <select
                    className={`${inputClass} md:w-44`}
                    value={status}
                    onChange={(event) => setStatus(event.target.value)}
                >
                    <option value="">All statuses</option>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                </select>
            </div>

            <DataTable
                className="rounded-xl"
                columns={[
                    ...columns,
                    { label: "Status", width: "110px" },
                    { label: "Actions", width: "150px", className: "text-center" },
                ]}
                data={filteredRows}
                notFoundMessage={`No ${title.toLowerCase()} match the current filters.`}
                renderRow={(row) => (
                    <DataTableRow key={row.id}>
                        {columns.map((column) => (
                            <DataTableCell key={column.key} className={column.className}>
                                {column.render ? column.render(row) : (row[column.key] ?? "—")}
                            </DataTableCell>
                        ))}
                        <DataTableCell>
                            <StatusPill value={row.status} />
                        </DataTableCell>
                        <DataTableCell>
                            <div className="flex items-center justify-center gap-1.5">
                                <TableViewButton
                                    type="button"
                                    title={`View ${entityName}`}
                                    onClick={() => setViewingRow(row)}
                                >
                                    View
                                </TableViewButton>
                                <CommonListDropdown
                                    button={<TableMoreButton title="More actions" />}
                                    position="bottom"
                                    width="w-[170px]"
                                    items={[
                                        {
                                            label: "Edit",
                                            iconComponent: <Pencil size={15} />,
                                            onClick: () => openEdit(row),
                                        },
                                        {
                                            label: "Delete",
                                            iconComponent: <Trash2 size={15} />,
                                            onClick: () => remove(row),
                                            isRed: true,
                                        },
                                    ]}
                                />
                            </div>
                        </DataTableCell>
                    </DataTableRow>
                )}
            />

            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogContent className="sm:max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>
                            {editingId ? `Edit ${entityName}` : `Add ${entityName}`}
                        </DialogTitle>
                        <p className="text-sm text-slate-500">
                            Static design preview only. Data resets when the page reloads.
                        </p>
                    </DialogHeader>
                    <form
                        id="catalog-preview-form"
                        className="grid gap-4 py-2 md:grid-cols-2"
                        onSubmit={save}
                    >
                        {formFields.map((field) => (
                            <PreviewField
                                key={field.name}
                                field={field}
                                value={form[field.name] ?? ""}
                                setValue={(value) =>
                                    setForm((current) => ({ ...current, [field.name]: value }))
                                }
                            />
                        ))}
                    </form>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setDialogOpen(false)}
                        >
                            Cancel
                        </Button>
                        <Button type="submit" form="catalog-preview-form">
                            {editingId ? "Update preview" : "Add to preview"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <EcommerceRecordViewDialog
                open={Boolean(viewingRow)}
                onOpenChange={(open) => !open && setViewingRow(null)}
                title={viewingRow?.name || `${entityName} details`}
                subtitle={`Read-only ${entityName.toLowerCase()} details`}
                fields={
                    viewingRow
                        ? formFields.map((field) => ({
                              label: field.label,
                              value: viewingRow[field.name],
                              fullWidth: field.type === "textarea" || field.type === "tags",
                          }))
                        : []
                }
            />

            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />
        </div>
    );
}

function SummaryCard({ label, value, tone = "primary", small = false }) {
    const tones = {
        primary: "bg-cPrimary50 text-cPrimary700",
        emerald: "bg-emerald-50 text-emerald-700",
        slate: "bg-slate-100 text-slate-700",
        amber: "bg-amber-50 text-amber-700",
    };

    return (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
            <p
                className={`mt-3 inline-flex rounded-lg px-2.5 py-1 font-semibold ${small ? "text-sm" : "text-xl"} ${tones[tone]}`}
            >
                {value}
            </p>
        </div>
    );
}

function PreviewField({ field, value, setValue }) {
    const fullWidth = field.type === "textarea" || field.type === "tags";

    return (
        <label className={`${labelClass} ${fullWidth ? "md:col-span-2" : ""}`}>
            <span>{field.label}</span>
            {field.type === "select" ? (
                <select
                    className={inputClass}
                    value={value}
                    onChange={(event) => setValue(event.target.value)}
                    required={field.required}
                >
                    {(field.options || []).map((option) => (
                        <option key={option.value} value={option.value}>
                            {option.label}
                        </option>
                    ))}
                </select>
            ) : field.type === "textarea" ? (
                <textarea
                    className={`${inputClass} min-h-24 py-2`}
                    value={value}
                    onChange={(event) => setValue(event.target.value)}
                    placeholder={field.placeholder}
                />
            ) : (
                <input
                    className={inputClass}
                    type={field.type === "number" ? "number" : "text"}
                    value={value}
                    onChange={(event) => setValue(event.target.value)}
                    placeholder={
                        field.placeholder || (field.type === "tags" ? "Comma-separated values" : "")
                    }
                    required={field.required}
                />
            )}
        </label>
    );
}
