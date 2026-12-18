import { Search, UsersRound } from "lucide-react";
import { useEffect, useState } from "react";

import DataTable from "@backend/components/table/DataTable";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";
import { customerAudienceService } from "@backend/services/customerAudienceService";

const emptyResult = { items: [], meta: {} };

export default function CustomerRecordPicker({ value = [], onChange, error = "" }) {
    const [open, setOpen] = useState(false);
    const [selected, setSelected] = useState([]);
    const [filters, setFilters] = useState({ search: "", status: "", customer_type: "" });
    const [reviewOnly, setReviewOnly] = useState(false);
    const [cursor, setCursor] = useState(null);
    const [result, setResult] = useState(emptyResult);
    const [loading, setLoading] = useState(false);
    const [loadError, setLoadError] = useState("");
    const [revision, setRevision] = useState(0);
    const selectedKey = JSON.stringify(selected);

    useEffect(() => {
        if (!open) return undefined;
        let active = true;
        const timer = setTimeout(() => {
            setLoading(true);
            setLoadError("");
            customerAudienceService
                .customerCandidates({
                    ...filters,
                    selected_only: reviewOnly,
                    selected_ids: JSON.parse(selectedKey),
                    cursor,
                    per_page: 20,
                })
                .then(({ data }) => active && setResult(data.data || emptyResult))
                .catch(
                    (requestError) =>
                        active &&
                        setLoadError(
                            requestError.response?.data?.message || "Unable to load customers."
                        )
                )
                .finally(() => active && setLoading(false));
        }, 300);

        return () => {
            active = false;
            clearTimeout(timer);
        };
    }, [open, filters, reviewOnly, cursor, selectedKey, revision]);

    const updateFilter = (name, nextValue) => {
        setFilters((current) => ({ ...current, [name]: nextValue }));
        setCursor(null);
    };
    const toggle = (id) =>
        setSelected((current) =>
            current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
        );
    const allShown =
        result.items.length > 0 && result.items.every((customer) => selected.includes(customer.id));

    return (
        <div>
            <Button
                type="button"
                variant="outline"
                title="Select customers"
                onClick={() => {
                    setSelected(value.map(Number));
                    setFilters({ search: "", status: "", customer_type: "" });
                    setReviewOnly(false);
                    setCursor(null);
                    setOpen(true);
                }}
            >
                {value.length ? `Manage ${value.length} selected customers` : "Select customers"}
            </Button>
            {error ? <p className="mt-2 text-sm text-red-600">{error}</p> : null}

            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="flex max-h-[92vh] w-[min(1120px,calc(100vw-1rem))] max-w-none flex-col overflow-hidden p-0">
                    <DialogHeader className="border-b border-slate-200 px-5 py-4">
                        <DialogTitle>Select customers</DialogTitle>
                        <p className="text-sm text-slate-500">
                            Search and filter the customer database without loading every record.
                        </p>
                    </DialogHeader>

                    <div className="flex min-h-0 flex-1 flex-col p-5">
                        <div className="rounded-xl border border-slate-200 bg-white">
                            <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 p-3">
                                <span className="flex min-w-44 items-center gap-3">
                                    <span className="flex size-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                                        <UsersRound className="size-4" />
                                    </span>
                                    <span>
                                        <strong className="block text-sm text-slate-900">
                                            Customer list
                                        </strong>
                                        <span className="text-xs text-slate-500">
                                            {selected.length} selected
                                        </span>
                                    </span>
                                </span>
                                <label className="relative min-w-56 flex-1">
                                    <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                                    <input
                                        className="h-10 w-full rounded-lg border border-slate-200 pl-9 pr-3 text-sm outline-none focus:border-blue-500"
                                        placeholder="Search name, code, email or phone..."
                                        value={filters.search}
                                        onChange={(event) =>
                                            updateFilter("search", event.target.value)
                                        }
                                    />
                                </label>
                                <select
                                    className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm"
                                    value={filters.customer_type}
                                    onChange={(event) =>
                                        updateFilter("customer_type", event.target.value)
                                    }
                                >
                                    <option value="">All customer types</option>
                                    <option value="individual">Individual</option>
                                    <option value="company">Company</option>
                                </select>
                                <select
                                    className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm"
                                    value={filters.status}
                                    onChange={(event) => updateFilter("status", event.target.value)}
                                >
                                    <option value="">All statuses</option>
                                    <option value="active">Active</option>
                                    <option value="inactive">Inactive</option>
                                </select>
                                <Button
                                    type="button"
                                    variant={reviewOnly ? "default" : "outline"}
                                    onClick={() => {
                                        setReviewOnly((current) => !current);
                                        setCursor(null);
                                    }}
                                >
                                    Review selection
                                </Button>
                            </div>

                            {loadError ? (
                                <div className="p-4 text-sm text-red-600">
                                    {loadError}{" "}
                                    <button
                                        type="button"
                                        className="underline"
                                        onClick={() => setRevision((current) => current + 1)}
                                    >
                                        Retry
                                    </button>
                                </div>
                            ) : (
                                <div className="max-h-[48vh] overflow-y-auto">
                                    <DataTable
                                        data={loading ? [] : result.items}
                                        loading={loading}
                                        notFoundMessage="No customers found."
                                        columns={[
                                            {
                                                key: "check",
                                                label: (
                                                    <input
                                                        aria-label="Select customers on this page"
                                                        type="checkbox"
                                                        disabled={loading || !result.items.length}
                                                        checked={allShown}
                                                        onChange={() =>
                                                            setSelected((current) =>
                                                                allShown
                                                                    ? current.filter(
                                                                          (id) =>
                                                                              !result.items.some(
                                                                                  (item) =>
                                                                                      item.id === id
                                                                              )
                                                                      )
                                                                    : [
                                                                          ...new Set([
                                                                              ...current,
                                                                              ...result.items.map(
                                                                                  (item) => item.id
                                                                              ),
                                                                          ]),
                                                                      ]
                                                            )
                                                        }
                                                    />
                                                ),
                                            },
                                            "Customer",
                                            "Type / group",
                                            "Lifetime value",
                                            "Status",
                                        ]}
                                        renderRow={(customer) => (
                                            <tr
                                                key={customer.id}
                                                className="border-t border-slate-100"
                                            >
                                                <td className="p-3">
                                                    <input
                                                        aria-label={`Select ${customer.name}`}
                                                        type="checkbox"
                                                        checked={selected.includes(customer.id)}
                                                        onChange={() => toggle(customer.id)}
                                                    />
                                                </td>
                                                <td className="p-3">
                                                    <strong className="text-slate-900">
                                                        {customer.name}
                                                    </strong>
                                                    <p className="text-xs text-slate-500">
                                                        {customer.email ||
                                                            customer.phone ||
                                                            customer.customer_code}
                                                    </p>
                                                </td>
                                                <td className="p-3 text-sm text-slate-600">
                                                    <span className="capitalize">
                                                        {customer.customer_type}
                                                    </span>
                                                    {customer.customer_group
                                                        ? ` • ${customer.customer_group}`
                                                        : ""}
                                                </td>
                                                <td className="p-3 text-sm tabular-nums text-slate-700">
                                                    {Number(
                                                        customer.lifetime_value || 0
                                                    ).toLocaleString()}
                                                </td>
                                                <td className="p-3 text-sm capitalize text-slate-600">
                                                    {customer.status}
                                                </td>
                                            </tr>
                                        )}
                                    />
                                </div>
                            )}
                        </div>

                        <DataTablePagination
                            meta={result.meta}
                            cursor={cursor}
                            setCursor={setCursor}
                            loading={loading}
                        />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-4">
                        <button
                            type="button"
                            className="text-sm font-medium text-red-600"
                            onClick={() => setSelected([])}
                        >
                            Clear selection
                        </button>
                        <div className="flex gap-2">
                            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                                Cancel
                            </Button>
                            <Button
                                type="button"
                                disabled={!selected.length}
                                onClick={() => {
                                    onChange(selected);
                                    setOpen(false);
                                }}
                            >
                                Use selection
                            </Button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
