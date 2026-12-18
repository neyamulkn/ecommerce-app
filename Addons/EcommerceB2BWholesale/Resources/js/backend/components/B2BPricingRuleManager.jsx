import { BadgePercent, Edit, Loader2, Plus, Search, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@backend/components/ui/table";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { toastNotify } from "@backend/utils/toast";

import { b2bWholesaleService } from "../services/b2bWholesaleService";
import B2BPricingRuleFormModal from "./B2BPricingRuleFormModal";

const inputClass =
    "min-h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-primary dark:border-slate-700 dark:bg-cDarkView";
const emptyMeta = { current_page: 1, last_page: 1, total: 0, from: 0, to: 0 };

export default function B2BPricingRuleManager() {
    const [items, setItems] = useState([]);
    const [options, setOptions] = useState({ groups: [], categories: [] });
    const [filters, setFilters] = useState({
        search: "",
        status: "",
        customer_group_id: "",
        per_page: 15,
    });
    const [page, setPage] = useState(1);
    const [meta, setMeta] = useState(emptyMeta);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [modal, setModal] = useState({ open: false, rule: null });
    const confirmModal = useConfirmAlertModalHook();

    const load = useCallback(
        async (nextPage = page, nextFilters = filters) => {
            setLoading(true);
            try {
                const response = await b2bWholesaleService.pricingRules({
                    page: nextPage,
                    ...nextFilters,
                });
                const payload = response.data?.data || {};
                setItems(payload.items || []);
                setMeta(payload.meta || emptyMeta);
            } catch (error) {
                toastNotify.error(
                    error.response?.data?.message || "Failed to load bulk pricing rules."
                );
            } finally {
                setLoading(false);
            }
        },
        [page, filters]
    );

    useEffect(() => {
        b2bWholesaleService
            .pricingRuleOptions()
            .then((response) => setOptions(response.data?.data || { groups: [], categories: [] }))
            .catch(() => toastNotify.error("Failed to load pricing rule options."));
    }, []);

    useEffect(() => {
        load(page, filters);
    }, [page]);

    const applyFilters = (nextFilters) => {
        setFilters(nextFilters);
        if (page === 1) load(1, nextFilters);
        else setPage(1);
    };

    const submit = async (payload) => {
        setSaving(true);
        try {
            const response = modal.rule
                ? await b2bWholesaleService.updatePricingRule(modal.rule.id, payload)
                : await b2bWholesaleService.createPricingRule(payload);
            toastNotify.success(response.data?.message || "Bulk pricing rule saved.");
            setModal({ open: false, rule: null });
            await load(page, filters);
        } catch (error) {
            throw error;
        } finally {
            setSaving(false);
        }
    };

    const remove = async (rule) => {
        const confirmed = await confirmModal.configAlertModal({
            title: "Delete bulk pricing rule?",
            message: `${rule.name} will stop applying to future carts and orders.`,
            type: "danger",
            confirmText: "Delete rule",
        });
        if (!confirmed) return;

        try {
            const response = await b2bWholesaleService.deletePricingRule(rule.id);
            toastNotify.success(response.data?.message || "Bulk pricing rule deleted.");
            const nextPage = items.length === 1 && page > 1 ? page - 1 : page;
            if (nextPage !== page) setPage(nextPage);
            else await load(nextPage, filters);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to delete pricing rule.");
        } finally {
            confirmModal.handleAlertClose();
        }
    };

    return (
        <div className="space-y-5 p-4 md:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-xl font-semibold text-slate-900 dark:text-white">
                        Bulk pricing rules
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Apply automatic B2B discounts without editing every product.
                    </p>
                </div>
                <Button
                    type="button"
                    className="gap-2"
                    onClick={() => setModal({ open: true, rule: null })}
                >
                    <Plus size={16} /> Create pricing rule
                </Button>
            </div>

            <div className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-800">
                Product-specific B2B prices override these automatic bulk rules. Sale and campaign
                prices are not used as the discount base.
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-cDarkView">
                <div className="grid gap-3 border-b border-slate-200 p-4 sm:grid-cols-[1fr_190px_170px_auto] dark:border-slate-700">
                    <label className="relative">
                        <Search className="absolute left-3 top-3 text-slate-400" size={16} />
                        <input
                            className={`${inputClass} w-full pl-9`}
                            value={filters.search}
                            onChange={(event) =>
                                setFilters((current) => ({
                                    ...current,
                                    search: event.target.value,
                                }))
                            }
                            onKeyDown={(event) => event.key === "Enter" && applyFilters(filters)}
                            placeholder="Search rule name..."
                        />
                    </label>
                    <select
                        className={inputClass}
                        value={filters.customer_group_id}
                        onChange={(event) =>
                            applyFilters({
                                ...filters,
                                customer_group_id: event.target.value,
                            })
                        }
                    >
                        <option value="">All customer audiences</option>
                        {options.groups.map((group) => (
                            <option key={group.id} value={group.id}>
                                {group.name}
                            </option>
                        ))}
                    </select>
                    <select
                        className={inputClass}
                        value={filters.status}
                        onChange={(event) =>
                            applyFilters({ ...filters, status: event.target.value })
                        }
                    >
                        <option value="">All statuses</option>
                        <option value="active">Active</option>
                        <option value="inactive">Inactive</option>
                    </select>
                    <Button type="button" variant="outline" onClick={() => applyFilters(filters)}>
                        Search
                    </Button>
                </div>

                <div className="overflow-x-auto">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Rule</TableHead>
                                <TableHead>Customers</TableHead>
                                <TableHead>Products</TableHead>
                                <TableHead>Quantity discounts</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {loading ? (
                                <TableRow>
                                    <TableCell colSpan={6} className="py-14 text-center">
                                        <Loader2 className="mx-auto size-5 animate-spin text-slate-400" />
                                    </TableCell>
                                </TableRow>
                            ) : items.length ? (
                                items.map((rule) => (
                                    <TableRow key={rule.id}>
                                        <TableCell>
                                            <p className="font-semibold text-slate-900 dark:text-white">
                                                {rule.name}
                                            </p>
                                            <p className="mt-0.5 text-xs text-slate-400">
                                                Based on regular or variation price
                                            </p>
                                        </TableCell>
                                        <TableCell>{audienceLabel(rule)}</TableCell>
                                        <TableCell>{productScopeLabel(rule)}</TableCell>
                                        <TableCell>
                                            <div className="flex max-w-72 flex-wrap gap-1.5">
                                                {(rule.tiers || []).map((tier) => (
                                                    <span
                                                        key={tier.minimum_quantity}
                                                        className="rounded-full bg-primary/10 px-2 py-1 text-xs font-semibold text-primary"
                                                    >
                                                        {tier.minimum_quantity}+ ·{" "}
                                                        {tier.adjustment_value}
                                                        {rule.adjustment_type === "percentage"
                                                            ? "% off"
                                                            : " off"}
                                                    </span>
                                                ))}
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <Status value={rule.status} />
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex justify-end gap-1">
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    title="Edit bulk pricing rule"
                                                    onClick={() => setModal({ open: true, rule })}
                                                >
                                                    <Edit size={15} />
                                                </Button>
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    title="Delete bulk pricing rule"
                                                    className="text-red-600"
                                                    onClick={() => remove(rule)}
                                                >
                                                    <Trash2 size={15} />
                                                </Button>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={6} className="py-14 text-center">
                                        <BadgePercent className="mx-auto mb-2 size-8 text-slate-300" />
                                        <p className="font-medium text-slate-700 dark:text-slate-200">
                                            No bulk pricing rules yet
                                        </p>
                                        <p className="mt-1 text-sm text-slate-500">
                                            Create one rule to discount all products or a category.
                                        </p>
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </div>

                <DataTablePagination
                    meta={meta}
                    page={page}
                    setPage={setPage}
                    loading={loading}
                    perPage={filters.per_page}
                    onPerPageChange={(value) =>
                        applyFilters({ ...filters, per_page: Number(value) || 15 })
                    }
                />
            </div>

            <B2BPricingRuleFormModal
                open={modal.open}
                rule={modal.rule}
                options={options}
                saving={saving}
                onClose={() => setModal({ open: false, rule: null })}
                onSubmit={submit}
            />
            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />
        </div>
    );
}

function audienceLabel(rule) {
    return rule.audience_type === "customer_group"
        ? rule.customer_group?.name || "Customer group"
        : "All approved B2B customers";
}

function productScopeLabel(rule) {
    return rule.scope_type === "category"
        ? rule.category?.name || "Product category"
        : "All products";
}

function Status({ value }) {
    return (
        <span
            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                value === "active"
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-slate-100 text-slate-600"
            }`}
        >
            {value === "active" ? "Active" : "Inactive"}
        </span>
    );
}
