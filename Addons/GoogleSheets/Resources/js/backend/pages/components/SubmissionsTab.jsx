import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

import { googleSheetsService } from "../../services/googleSheetsService";
import { Cell, StatusPill, Table, firstError, titleCase } from "./GoogleSheetsUi";

const emptyFilters = { search: "", status: "", connection_id: "" };

export default function SubmissionsTab({ meta, connections, canRetry, initialConnectionId = "" }) {
    const [items, setItems] = useState([]);
    const [pageMeta, setPageMeta] = useState({});
    const [cursor, setCursor] = useState(null);
    const [filters, setFilters] = useState({ ...emptyFilters, connection_id: initialConnectionId });
    const [query, setQuery] = useState({ ...emptyFilters, connection_id: initialConnectionId });
    const [loading, setLoading] = useState(true);
    const [retrying, setRetrying] = useState(null);
    const [reload, setReload] = useState(0);

    useEffect(() => {
        setLoading(true);
        googleSheetsService
            .submissions({ ...query, cursor, per_page: 20 })
            .then(({ data }) => {
                setItems(data.data || []);
                setPageMeta(data.meta || {});
            })
            .catch((error) => toastNotify.error(firstError(error, "Unable to load sync log.")))
            .finally(() => setLoading(false));
    }, [cursor, query, reload]);

    const retry = async (item) => {
        setRetrying(item.id);
        try {
            const { data } = await googleSheetsService.retry(item.id);
            toastNotify.success(data.message);
            setReload((value) => value + 1);
        } catch (error) {
            toastNotify.error(firstError(error, "Unable to retry this row."));
        } finally {
            setRetrying(null);
        }
    };

    return (
        <div>
            <DataTableFilters
                variant="dropdown"
                title="Sync log"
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
                        placeholder: "Search row data...",
                        showInToolbar: true,
                    },
                    {
                        name: "connection_id",
                        type: "select",
                        label: "Connection",
                        options: connections.map((item) => ({ value: item.id, label: item.name })),
                    },
                    {
                        name: "status",
                        type: "select",
                        label: "Status",
                        options: (meta.statuses || []).map((value) => ({
                            value,
                            label: titleCase(value),
                        })),
                    },
                ]}
            />
            <div className="overflow-x-auto rounded-b-xl border border-slate-200 bg-white">
                <Table headers={["Received", "Connection", "Row data", "Status", "CRM lead"]}>
                    {items.map((item) => (
                        <tr key={item.id} className="border-t border-slate-100">
                            <Cell className="whitespace-nowrap text-slate-600">
                                {formatDateTime(item.created_at)}
                            </Cell>
                            <Cell className="font-medium text-slate-900">
                                {item.connection?.name || "—"}
                            </Cell>
                            <Cell>
                                <RowPreview payload={item.payload} />
                                {item.error ? (
                                    <p className="mt-1 text-xs text-rose-600">{item.error}</p>
                                ) : null}
                            </Cell>
                            <Cell>
                                <StatusPill status={item.status} />
                            </Cell>
                            <Cell className="whitespace-nowrap text-right">
                                {item.lead_id ? (
                                    <Link
                                        to={`/crm/leads/${item.lead_id}`}
                                        title="Open CRM lead"
                                        className="font-semibold text-blue-700"
                                    >
                                        View lead
                                    </Link>
                                ) : item.status === "failed" && canRetry ? (
                                    <button
                                        type="button"
                                        title="Send this row to CRM again"
                                        disabled={retrying === item.id}
                                        className="font-semibold text-blue-700 disabled:opacity-60"
                                        onClick={() => retry(item)}
                                    >
                                        {retrying === item.id ? "Retrying..." : "Retry"}
                                    </button>
                                ) : (
                                    "—"
                                )}
                            </Cell>
                        </tr>
                    ))}
                </Table>
                {!items.length && !loading ? (
                    <p className="p-8 text-center text-sm text-slate-500">
                        No rows received yet.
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
    );
}

function RowPreview({ payload = {} }) {
    const entries = Object.entries(payload).filter(([, value]) => value !== "");

    return (
        <dl className="grid max-w-xl gap-x-3 gap-y-0.5 text-xs" style={{ gridTemplateColumns: "auto 1fr" }}>
            {entries.slice(0, 4).map(([column, value]) => (
                <div key={column} className="contents">
                    <dt className="text-slate-500">{column}</dt>
                    <dd className="truncate text-slate-800">{value}</dd>
                </div>
            ))}
            {entries.length > 4 ? (
                <dd className="col-span-2 text-slate-400">+{entries.length - 4} more columns</dd>
            ) : null}
        </dl>
    );
}
