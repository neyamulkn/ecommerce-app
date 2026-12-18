import { useCallback, useEffect, useState } from "react";

import PageTitle from "@backend/components/PageTitle";
import ConfirmModal from "@backend/components/modal/ConfirmModal";
import { useConfirmModal } from "@backend/components/modal/useConfirmModal";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import useCan from "@backend/hooks/useCan";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

import ConnectionModal, { newConnection } from "./components/ConnectionModal";
import { Cell, StatusPill, Table, firstError } from "./components/GoogleSheetsUi";
import SetupModal from "./components/SetupModal";
import SubmissionsTab from "./components/SubmissionsTab";
import { googleSheetsService } from "../services/googleSheetsService";

const emptyFilters = { search: "", status: "" };

/** Also shown as a drawer from Modules & Add-ons (`embedded`), where the drawer carries the heading. */
export default function GoogleSheetsDashboard({ embedded = false }) {
    const can = useCan();
    const { openModal, modalProps } = useConfirmModal();
    const [tab, setTab] = useState("connections");
    const [meta, setMeta] = useState({});
    const [items, setItems] = useState([]);
    const [pageMeta, setPageMeta] = useState({});
    const [cursor, setCursor] = useState(null);
    const [filters, setFilters] = useState(emptyFilters);
    const [query, setQuery] = useState(emptyFilters);
    const [loading, setLoading] = useState(true);
    const [reload, setReload] = useState(0);
    const [editing, setEditing] = useState(null);
    const [setupFor, setSetupFor] = useState(null);
    const [logConnectionId, setLogConnectionId] = useState("");

    useEffect(() => {
        googleSheetsService
            .meta()
            .then(({ data }) => setMeta(data.data || {}))
            .catch(() => setMeta({}));
    }, []);

    useEffect(() => {
        setLoading(true);
        googleSheetsService
            .connections({ ...query, cursor, per_page: 20 })
            .then(({ data }) => {
                setItems(data.data || []);
                setPageMeta(data.meta || {});
            })
            .catch((error) => toastNotify.error(firstError(error, "Unable to load connections.")))
            .finally(() => setLoading(false));
    }, [cursor, query, reload]);

    const refresh = () => setReload((value) => value + 1);
    const closeSetup = useCallback(() => setSetupFor(null), []);

    const edit = async (item) => {
        try {
            // Reload so the mapping sees columns detected since the list was fetched.
            const { data } = await googleSheetsService.show(item.id);
            setEditing(data.data);
        } catch (error) {
            toastNotify.error(firstError(error, "Unable to load connection."));
        }
    };

    const remove = (item) =>
        openModal({
            variant: "danger",
            title: "Delete connection",
            message: `Delete "${item.name}"? The sheet stops sending rows to CRM. Existing leads are kept.`,
            confirmLabel: "Delete",
            onConfirm: async () => {
                try {
                    await googleSheetsService.remove(item.id);
                    toastNotify.success("Connection deleted.");
                    refresh();
                } catch (error) {
                    toastNotify.error(firstError(error, "Unable to delete connection."));
                }
            },
        });

    const openLog = (item) => {
        setLogConnectionId(String(item.id));
        setTab("log");
    };

    return (
        <div className="space-y-5">
            {embedded ? null : <PageTitle title="Google Sheets" />}
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    {embedded ? null : (
                        <h1 className="text-2xl font-bold text-slate-900">Google Sheets</h1>
                    )}
                    <p className={embedded ? "text-sm text-slate-500" : "mt-1 text-sm text-slate-500"}>
                        Form responses saved to a Google Sheet arrive in CRM → Leads as soon as
                        they are submitted.
                    </p>
                </div>
                {tab === "connections" && can("google-sheets-create") ? (
                    <button
                        type="button"
                        title="Add a Google Sheet connection"
                        className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white"
                        onClick={() => setEditing(newConnection())}
                    >
                        Add connection
                    </button>
                ) : null}
            </div>

            {meta.crm_available === false ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                    The CRM module is not enabled. Rows are still saved in the sync log and can be
                    retried once CRM is enabled.
                </div>
            ) : null}

            <div className="flex gap-2 border-b border-slate-200">
                {[
                    ["connections", "Connections"],
                    ["log", "Sync log"],
                ].map(([value, label]) => (
                    <button
                        key={value}
                        type="button"
                        title={label}
                        onClick={() => {
                            setLogConnectionId("");
                            setTab(value);
                        }}
                        className={`border-b-2 px-4 py-3 text-sm font-semibold ${tab === value ? "border-blue-600 text-blue-700" : "border-transparent text-slate-500"}`}
                    >
                        {label}
                    </button>
                ))}
            </div>

            {tab === "log" ? (
                <SubmissionsTab
                    key={logConnectionId}
                    meta={meta}
                    connections={items}
                    canRetry={can("google-sheets-edit")}
                    initialConnectionId={logConnectionId}
                />
            ) : (
                <div>
                    <DataTableFilters
                        variant="dropdown"
                        title="Connections"
                        filters={filters}
                        setFilters={setFilters}
                        onSearch={() => {
                            setCursor(null);
                            setQuery({ ...filters });
                        }}
                        onReset={() => {
                            setFilters(emptyFilters);
                            setQuery(emptyFilters);
                            setCursor(null);
                        }}
                        fields={[
                            {
                                name: "search",
                                type: "search",
                                placeholder: "Search connections...",
                                showInToolbar: true,
                            },
                            {
                                name: "status",
                                type: "select",
                                label: "Status",
                                options: [
                                    { value: "active", label: "Active" },
                                    { value: "inactive", label: "Paused" },
                                ],
                            },
                        ]}
                    />
                    <div className="overflow-x-auto rounded-b-xl border border-slate-200 bg-white">
                        <Table
                            headers={["Connection", "Mapped fields", "Rows received", "Last row", "Status", "Actions"]}
                        >
                            {items.map((item) => (
                                <tr key={item.id} className="border-t border-slate-100">
                                    <Cell>
                                        <span className="block font-semibold text-slate-900">
                                            {item.name}
                                        </span>
                                        {item.sheet_url ? (
                                            <a
                                                href={item.sheet_url}
                                                target="_blank"
                                                rel="noreferrer"
                                                title="Open Google Sheet"
                                                className="text-xs text-blue-700"
                                            >
                                                Open sheet
                                            </a>
                                        ) : null}
                                    </Cell>
                                    <Cell>{item.field_mappings.length}</Cell>
                                    <Cell>
                                        {item.received_count}
                                        {item.failed_count ? (
                                            <button
                                                type="button"
                                                title="Show failed rows"
                                                className="ml-2 text-xs font-semibold text-rose-600"
                                                onClick={() => openLog(item)}
                                            >
                                                {item.failed_count} failed
                                            </button>
                                        ) : null}
                                    </Cell>
                                    <Cell className="whitespace-nowrap text-slate-600">
                                        {item.last_received_at
                                            ? formatDateTime(item.last_received_at)
                                            : "Never"}
                                    </Cell>
                                    <Cell>
                                        <StatusPill status={item.is_active ? "active" : "paused"} />
                                    </Cell>
                                    <Cell className="whitespace-nowrap text-right">
                                        <span className="space-x-3">
                                            {can("google-sheets-edit") ? (
                                                <button
                                                    type="button"
                                                    title="Show Apps Script setup"
                                                    className="font-semibold text-emerald-700"
                                                    onClick={() => setSetupFor(item)}
                                                >
                                                    Setup
                                                </button>
                                            ) : null}
                                            <button
                                                type="button"
                                                title="Show synced rows"
                                                className="font-semibold text-slate-700"
                                                onClick={() => openLog(item)}
                                            >
                                                Log
                                            </button>
                                            {can("google-sheets-edit") ? (
                                                <button
                                                    type="button"
                                                    title="Edit connection and field mapping"
                                                    className="font-semibold text-blue-700"
                                                    onClick={() => edit(item)}
                                                >
                                                    Edit
                                                </button>
                                            ) : null}
                                            {can("google-sheets-delete") ? (
                                                <button
                                                    type="button"
                                                    title="Delete connection"
                                                    className="font-semibold text-red-600"
                                                    onClick={() => remove(item)}
                                                >
                                                    Delete
                                                </button>
                                            ) : null}
                                        </span>
                                    </Cell>
                                </tr>
                            ))}
                        </Table>
                        {!items.length && !loading ? (
                            <p className="p-8 text-center text-sm text-slate-500">
                                No Google Sheet connections yet.
                            </p>
                        ) : null}
                        <DataTablePagination
                            meta={pageMeta}
                            cursor={cursor}
                            setCursor={setCursor}
                            loading={loading}
                        />
                    </div>
                </div>
            )}

            <ConnectionModal
                value={editing}
                meta={meta}
                onClose={() => setEditing(null)}
                onSaved={(saved, created) => {
                    refresh();
                    if (created && can("google-sheets-edit")) setSetupFor(saved);
                }}
            />
            <SetupModal
                connection={setupFor}
                canRegenerate={can("google-sheets-edit")}
                onClose={closeSetup}
            />
            <ConfirmModal {...modalProps} />
        </div>
    );
}
