import { BadgePercent, PackageSearch, Plus, Trash2, Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Button } from "@backend/components/ui/button";
import { AppModal } from "@backend/modal/AppModal";

const inputClass =
    "min-h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-primary dark:border-slate-700 dark:bg-cDarkView";

const createTier = (minimumQuantity = "1", adjustmentValue = "10") => ({
    id: `tier-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    minimum_quantity: minimumQuantity,
    adjustment_value: adjustmentValue,
});

function emptyForm() {
    return {
        name: "",
        audience_type: "all_b2b",
        customer_group_id: "",
        scope_type: "all_products",
        category_id: "",
        adjustment_type: "percentage",
        tiers: [createTier()],
        status: "active",
    };
}

function editForm(rule) {
    return {
        name: rule.name || "",
        audience_type: rule.audience_type || "all_b2b",
        customer_group_id: String(rule.customer_group?.id || ""),
        scope_type: rule.scope_type || "all_products",
        category_id: String(rule.category?.id || ""),
        adjustment_type: rule.adjustment_type || "percentage",
        tiers: (rule.tiers || []).map((tier) =>
            createTier(String(tier.minimum_quantity), String(tier.adjustment_value))
        ),
        status: rule.status || "active",
    };
}

export default function B2BPricingRuleFormModal({
    open,
    rule = null,
    options = {},
    saving = false,
    onClose,
    onSubmit,
}) {
    const [form, setForm] = useState(emptyForm);
    const [errors, setErrors] = useState({});
    const editing = Boolean(rule);

    useEffect(() => {
        if (!open) return;
        setForm(rule ? editForm(rule) : emptyForm());
        setErrors({});
    }, [open, rule]);

    const update = (field, value) => {
        setForm((current) => ({ ...current, [field]: value }));
        setErrors((current) => ({ ...current, [field]: "" }));
    };

    const updateTier = (tierId, field, value) => {
        update(
            "tiers",
            form.tiers.map((tier) => (tier.id === tierId ? { ...tier, [field]: value } : tier))
        );
    };

    const summary = useMemo(() => buildSummary(form, options), [form, options]);

    const save = async () => {
        const nextErrors = {};
        if (!form.name.trim()) nextErrors.name = "Enter a clear rule name.";
        if (form.audience_type === "customer_group" && !form.customer_group_id) {
            nextErrors.customer_group_id = "Select a customer group.";
        }
        if (form.scope_type === "category" && !form.category_id) {
            nextErrors.category_id = "Select a product category.";
        }
        if (!form.tiers.length) nextErrors.tiers = "Add at least one quantity discount.";

        const quantities = form.tiers.map((tier) => Number(tier.minimum_quantity));
        if (quantities.some((value) => !Number.isInteger(value) || value < 1)) {
            nextErrors.tiers = "Every minimum quantity must be 1 or more.";
        } else if (new Set(quantities).size !== quantities.length) {
            nextErrors.tiers = "Each minimum quantity must be different.";
        }

        const invalidDiscount = form.tiers.some((tier) => {
            const value = Number(tier.adjustment_value);
            return value <= 0 || (form.adjustment_type === "percentage" && value > 100);
        });
        if (invalidDiscount) {
            nextErrors.tiers =
                form.adjustment_type === "percentage"
                    ? "Discount percentages must be between 0 and 100."
                    : "Discount amounts must be greater than 0.";
        }

        if (Object.keys(nextErrors).length) {
            setErrors(nextErrors);
            return;
        }

        try {
            await onSubmit?.({
                name: form.name.trim(),
                audience_type: form.audience_type,
                customer_group_id:
                    form.audience_type === "customer_group" ? Number(form.customer_group_id) : null,
                scope_type: form.scope_type,
                category_id: form.scope_type === "category" ? Number(form.category_id) : null,
                adjustment_type: form.adjustment_type,
                tiers: form.tiers.map((tier) => ({
                    minimum_quantity: Number(tier.minimum_quantity),
                    adjustment_value: Number(tier.adjustment_value),
                })),
                status: form.status,
            });
        } catch (error) {
            const validationErrors = error.response?.data?.errors || {};
            setErrors(
                Object.fromEntries(
                    Object.entries(validationErrors).map(([field, messages]) => [
                        field.startsWith("tiers.") ? "tiers" : field,
                        Array.isArray(messages) ? messages[0] : messages,
                    ])
                )
            );
        }
    };

    const footer = (
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
                Cancel
            </Button>
            <Button type="button" disabled={saving} onClick={save}>
                {saving ? "Saving..." : editing ? "Save changes" : "Create pricing rule"}
            </Button>
        </div>
    );

    return (
        <AppModal
            openModal={open}
            onClose={onClose}
            title={editing ? "Edit bulk pricing rule" : "Create bulk pricing rule"}
            subTitle="Set one automatic discount for a B2B audience and product range."
            maxWidth="sm:max-w-[820px]"
            footer={footer}
        >
            <div className="space-y-4 py-1">
                <section className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                    <SectionHeading
                        icon={BadgePercent}
                        title="Rule details"
                        text="Use a name your staff will recognize later."
                    />
                    <div className={`grid gap-4 ${editing ? "sm:grid-cols-[1fr_180px]" : ""}`}>
                        <Field label="Rule name" required error={errors.name}>
                            <input
                                className={inputClass}
                                value={form.name}
                                onChange={(event) => update("name", event.target.value)}
                                placeholder="e.g. Dealer electronics discount"
                            />
                        </Field>
                        {editing ? (
                            <Field label="Status">
                                <select
                                    className={inputClass}
                                    value={form.status}
                                    onChange={(event) => update("status", event.target.value)}
                                >
                                    <option value="active">Active</option>
                                    <option value="inactive">Inactive</option>
                                </select>
                            </Field>
                        ) : null}
                    </div>
                </section>

                <section className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                    <SectionHeading
                        icon={Users}
                        title="Who receives the discount?"
                        text="Choose all approved B2B customers or one customer group."
                    />
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Customer audience">
                            <select
                                className={inputClass}
                                value={form.audience_type}
                                onChange={(event) => {
                                    update("audience_type", event.target.value);
                                    if (event.target.value !== "customer_group") {
                                        update("customer_group_id", "");
                                    }
                                }}
                            >
                                <option value="all_b2b">All approved B2B customers</option>
                                <option value="customer_group">One customer group</option>
                            </select>
                        </Field>
                        {form.audience_type === "customer_group" ? (
                            <Field label="Customer group" required error={errors.customer_group_id}>
                                <select
                                    className={inputClass}
                                    value={form.customer_group_id}
                                    onChange={(event) =>
                                        update("customer_group_id", event.target.value)
                                    }
                                >
                                    <option value="">Select customer group</option>
                                    {(options.groups || []).map((group) => (
                                        <option key={group.id} value={group.id}>
                                            {group.name}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                        ) : null}
                    </div>
                </section>

                <section className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                    <SectionHeading
                        icon={PackageSearch}
                        title="Which products are included?"
                        text="Category rules include products in that Ecommerce category."
                    />
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Product range">
                            <select
                                className={inputClass}
                                value={form.scope_type}
                                onChange={(event) => {
                                    update("scope_type", event.target.value);
                                    if (event.target.value !== "category") {
                                        update("category_id", "");
                                    }
                                }}
                            >
                                <option value="all_products">All products</option>
                                <option value="category">One category</option>
                            </select>
                        </Field>
                        {form.scope_type === "category" ? (
                            <Field label="Product category" required error={errors.category_id}>
                                <select
                                    className={inputClass}
                                    value={form.category_id}
                                    onChange={(event) => update("category_id", event.target.value)}
                                >
                                    <option value="">Select category</option>
                                    {(options.categories || []).map((category) => (
                                        <option key={category.id} value={category.id}>
                                            {category.name}
                                            {category.path ? ` — ${category.path}` : ""}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                        ) : null}
                    </div>
                </section>

                <section className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                    <SectionHeading
                        icon={BadgePercent}
                        title="Quantity discounts"
                        text="Higher quantities use the best matching discount."
                    />
                    <div className="mb-3 grid gap-4 sm:grid-cols-2">
                        <Field label="Discount method">
                            <select
                                className={inputClass}
                                value={form.adjustment_type}
                                onChange={(event) => update("adjustment_type", event.target.value)}
                            >
                                <option value="percentage">Percentage off regular price</option>
                                <option value="fixed_amount">Fixed amount off regular price</option>
                            </select>
                        </Field>
                    </div>
                    <div className="space-y-2">
                        {form.tiers.map((tier, index) => (
                            <div
                                key={tier.id}
                                className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-cDarkBody sm:grid-cols-[1fr_1fr_auto] sm:items-end"
                            >
                                <Field label="Buy at least">
                                    <input
                                        type="number"
                                        min="1"
                                        className={inputClass}
                                        value={tier.minimum_quantity}
                                        onChange={(event) =>
                                            updateTier(
                                                tier.id,
                                                "minimum_quantity",
                                                event.target.value
                                            )
                                        }
                                    />
                                </Field>
                                <Field
                                    label={
                                        form.adjustment_type === "percentage"
                                            ? "Discount (%)"
                                            : "Amount off"
                                    }
                                >
                                    <input
                                        type="number"
                                        min="0.01"
                                        max={
                                            form.adjustment_type === "percentage"
                                                ? "100"
                                                : undefined
                                        }
                                        step="0.01"
                                        className={inputClass}
                                        value={tier.adjustment_value}
                                        onChange={(event) =>
                                            updateTier(
                                                tier.id,
                                                "adjustment_value",
                                                event.target.value
                                            )
                                        }
                                    />
                                </Field>
                                <Button
                                    type="button"
                                    variant="outline"
                                    title={`Remove quantity discount ${index + 1}`}
                                    className="size-10 p-0 text-red-600"
                                    disabled={form.tiers.length === 1}
                                    onClick={() =>
                                        update(
                                            "tiers",
                                            form.tiers.filter((item) => item.id !== tier.id)
                                        )
                                    }
                                >
                                    <Trash2 size={15} />
                                </Button>
                            </div>
                        ))}
                    </div>
                    {errors.tiers ? (
                        <p className="mt-2 text-xs font-medium text-red-600">{errors.tiers}</p>
                    ) : null}
                    <Button
                        type="button"
                        variant="outline"
                        className="mt-3 gap-2"
                        onClick={() => update("tiers", [...form.tiers, createTier("", "")])}
                    >
                        <Plus size={15} /> Add quantity discount
                    </Button>
                </section>

                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                    <p className="font-semibold">Rule summary</p>
                    <p className="mt-1">{summary}</p>
                    <p className="mt-1 text-xs text-emerald-700">
                        A product-specific B2B price overrides this bulk rule.
                    </p>
                </div>
            </div>
        </AppModal>
    );
}

function SectionHeading({ icon: Icon, title, text }) {
    return (
        <div className="mb-4 flex items-start gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Icon size={16} />
            </span>
            <div>
                <h3 className="text-sm font-semibold">{title}</h3>
                <p className="mt-0.5 text-xs text-slate-500">{text}</p>
            </div>
        </div>
    );
}

function Field({ label, required = false, error, children }) {
    return (
        <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">
                {label}
                {required ? <span className="text-red-500"> *</span> : null}
            </span>
            {children}
            {error ? <span className="mt-1 block text-xs text-red-600">{error}</span> : null}
        </label>
    );
}

function buildSummary(form, options) {
    const group = (options.groups || []).find(
        (item) => String(item.id) === String(form.customer_group_id)
    );
    const category = (options.categories || []).find(
        (item) => String(item.id) === String(form.category_id)
    );
    const audience =
        form.audience_type === "customer_group"
            ? group?.name || "The selected customer group"
            : "All approved B2B customers";
    const products =
        form.scope_type === "category"
            ? `${category?.name || "the selected category"} products`
            : "all products";
    const firstTier = [...form.tiers].sort(
        (a, b) => Number(a.minimum_quantity) - Number(b.minimum_quantity)
    )[0];
    const discount = firstTier?.adjustment_value || "0";
    const adjustment =
        form.adjustment_type === "percentage" ? `${discount}% off` : `${discount} off`;

    return `${audience} get ${adjustment} ${products} when buying at least ${firstTier?.minimum_quantity || 1}.`;
}
