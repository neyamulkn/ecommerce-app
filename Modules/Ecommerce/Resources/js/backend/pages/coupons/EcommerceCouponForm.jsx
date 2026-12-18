import { RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import InputSelect from "@backend/components/input/InputSelect";
import MultiSelectDropdown from "@backend/components/input/MultiSelectDropdown";
import RequiredMark from "@backend/components/input/RequiredMark";
import DateTimeInput from "@backend/components/input/DateTimeInput";
import PageTitle from "@backend/components/PageTitle";
import { useValidatorHook } from "@backend/hooks/useValidatorHook";
import { toastNotify } from "@backend/utils/toast";

import { ecommerceCouponService } from "../../services/ecommerceCouponService";
import CouponRecordPicker from "./components/CouponRecordPicker";

const base = "/admin/ecommerce/coupons";
const controlClass =
    "w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm focus:border-blue-500 focus:outline-none";
const inputClass = `mt-1 ${controlClass}`;
const defaults = {
    code: "",
    name: "",
    type: "percentage",
    value: 10,
    minimum_purchase: 0,
    maximum_discount: "",
    usage_limit: "",
    uses_per_customer: "",
    is_active: true,
    starts_at: "",
    ends_at: "",
    conditions: {
        applies_to: "all",
        product_ids: [],
        category_ids: [],
        collection_ids: [],
        customer_scope: "all",
        customer_ids: [],
        audience_ids: [],
        customer_rules: {},
        excluded_product_ids: [],
        excluded_category_ids: [],
        first_order_only: false,
        allow_sale_products: true,
    },
};
const localDate = (value) => {
    if (!value) return "";
    const date = new Date(value);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const shiftLocalDateTime = (value, minutes) => {
    if (!value) return undefined;
    const date = new Date(value);
    date.setMinutes(date.getMinutes() + minutes);

    return localDate(date);
};

const generateCouponCode = () => {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const values = new Uint32Array(8);

    if (globalThis.crypto?.getRandomValues) {
        globalThis.crypto.getRandomValues(values);
    } else {
        for (let index = 0; index < values.length; index += 1) {
            values[index] = Math.floor(Math.random() * alphabet.length);
        }
    }

    const suffix = Array.from(values, (value) => alphabet[value % alphabet.length]).join("");

    return `SAVE-${suffix}`;
};

export default function EcommerceCouponForm() {
    const { id } = useParams();
    const navigate = useNavigate();
    const formRef = useRef(null);
    const [form, setForm] = useState(defaults);
    const [loading, setLoading] = useState(Boolean(id));
    const [saving, setSaving] = useState(false);
    const [loadError, setLoadError] = useState("");
    const validationDependency = `${loading}:${form.type}:${form.conditions.applies_to}:${form.conditions.customer_scope}`;
    const { errors, setErrors, validateAllInputs, validateField } = useValidatorHook(
        formRef,
        validationDependency
    );

    useEffect(() => {
        if (!id) return;
        let active = true;
        ecommerceCouponService
            .show(id)
            .then(({ data }) => {
                if (!active) return;
                const coupon = data.data;
                setForm({
                    ...defaults,
                    ...coupon,
                    starts_at: localDate(coupon.starts_at),
                    ends_at: localDate(coupon.ends_at),
                    conditions: { ...defaults.conditions, ...coupon.conditions },
                });
            })
            .catch(() => {
                if (active) setLoadError("Unable to load this coupon.");
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [id]);

    const change = (name, value) => {
        setForm((current) => ({ ...current, [name]: value }));
        validateField(name, value);
    };
    const changeDiscountType = (nextType) => {
        setForm((current) => {
            if (current.type === nextType) return current;

            return {
                ...current,
                type: nextType,
                value: nextType === "free_shipping" ? 0 : "",
                maximum_discount: nextType === "percentage" ? current.maximum_discount : "",
            };
        });
        setErrors((current) => {
            const next = { ...current };
            delete next.type;
            delete next.value;
            delete next.maximum_discount;
            return next;
        });
        validateField("type", nextType);
    };
    const condition = (name, value) => {
        setForm((current) => ({
            ...current,
            conditions: { ...current.conditions, [name]: value },
        }));
        validateField(`conditions.${name}`, Array.isArray(value) ? value.join(",") : value);
    };
    const rule = (name, value) => {
        setForm((current) => ({
            ...current,
            conditions: {
                ...current.conditions,
                customer_rules: { ...current.conditions.customer_rules, [name]: value },
            },
        }));
        const nextRules = { ...form.conditions.customer_rules, [name]: value };
        validateField(`conditions.customer_rules.${name}`, value);
        validateField(
            "conditions.customer_rules",
            Object.values(nextRules).some((ruleValue) => ruleValue !== "" && ruleValue !== null)
                ? "configured"
                : ""
        );
    };
    const changeProductScope = (scope) =>
        setForm((current) => ({
            ...current,
            conditions: {
                ...current.conditions,
                applies_to: scope,
                product_ids: [],
                category_ids: [],
                collection_ids: [],
            },
        }));
    const changeCustomerScope = (scope) =>
        setForm((current) => ({
            ...current,
            conditions: {
                ...current.conditions,
                customer_scope: scope,
                customer_ids: [],
                audience_ids: [],
                customer_rules: {},
            },
        }));

    const save = async (event) => {
        event.preventDefault();
        const validationErrors = validateAllInputs();
        if (form.starts_at && form.ends_at && new Date(form.ends_at) <= new Date(form.starts_at)) {
            validationErrors.ends_at = ["Ends at must be after starts at."];
            setErrors(validationErrors);
        }
        if (Object.keys(validationErrors).length) {
            toastNotify.error("Please check the required fields.");
            return;
        }

        setSaving(true);
        setErrors({});
        try {
            const data = structuredClone(form);
            data.value = data.type === "free_shipping" ? 0 : data.value;
            ["maximum_discount", "usage_limit", "uses_per_customer"].forEach((key) => {
                data[key] = data[key] === "" ? null : data[key];
            });
            ["starts_at", "ends_at"].forEach((key) => {
                data[key] = data[key] ? new Date(data[key]).toISOString() : null;
            });
            data.conditions.customer_rules =
                data.conditions.customer_scope === "matching"
                    ? Object.fromEntries(
                          Object.entries(data.conditions.customer_rules).filter(
                              ([, value]) => value !== ""
                          )
                      )
                    : {};
            await ecommerceCouponService.save(id, data);
            toastNotify.success("Coupon saved.");
            navigate(base);
        } catch (error) {
            setErrors(error.response?.data?.errors || {});
            toastNotify.error(error.response?.data?.message || "Unable to save coupon.");
        } finally {
            setSaving(false);
        }
    };

    const field = (name, label, type = "number", placeholder = "", required = false) => (
        <label className="block text-sm font-medium text-slate-700">
            {label}
            {required ? <RequiredMark /> : null}
            <input
                title={label}
                type={type}
                name={name}
                required={required}
                data-label={label}
                min={type === "number" ? 0 : undefined}
                step={type === "number" ? "any" : undefined}
                placeholder={placeholder}
                className={inputClass}
                value={form[name] ?? ""}
                onChange={(event) => change(name, event.target.value)}
            />
            {errors[name] && <span className="mt-1 block text-red-600">{errors[name][0]}</span>}
        </label>
    );

    if (loading)
        return <div className="animate-pulse rounded-xl bg-slate-100 p-12">Loading coupon…</div>;
    if (loadError)
        return (
            <div role="alert">
                {loadError} <Link to={base}>Back to coupons</Link>
            </div>
        );

    return (
        <div className="mx-auto max-w-4xl space-y-5">
            <PageTitle title={id ? "Edit coupon" : "Create coupon"} />
            <h1 className="text-2xl font-semibold">{id ? "Edit coupon" : "Create coupon"}</h1>
            <form ref={formRef} onSubmit={save} noValidate className="space-y-5">
                <fieldset disabled={saving} className="space-y-5">
                    <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
                        <h2 className="mb-4 font-semibold">Coupon details</h2>
                        <div className="grid gap-4 sm:grid-cols-2">
                            {field(
                                "name",
                                "Coupon name",
                                "text",
                                "e.g. Eid welcome discount",
                                true
                            )}
                            <label className="block text-sm font-medium text-slate-700">
                                Coupon code <RequiredMark />
                                <div className="relative mt-1">
                                    <input
                                        title="Coupon code"
                                        type="text"
                                        name="code"
                                        required
                                        data-label="Coupon code"
                                        placeholder="e.g. WELCOME10"
                                        className={`${controlClass} pr-28`}
                                        value={form.code}
                                        onChange={(event) => change("code", event.target.value)}
                                    />
                                    <button
                                        type="button"
                                        title="Generate coupon code"
                                        aria-label="Generate coupon code"
                                        className="absolute right-1.5 top-1/2 flex h-8 -translate-y-1/2 items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-600 transition-colors hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                                        onClick={() => change("code", generateCouponCode())}
                                    >
                                        <RefreshCw aria-hidden="true" className="size-3.5" />
                                        Generate
                                    </button>
                                </div>
                                {errors.code && (
                                    <span className="mt-1 block text-red-600">
                                        {errors.code[0]}
                                    </span>
                                )}
                            </label>
                            <InputSelect
                                name="type"
                                label="Discount type"
                                required
                                triggerClassName="h-[46px]"
                                value={form.type}
                                options={[
                                    { value: "percentage", label: "Percentage" },
                                    { value: "fixed", label: "Fixed amount" },
                                    { value: "free_shipping", label: "Free shipping" },
                                ]}
                                onChange={changeDiscountType}
                            />
                            {form.type !== "free_shipping" &&
                                field(
                                    "value",
                                    form.type === "percentage" ? "Discount (%)" : "Discount amount",
                                    "number",
                                    "",
                                    true
                                )}
                            {field(
                                "minimum_purchase",
                                "Minimum qualifying subtotal",
                                "number",
                                "",
                                true
                            )}
                            {form.type === "percentage" &&
                                field(
                                    "maximum_discount",
                                    "Maximum discount",
                                    "number",
                                    "No maximum"
                                )}
                            <DateTimeInput
                                name="starts_at"
                                label="Starts at"
                                value={form.starts_at}
                                max={shiftLocalDateTime(form.ends_at, -1)}
                                errorMessage={errors.starts_at?.[0] || ""}
                                onChange={(value) => change("starts_at", value)}
                            />
                            <DateTimeInput
                                name="ends_at"
                                label="Ends at"
                                value={form.ends_at}
                                min={shiftLocalDateTime(form.starts_at, 1)}
                                errorMessage={errors.ends_at?.[0] || ""}
                                onChange={(value) => change("ends_at", value)}
                            />
                        </div>
                    </section>

                    <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
                        <h2 className="font-semibold">Products</h2>
                        <p className="mt-1 text-sm text-slate-500">
                            Choose which cart items can receive this coupon.
                        </p>
                        <div className="mt-4">
                            <InputSelect
                                name="conditions.applies_to"
                                label="Applies to"
                                required
                                dataLabel="Product eligibility"
                                triggerClassName="h-[46px]"
                                value={form.conditions.applies_to}
                                options={[
                                    { value: "all", label: "All products" },
                                    { value: "products", label: "Selected products" },
                                    { value: "categories", label: "Selected categories" },
                                    { value: "collections", label: "Selected collections" },
                                ]}
                                onChange={changeProductScope}
                            />
                        </div>
                        <div className="mt-4">
                            {form.conditions.applies_to === "all" && (
                                <p className="text-sm text-slate-500">
                                    All eligible cart products can receive the discount.
                                </p>
                            )}
                            {form.conditions.applies_to === "products" && (
                                <RequiredSelection label="Selected products">
                                    <CouponRecordPicker
                                        type="products"
                                        name="conditions.product_ids"
                                        required
                                        value={form.conditions.product_ids}
                                        onChange={(value) => condition("product_ids", value)}
                                        error={errors["conditions.product_ids"]?.[0]}
                                    />
                                </RequiredSelection>
                            )}
                            {form.conditions.applies_to === "categories" && (
                                <RequiredSelection label="Selected categories">
                                    <CouponOptionSelect
                                        type="categories"
                                        name="conditions.category_ids"
                                        required
                                        value={form.conditions.category_ids}
                                        onChange={(value) => condition("category_ids", value)}
                                        error={errors["conditions.category_ids"]?.[0]}
                                    />
                                </RequiredSelection>
                            )}
                            {form.conditions.applies_to === "collections" && (
                                <RequiredSelection label="Selected collections">
                                    <CouponOptionSelect
                                        type="collections"
                                        name="conditions.collection_ids"
                                        required
                                        value={form.conditions.collection_ids}
                                        onChange={(value) => condition("collection_ids", value)}
                                        error={errors["conditions.collection_ids"]?.[0]}
                                    />
                                </RequiredSelection>
                            )}
                        </div>
                        <details className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-4">
                            <summary className="cursor-pointer text-sm font-semibold text-slate-700">
                                Product exclusions
                            </summary>
                            <p className="mt-2 text-xs text-slate-500">
                                Exclusions always take priority over the selected product scope.
                            </p>
                            <div className="mt-4 space-y-5">
                                <div>
                                    <p className="mb-2 text-sm font-medium text-slate-700">
                                        Excluded products
                                    </p>
                                    <CouponRecordPicker
                                        type="products"
                                        name="conditions.excluded_product_ids"
                                        value={form.conditions.excluded_product_ids}
                                        onChange={(value) =>
                                            condition("excluded_product_ids", value)
                                        }
                                        error={errors["conditions.excluded_product_ids"]?.[0]}
                                    />
                                </div>
                                <div>
                                    <p className="mb-2 text-sm font-medium text-slate-700">
                                        Excluded categories
                                    </p>
                                    <CouponOptionSelect
                                        type="categories"
                                        name="conditions.excluded_category_ids"
                                        value={form.conditions.excluded_category_ids}
                                        onChange={(value) =>
                                            condition("excluded_category_ids", value)
                                        }
                                        error={errors["conditions.excluded_category_ids"]?.[0]}
                                    />
                                </div>
                            </div>
                        </details>
                    </section>

                    <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
                        <h2 className="font-semibold">Customer eligibility</h2>
                        <p className="mt-1 text-sm text-slate-500">
                            Use a saved audience when the same customer rules will be reused.
                        </p>
                        <div className="mt-4">
                            <InputSelect
                                name="conditions.customer_scope"
                                label="Eligible customers"
                                required
                                triggerClassName="h-[46px]"
                                value={form.conditions.customer_scope}
                                options={[
                                    {
                                        value: "all",
                                        label:
                                            form.uses_per_customer ||
                                            form.conditions.first_order_only
                                                ? "All signed-in customers"
                                                : "All customers and guests",
                                    },
                                    { value: "selected", label: "Selected customers" },
                                    { value: "audiences", label: "Saved customer audiences" },
                                    {
                                        value: "matching",
                                        label: "Custom conditions for this coupon",
                                    },
                                ]}
                                onChange={changeCustomerScope}
                            />
                        </div>
                        <div className="mt-4">
                            {form.conditions.customer_scope === "selected" && (
                                <RequiredSelection label="Selected customers">
                                    <CouponRecordPicker
                                        type="customers"
                                        name="conditions.customer_ids"
                                        required
                                        value={form.conditions.customer_ids}
                                        onChange={(value) => condition("customer_ids", value)}
                                        error={errors["conditions.customer_ids"]?.[0]}
                                    />
                                </RequiredSelection>
                            )}
                            {form.conditions.customer_scope === "audiences" && (
                                <RequiredSelection label="Customer audiences">
                                    <CouponOptionSelect
                                        type="audiences"
                                        name="conditions.audience_ids"
                                        required
                                        value={form.conditions.audience_ids}
                                        onChange={(value) => condition("audience_ids", value)}
                                        error={errors["conditions.audience_ids"]?.[0]}
                                    />
                                </RequiredSelection>
                            )}
                            {form.conditions.customer_scope === "matching" && (
                                <CustomerRules
                                    rules={form.conditions.customer_rules}
                                    onChange={rule}
                                    errors={errors}
                                />
                            )}
                        </div>
                    </section>

                    <details className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
                        <summary className="cursor-pointer font-semibold">
                            Usage and combination rules
                        </summary>
                        <p className="mt-2 text-sm text-slate-500">
                            Leave limits empty for unlimited use.
                        </p>
                        <div className="mt-5 grid gap-4 sm:grid-cols-2">
                            {field("usage_limit", "Total usage limit", "number", "Unlimited")}
                            {field("uses_per_customer", "Uses per customer", "number", "Unlimited")}
                        </div>
                        <div className="mt-5 space-y-3">
                            {[
                                ["first_order_only", "First order only"],
                                ["allow_sale_products", "Allow on sale products"],
                            ].map(([key, label]) => (
                                <label key={key} className="flex items-center gap-2 text-sm">
                                    <input
                                        type="checkbox"
                                        checked={form.conditions[key]}
                                        onChange={(event) => condition(key, event.target.checked)}
                                    />
                                    {label}
                                </label>
                            ))}
                        </div>
                        <p className="mt-3 text-xs text-slate-500">
                            Offer exclusions take priority. Only one coupon can be applied per
                            order.
                        </p>
                    </details>
                </fieldset>
                {Object.entries(errors)
                    .filter(([key]) => key.startsWith("conditions"))
                    .map(([key, messages]) => (
                        <p key={key} role="alert" className="text-sm text-red-600">
                            {messages[0]}
                        </p>
                    ))}
                <div className="flex items-center gap-4">
                    <button
                        title="Save coupon"
                        disabled={saving}
                        className="rounded-lg bg-blue-600 px-5 py-2.5 font-semibold text-white disabled:opacity-50"
                    >
                        {saving ? "Saving…" : "Save coupon"}
                    </button>
                    <Link to={base}>Back</Link>
                </div>
            </form>
        </div>
    );
}

function RequiredSelection({ label, children }) {
    return (
        <div>
            <p className="mb-2 text-sm font-medium text-slate-700">
                {label} <RequiredMark />
            </p>
            {children}
        </div>
    );
}

function CustomerRules({ rules, onChange, errors }) {
    const hasRule = Object.values(rules).some((value) => value !== "" && value !== null);

    return (
        <div className="rounded-lg bg-slate-50 p-4">
            <input
                type="hidden"
                name="conditions.customer_rules"
                required
                value={hasRule ? "configured" : ""}
                data-label="Customer conditions"
                readOnly
            />
            <p className="mb-4 text-sm font-medium text-slate-700">
                Customer conditions <RequiredMark />
            </p>
            {errors["conditions.customer_rules"] ? (
                <p role="alert" className="mb-3 text-sm text-red-600">
                    {errors["conditions.customer_rules"][0]}
                </p>
            ) : null}
            <div className="grid gap-4 sm:grid-cols-2">
                {[
                    ["min_orders", "Minimum order count", "number"],
                    ["max_orders", "Maximum order count", "number"],
                    ["min_spending", "Minimum total spending", "number"],
                    ["inactive_days", "No order for at least (days)", "number"],
                    ["last_order_from", "Last order from", "date"],
                    ["last_order_until", "Last order until", "date"],
                ].map(([key, label, type]) => (
                    <label key={key} className="text-sm font-medium text-slate-700">
                        {label}
                        <input
                            type={type}
                            name={`conditions.customer_rules.${key}`}
                            data-label={label}
                            min={type === "number" ? 0 : undefined}
                            className={inputClass}
                            value={rules[key] ?? ""}
                            onChange={(event) => onChange(key, event.target.value)}
                        />
                        {errors[`conditions.customer_rules.${key}`] && (
                            <span className="mt-1 block text-red-600">
                                {errors[`conditions.customer_rules.${key}`][0]}
                            </span>
                        )}
                    </label>
                ))}
            </div>
        </div>
    );
}

function CouponOptionSelect({ type, name, required = false, value, onChange, error }) {
    const [options, setOptions] = useState([]);
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(false);
    const [loadError, setLoadError] = useState("");
    const [retry, setRetry] = useState(0);
    const singularType = type === "categories" ? "category" : type.replace(/s$/, "");
    const selectedIds = JSON.stringify(value);
    useEffect(() => {
        let active = true;
        setLoading(true);
        setLoadError("");
        const timer = setTimeout(() => {
            ecommerceCouponService
                .options({ type, search, selected_ids: JSON.parse(selectedIds) })
                .then(({ data }) => {
                    if (active)
                        setOptions(
                            data.data.map((record) => ({ value: record.id, label: record.title }))
                        );
                })
                .catch(() => {
                    if (active) setLoadError(`Unable to load ${type}.`);
                })
                .finally(() => {
                    if (active) setLoading(false);
                });
        }, 250);
        return () => {
            active = false;
            clearTimeout(timer);
        };
    }, [type, search, selectedIds, retry]);
    return (
        <div>
            <MultiSelectDropdown
                name={name}
                required={required}
                value={value}
                options={options}
                placeholder={`Select ${type}`}
                searchPlaceholder={`Search ${type}...`}
                loading={loading}
                onSearchChange={setSearch}
                onChange={(values) => onChange(values.map(Number))}
                error={error}
            />
            <p className="mt-2 text-xs text-slate-500">
                {value.length ? `${value.length} selected` : `Select at least one ${singularType}.`}
            </p>
            {loadError && (
                <p role="alert" className="mt-2 text-sm text-red-600">
                    {loadError}{" "}
                    <button
                        type="button"
                        onClick={() => setRetry((current) => current + 1)}
                        className="underline"
                    >
                        Retry
                    </button>
                </p>
            )}
        </div>
    );
}
