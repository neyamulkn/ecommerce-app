import { Building2, ChevronLeft, ChevronRight, Loader2, Search, Users } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Button } from "@backend/components/ui/button";
import { Checkbox } from "@backend/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";

import { b2bWholesaleService } from "../services/b2bWholesaleService";
import B2BCustomerGroupRuleBuilder from "./B2BCustomerGroupRuleBuilder";

const inputClass =
    "min-h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-primary dark:border-slate-700 dark:bg-cDarkView";
const emptyMeta = { current_page: 1, last_page: 1, total: 0, from: 0, to: 0 };

function emptyForm() {
    return {
        name: "",
        description: "",
        assignment_method: "manual",
        rule_filters: {},
        status: "active",
    };
}

export default function B2BCustomerGroupFormModal({
    open,
    group = null,
    saving = false,
    onClose,
    onSubmit,
}) {
    const editing = Boolean(group?.id);
    const [form, setForm] = useState(emptyForm);
    const [selectedIds, setSelectedIds] = useState(() => new Set());
    const [customers, setCustomers] = useState([]);
    const [meta, setMeta] = useState(emptyMeta);
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState("");
    const [loadingGroup, setLoadingGroup] = useState(false);
    const [loadingCustomers, setLoadingCustomers] = useState(false);
    const [errors, setErrors] = useState({});
    const [automaticCount, setAutomaticCount] = useState(0);
    const [refreshToken, setRefreshToken] = useState(0);
    const automatic = form.assignment_method === "automatic";

    const loadCustomers = useCallback(async () => {
        if (!open || automatic) return;
        setLoadingCustomers(true);
        try {
            const response = await b2bWholesaleService.groupCustomerOptions({
                search,
                group_id: group?.id || undefined,
                page,
                per_page: 10,
            });
            const payload = response.data?.data || {};
            setCustomers(payload.items || []);
            setMeta(payload.meta || emptyMeta);
        } finally {
            setLoadingCustomers(false);
        }
    }, [automatic, group?.id, open, page, search]);

    useEffect(() => {
        if (!open) return;

        setErrors({});
        setPage(1);
        setSearch("");
        setSelectedIds(new Set());
        setAutomaticCount(0);
        setForm(
            group
                ? {
                      name: group.name || "",
                      description: group.description || "",
                      assignment_method: group.assignment_method || "manual",
                      rule_filters: group.filters || {},
                      status: group.status || "active",
                  }
                : emptyForm()
        );

        if (group?.id) {
            setLoadingGroup(true);
            b2bWholesaleService
                .group(group.id)
                .then((response) => {
                    const details = response.data?.data || {};
                    setSelectedIds(new Set((details.customer_ids || []).map(Number)));
                    setForm((current) => ({
                        ...current,
                        assignment_method: details.assignment_method || "manual",
                        rule_filters: details.filters || {},
                    }));
                    setAutomaticCount(Number(details.estimated_count || 0));
                })
                .finally(() => setLoadingGroup(false));
        }
    }, [group, open]);

    useEffect(() => {
        const timer = setTimeout(loadCustomers, 300);
        return () => clearTimeout(timer);
    }, [loadCustomers]);

    const update = (field, value) => {
        setForm((current) => ({ ...current, [field]: value }));
        setErrors((current) => ({ ...current, [field]: "" }));
    };

    const toggleCustomer = (customerId, checked) => {
        setSelectedIds((current) => {
            const next = new Set(current);
            if (checked) next.add(Number(customerId));
            else next.delete(Number(customerId));
            return next;
        });
    };

    const visibleIds = useMemo(() => customers.map((customer) => Number(customer.id)), [customers]);
    const allVisibleSelected =
        visibleIds.length > 0 && visibleIds.every((customerId) => selectedIds.has(customerId));
    const toggleVisible = (checked) => {
        setSelectedIds((current) => {
            const next = new Set(current);
            visibleIds.forEach((customerId) => {
                if (checked) next.add(customerId);
                else next.delete(customerId);
            });
            return next;
        });
    };

    const save = async () => {
        const nextErrors = {};
        if (!form.name.trim()) nextErrors.name = "Group name is required.";
        if (Object.keys(nextErrors).length) return setErrors(nextErrors);

        try {
            await onSubmit?.({
                ...form,
                name: form.name.trim(),
                description: form.description.trim() || null,
                filters: automatic ? form.rule_filters || {} : null,
                customer_ids: automatic ? [] : Array.from(selectedIds),
            });
        } catch (error) {
            const validationErrors = error.response?.data?.errors || {};
            setErrors(
                Object.fromEntries(
                    Object.entries(validationErrors).map(([field, messages]) => [
                        field,
                        Array.isArray(messages) ? messages[0] : messages,
                    ])
                )
            );
        }
    };

    const details = (
        <GroupDetails form={form} errors={errors} editing={editing} onChange={update} />
    );
    const selectedCount = automatic ? automaticCount : selectedIds.size;

    return (
        <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
            <DialogContent className="flex max-h-[92vh] w-[min(1120px,calc(100vw-2rem))] max-w-none flex-col gap-0 overflow-hidden p-0">
                <div className="shrink-0 border-b border-slate-200 bg-white px-5 py-4 md:px-6 dark:border-slate-700 dark:bg-cDarkView">
                    <DialogHeader>
                        <DialogTitle>
                            {editing ? "Edit customer group" : "Create customer group"}
                        </DialogTitle>
                        <p className="text-sm text-slate-500">
                            {automatic
                                ? "Choose filters on the left and review matching customers before saving."
                                : "Search and select customers already available in Customer Management."}
                        </p>
                    </DialogHeader>
                </div>

                {automatic ? (
                    <div className="min-h-0 flex-1 overflow-y-auto lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(360px,0.9fr)] lg:overflow-hidden">
                        <B2BCustomerGroupRuleBuilder
                            value={form.rule_filters}
                            refreshToken={refreshToken}
                            leftHeader={details}
                            onChange={(ruleFilters) => update("rule_filters", ruleFilters)}
                            onCountChange={setAutomaticCount}
                        />
                    </div>
                ) : (
                    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 md:p-6">
                        {details}
                        <ManualCustomerPicker
                            customers={customers}
                            meta={meta}
                            page={page}
                            search={search}
                            selectedIds={selectedIds}
                            loading={loadingCustomers || loadingGroup}
                            allVisibleSelected={allVisibleSelected}
                            onSearch={(value) => {
                                setPage(1);
                                setSearch(value);
                            }}
                            onPageChange={setPage}
                            onToggle={toggleCustomer}
                            onToggleVisible={toggleVisible}
                            groupId={group?.id}
                        />
                    </div>
                )}

                <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-4 md:px-6 dark:border-slate-700 dark:bg-cDarkView">
                    <p className="text-sm text-slate-500">
                        <strong className="text-slate-800 dark:text-slate-100">
                            {selectedCount.toLocaleString()}
                        </strong>{" "}
                        customers {automatic ? "matched" : "selected"}
                    </p>
                    <div className="flex flex-wrap justify-end gap-2">
                        <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
                            Cancel
                        </Button>
                        {automatic ? (
                            <Button
                                type="button"
                                variant="outline"
                                disabled={saving}
                                onClick={() => setRefreshToken((current) => current + 1)}
                            >
                                Refresh results
                            </Button>
                        ) : null}
                        <Button
                            type="button"
                            disabled={saving || loadingGroup || (automatic && selectedCount === 0)}
                            onClick={save}
                        >
                            {saving
                                ? "Saving..."
                                : `${editing ? "Save changes" : "Create group"}${selectedCount ? ` (${selectedCount.toLocaleString()})` : ""}`}
                        </Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}

function GroupDetails({ form, errors, editing, onChange }) {
    return (
        <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-cDarkView">
            <div className="mb-4 flex items-center gap-2">
                <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Building2 size={16} />
                </span>
                <div>
                    <h3 className="text-sm font-semibold">Group details</h3>
                    <p className="text-xs text-slate-500">
                        Name the group and choose how customers join.
                    </p>
                </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Group name" required error={errors.name}>
                    <input
                        autoFocus
                        className={inputClass}
                        value={form.name}
                        onChange={(event) => onChange("name", event.target.value)}
                        placeholder="e.g. Dealer"
                    />
                </Field>
                {editing ? (
                    <Field label="Status">
                        <select
                            className={inputClass}
                            value={form.status}
                            onChange={(event) => onChange("status", event.target.value)}
                        >
                            <option value="active">Active</option>
                            <option value="inactive">Inactive</option>
                        </select>
                    </Field>
                ) : null}
                <Field label="Assignment method">
                    <select
                        className={inputClass}
                        value={form.assignment_method}
                        onChange={(event) => onChange("assignment_method", event.target.value)}
                    >
                        <option value="manual">Select customers manually</option>
                        <option value="automatic">Match customers automatically</option>
                    </select>
                </Field>
                <Field label="Description" className="sm:col-span-2">
                    <textarea
                        rows={2}
                        className={`${inputClass} py-2`}
                        value={form.description}
                        onChange={(event) => onChange("description", event.target.value)}
                        placeholder="Who should belong to this group?"
                    />
                </Field>
            </div>
        </section>
    );
}

function ManualCustomerPicker({
    customers,
    meta,
    page,
    search,
    selectedIds,
    loading,
    allVisibleSelected,
    onSearch,
    onPageChange,
    onToggle,
    onToggleVisible,
    groupId,
}) {
    return (
        <section className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
            <div className="border-b border-slate-200 p-4 dark:border-slate-700">
                <div className="mb-3 flex items-center justify-between gap-3">
                    <div>
                        <h3 className="text-sm font-semibold">Select customers</h3>
                        <p className="text-xs text-slate-500">
                            Customers in another group will move here when saved.
                        </p>
                    </div>
                    <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                        {selectedIds.size} selected
                    </span>
                </div>
                <label className="relative block">
                    <Search className="absolute left-3 top-3 text-slate-400" size={16} />
                    <input
                        className={`${inputClass} pl-9`}
                        value={search}
                        onChange={(event) => onSearch(event.target.value)}
                        placeholder="Search customer name, phone, email or code..."
                    />
                </label>
            </div>

            <div className="max-h-[360px] overflow-auto">
                <table className="w-full min-w-[720px] text-left text-sm">
                    <thead className="sticky top-0 z-10 bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800">
                        <tr>
                            <th className="w-12 px-4 py-3">
                                <Checkbox
                                    checked={allVisibleSelected}
                                    onCheckedChange={(checked) => onToggleVisible(Boolean(checked))}
                                />
                            </th>
                            <th className="px-3 py-3">Customer</th>
                            <th className="px-3 py-3">Contact</th>
                            <th className="px-3 py-3">Country</th>
                            <th className="px-3 py-3">Current group</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                        {loading ? (
                            <tr>
                                <td colSpan={5} className="py-12 text-center">
                                    <Loader2 className="mx-auto size-5 animate-spin text-slate-400" />
                                </td>
                            </tr>
                        ) : customers.length ? (
                            customers.map((customer) => {
                                const selected = selectedIds.has(Number(customer.id));
                                const moving =
                                    selected &&
                                    customer.current_group_id &&
                                    Number(customer.current_group_id) !== Number(groupId);
                                return (
                                    <tr
                                        key={customer.id}
                                        className={selected ? "bg-primary/5" : ""}
                                    >
                                        <td className="px-4 py-3">
                                            <Checkbox
                                                checked={selected}
                                                onCheckedChange={(checked) =>
                                                    onToggle(customer.id, Boolean(checked))
                                                }
                                            />
                                        </td>
                                        <td className="px-3 py-3">
                                            <p className="font-medium text-slate-900 dark:text-white">
                                                {customer.company_name || customer.name}
                                            </p>
                                            <p className="text-xs text-slate-400">
                                                {customer.customer_code || `#${customer.id}`}
                                            </p>
                                        </td>
                                        <td className="px-3 py-3">
                                            <p>{customer.name}</p>
                                            <p className="text-xs text-slate-400">
                                                {customer.phone || customer.email || "—"}
                                            </p>
                                        </td>
                                        <td className="px-3 py-3">{customer.country || "—"}</td>
                                        <td className="px-3 py-3">
                                            {customer.current_group_name ? (
                                                <span
                                                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${moving ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-600"}`}
                                                >
                                                    {moving ? "Move from " : ""}
                                                    {customer.current_group_name}
                                                </span>
                                            ) : (
                                                <span className="text-xs text-slate-400">
                                                    Not assigned
                                                </span>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })
                        ) : (
                            <tr>
                                <td colSpan={5} className="py-12 text-center">
                                    <Users className="mx-auto mb-2 size-7 text-slate-300" />
                                    <p className="text-sm text-slate-500">No customers found.</p>
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-500 dark:border-slate-700">
                <span>
                    {meta.total ? `${meta.from}-${meta.to} of ${meta.total}` : "0 customers"}
                </span>
                <div className="flex items-center gap-2">
                    <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        disabled={page <= 1 || loading}
                        onClick={() => onPageChange(Math.max(1, page - 1))}
                    >
                        <ChevronLeft size={15} />
                    </Button>
                    <span>
                        Page {meta.current_page || 1} of {meta.last_page || 1}
                    </span>
                    <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        disabled={page >= (meta.last_page || 1) || loading}
                        onClick={() => onPageChange(page + 1)}
                    >
                        <ChevronRight size={15} />
                    </Button>
                </div>
            </div>
        </section>
    );
}

function Field({ label, required = false, error, className = "", children }) {
    return (
        <label className={`block ${className}`}>
            <span className="mb-1.5 block text-sm font-semibold">
                {label}
                {required ? <span className="text-red-500"> *</span> : null}
            </span>
            {children}
            {error ? <span className="mt-1 block text-xs text-red-600">{error}</span> : null}
        </label>
    );
}
