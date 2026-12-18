import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import ImagePickerControl from "@backend/components/media/image/ImagePickerControl";
import MultiSelectDropdown from "@backend/components/input/MultiSelectDropdown";
import TagsInput from "@backend/components/input/TagsInput";
import PageTitle from "@backend/components/PageTitle";
import { toastNotify } from "@backend/utils/toast";

import CollectionProductPicker from "../../components/collections/CollectionProductPicker";
import { ecommerceCollectionService } from "../../services/ecommerceCollectionService";

const base = "/admin/ecommerce/collections";
const inputClass =
    "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500";
const defaults = {
    name: "",
    slug: "",
    description: "",
    image: null,
    mode: "manual",
    visibility: "public",
    status: "active",
    sort_order: 0,
    product_ids: [],
    rules: {
        category_ids: [],
        brands: [],
        minimum_price: "",
        maximum_price: "",
        stock_status: "",
        tags: [],
    },
};

const slugify = (value) =>
    String(value || "")
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");

export default function EcommerceCollectionForm() {
    const { id } = useParams();
    const navigate = useNavigate();
    const [form, setForm] = useState(defaults);
    const [metadata, setMetadata] = useState({ categories: [], brands: [] });
    const [loading, setLoading] = useState(Boolean(id));
    const [saving, setSaving] = useState(false);
    const [errors, setErrors] = useState({});
    const [loadError, setLoadError] = useState("");
    const [customSlug, setCustomSlug] = useState(Boolean(id));

    useEffect(() => {
        let active = true;
        ecommerceCollectionService
            .metadata()
            .then(({ data }) => {
                if (active) setMetadata(data.data || { categories: [], brands: [] });
            })
            .catch(() => toastNotify.error("Unable to load collection rule options."));

        if (!id) return () => { active = false; };

        ecommerceCollectionService
            .show(id)
            .then(({ data }) => {
                if (!active) return;
                const collection = data.data;
                setForm({
                    ...defaults,
                    ...collection,
                    product_ids: collection.product_ids || [],
                    rules: { ...defaults.rules, ...(collection.rules || {}) },
                });
            })
            .catch(() => {
                if (active) setLoadError("Unable to load this collection.");
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, [id]);

    const change = (name, value) =>
        setForm((current) => ({
            ...current,
            [name]: value,
            ...(name === "name" && !customSlug ? { slug: slugify(value) } : {}),
        }));
    const changeRule = (name, value) =>
        setForm((current) => ({
            ...current,
            rules: { ...current.rules, [name]: value },
        }));
    const errorFor = (name) => errors[name]?.[0];

    const save = async (event) => {
        event.preventDefault();
        setSaving(true);
        setErrors({});

        try {
            const payload = {
                ...form,
                product_ids: form.mode === "manual" ? form.product_ids : [],
                rules:
                    form.mode === "dynamic"
                        ? {
                              ...form.rules,
                              minimum_price: form.rules.minimum_price || null,
                              maximum_price: form.rules.maximum_price || null,
                          }
                        : null,
            };
            await ecommerceCollectionService.save(id, payload);
            toastNotify.success("Collection saved.");
            navigate(base);
        } catch (requestError) {
            const validationErrors = requestError.response?.data?.errors || {};
            setErrors(validationErrors);
            toastNotify.error(
                Object.values(validationErrors).flat()[0] ||
                    requestError.response?.data?.message ||
                    "Unable to save collection."
            );
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return <div className="animate-pulse rounded-xl bg-slate-100 p-12">Loading collection…</div>;
    }
    if (loadError) {
        return (
            <div role="alert" className="rounded-lg bg-red-50 p-4 text-red-700">
                {loadError} <Link to={base}>Back to collections</Link>
            </div>
        );
    }

    const categoryOptions = metadata.categories.map((category) => ({
        value: category.id,
        label: category.name,
    }));
    const brandOptions = metadata.brands.map((brand) => ({ value: brand, label: brand }));

    return (
        <div className="mx-auto max-w-5xl space-y-5">
            <PageTitle title={id ? "Edit Product Collection" : "Create Product Collection"} />
            <div>
                <h1 className="text-2xl font-bold text-slate-900">
                    {id ? "Edit Product Collection" : "Create Product Collection"}
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                    Group products once and reuse the collection across the storefront, coupons and
                    future promotions.
                </p>
            </div>

            <form onSubmit={save} className="space-y-5">
                <fieldset disabled={saving} className="space-y-5">
                    <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
                        <h2 className="font-semibold text-slate-900">Collection information</h2>
                        <div className="mt-4 grid gap-4 sm:grid-cols-2">
                            <Field label="Collection name" error={errorFor("name")}>
                                <input
                                    required
                                    className={inputClass}
                                    value={form.name}
                                    onChange={(event) => change("name", event.target.value)}
                                />
                            </Field>
                            <Field label="Slug" error={errorFor("slug")}>
                                <input
                                    required
                                    className={inputClass}
                                    value={form.slug}
                                    onChange={(event) => {
                                        setCustomSlug(true);
                                        change("slug", slugify(event.target.value));
                                    }}
                                />
                            </Field>
                            <Field label="Collection type" error={errorFor("mode")}>
                                <select
                                    className={inputClass}
                                    value={form.mode}
                                    onChange={(event) => change("mode", event.target.value)}
                                >
                                    <option value="manual">Manual — select products</option>
                                    <option value="dynamic">Dynamic — match rules automatically</option>
                                </select>
                            </Field>
                            <Field label="Visibility" error={errorFor("visibility")}>
                                <select
                                    className={inputClass}
                                    value={form.visibility}
                                    onChange={(event) => change("visibility", event.target.value)}
                                >
                                    <option value="public">Public — can be shown on storefront</option>
                                    <option value="internal">Internal — business rules only</option>
                                </select>
                            </Field>
                            <Field label="Status" error={errorFor("status")}>
                                <select
                                    className={inputClass}
                                    value={form.status}
                                    onChange={(event) => change("status", event.target.value)}
                                >
                                    <option value="active">Active</option>
                                    <option value="inactive">Inactive</option>
                                </select>
                            </Field>
                            <Field label="Display order" error={errorFor("sort_order")}>
                                <input
                                    type="number"
                                    min="0"
                                    className={inputClass}
                                    value={form.sort_order}
                                    onChange={(event) => change("sort_order", event.target.value)}
                                />
                            </Field>
                        </div>
                        <Field label="Description" error={errorFor("description")}>
                            <textarea
                                rows="4"
                                className={inputClass}
                                value={form.description || ""}
                                onChange={(event) => change("description", event.target.value)}
                            />
                        </Field>
                        <div className="mt-4">
                            <ImagePickerControl
                                label="Collection image or banner"
                                mode="media-manager"
                                value={form.image}
                                uploadText="Select collection image"
                                onChange={(value) => change("image", value)}
                            />
                        </div>
                    </section>

                    {form.mode === "manual" ? (
                        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
                            <h2 className="font-semibold text-slate-900">Products</h2>
                            <p className="mt-1 text-sm text-slate-500">
                                Products stay in the selected order. Large catalogs are loaded page by
                                page for fast performance.
                            </p>
                            <div className="mt-4">
                                <CollectionProductPicker
                                    value={form.product_ids}
                                    categories={metadata.categories}
                                    onChange={(value) => change("product_ids", value)}
                                />
                                {errorFor("product_ids") ? (
                                    <p className="mt-2 text-sm text-red-600">
                                        {errorFor("product_ids")}
                                    </p>
                                ) : null}
                            </div>
                        </section>
                    ) : (
                        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
                            <h2 className="font-semibold text-slate-900">Automatic product rules</h2>
                            <p className="mt-1 text-sm text-slate-500">
                                Products must match all configured rules. Empty fields are ignored.
                            </p>
                            <div className="mt-4 grid gap-5 sm:grid-cols-2">
                                <Field label="Categories" error={errorFor("rules.category_ids")}>
                                    <MultiSelectDropdown
                                        name="rules.category_ids"
                                        value={form.rules.category_ids}
                                        options={categoryOptions}
                                        placeholder="Any category"
                                        searchPlaceholder="Search categories..."
                                        onChange={(values) =>
                                            changeRule("category_ids", values.map(Number))
                                        }
                                    />
                                </Field>
                                <Field label="Brands" error={errorFor("rules.brands")}>
                                    <MultiSelectDropdown
                                        name="rules.brands"
                                        value={form.rules.brands}
                                        options={brandOptions}
                                        placeholder="Any brand"
                                        searchPlaceholder="Search brands..."
                                        onChange={(values) => changeRule("brands", values)}
                                    />
                                </Field>
                                <Field label="Minimum current price" error={errorFor("rules.minimum_price")}>
                                    <input
                                        type="number"
                                        min="0"
                                        step="any"
                                        className={inputClass}
                                        value={form.rules.minimum_price ?? ""}
                                        onChange={(event) =>
                                            changeRule("minimum_price", event.target.value)
                                        }
                                    />
                                </Field>
                                <Field label="Maximum current price" error={errorFor("rules.maximum_price")}>
                                    <input
                                        type="number"
                                        min="0"
                                        step="any"
                                        className={inputClass}
                                        value={form.rules.maximum_price ?? ""}
                                        onChange={(event) =>
                                            changeRule("maximum_price", event.target.value)
                                        }
                                    />
                                </Field>
                                <Field label="Stock status" error={errorFor("rules.stock_status")}>
                                    <select
                                        className={inputClass}
                                        value={form.rules.stock_status || ""}
                                        onChange={(event) =>
                                            changeRule("stock_status", event.target.value)
                                        }
                                    >
                                        <option value="">Any stock status</option>
                                        <option value="in_stock">In stock</option>
                                        <option value="low_stock">Low stock</option>
                                        <option value="out_of_stock">Out of stock</option>
                                    </select>
                                </Field>
                                <Field label="Product tags" error={errorFor("rules.tags")}>
                                    <TagsInput
                                        mode="inline"
                                        canEdit
                                        allowCreate
                                        value={form.rules.tags}
                                        outputFormat="label"
                                        placeholder="Add required tags..."
                                        className="mt-1 min-h-10 rounded-lg border border-slate-200 bg-white px-2 py-1.5"
                                        onChange={(value) => changeRule("tags", value)}
                                    />
                                </Field>
                            </div>
                            {errorFor("rules") ? (
                                <p className="mt-3 text-sm text-red-600">{errorFor("rules")}</p>
                            ) : null}
                        </section>
                    )}
                </fieldset>

                <div className="flex items-center gap-4">
                    <button
                        title="Save product collection"
                        disabled={saving}
                        className="rounded-lg bg-blue-600 px-5 py-2.5 font-semibold text-white disabled:opacity-50"
                    >
                        {saving ? "Saving…" : "Save Collection"}
                    </button>
                    <Link title="Back to product collections" to={base}>
                        Cancel
                    </Link>
                </div>
            </form>
        </div>
    );
}

function Field({ label, error, children }) {
    return (
        <label className="mt-4 block text-sm font-medium text-slate-700">
            {label}
            {children}
            {error ? <span className="mt-1 block text-sm text-red-600">{error}</span> : null}
        </label>
    );
}
