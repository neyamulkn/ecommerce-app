import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Plus } from "lucide-react";
import BundleComponentEditor from "./BundleComponentEditor";
import { bundleApi, prepareBundleSession } from "./bundleApi";
import { formatCurrency } from "@/shared/utils/currencyFormat";
import CommonInput from "@backend/components/input/CommonInput";
import ImagePickerControl from "@backend/components/media/image/ImagePickerControl";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { toastNotify } from "@backend/utils/toast";

const initial = {
    title: "",
    slug: "",
    sku: "",
    short_description: "",
    description: "",
    status: "draft",
    visibility: "public",
    pricing_type: "fixed_price",
    pricing_value: "",
    items: [],
    bundle_type: "fixed",
    required_items: 3,
    allow_repeated_items: false,
};
const fieldClass = "h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm";

export default function BundleWorkspace({
    seller = false,
    edit = false,
    allowCreate = true,
    allowEdit = true,
    MediaPicker,
    uploadMedia,
}) {
    const { id } = useParams();
    const navigate = useNavigate();
    const api = bundleApi(seller);
    const endpoint = seller ? "/seller/bundles" : "/ecommerce/bundles";
    const base = seller ? "/seller/bundles" : "/admin/ecommerce/bundles";
    const [form, setForm] = useState(initial);
    const [rows, setRows] = useState([]);
    const [candidates, setCandidates] = useState([]);
    const [searchingProducts, setSearchingProducts] = useState(false);
    const [searchedProducts, setSearchedProducts] = useState(false);
    const [search, setSearch] = useState("");
    const [listSearch, setListSearch] = useState("");
    const [page, setPage] = useState(1);
    const [lastPage, setLastPage] = useState(1);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        const timer = setTimeout(() => setListSearch(search), 250);
        return () => clearTimeout(timer);
    }, [search]);

    useEffect(() => {
        const controller = new AbortController();
        setBusy(true);
        setError("");
        const request =
            edit && id
                ? api.get(`${endpoint}/${id}`, { signal: controller.signal })
                : !edit
                  ? api.get(endpoint, {
                        params: { page, search: listSearch },
                        signal: controller.signal,
                    })
                  : Promise.resolve(null);
        request
            .then((response) => {
                if (!response) return;
                const data = response.data.data;
                if (edit)
                    setForm({ ...initial, ...data, ...data.bundle, items: data.bundle.items });
                else {
                    setRows(data?.items || []);
                    setLastPage(data?.meta?.last_page || 1);
                }
            })
            .catch((err) => {
                if (err.code !== "ERR_CANCELED")
                    setError(err.response?.data?.message || "Unable to load bundles.");
            })
            .finally(() => {
                if (!controller.signal.aborted) setBusy(false);
            });
        return () => controller.abort();
    }, [id, edit, page, listSearch, seller]);

    const change = (key, value) => setForm((current) => ({ ...current, [key]: value }));
    const updateItem = (index, key, value) =>
        setForm((current) => ({
            ...current,
            items: current.items.map((item, i) => (i === index ? { ...item, [key]: value } : item)),
        }));
    const findProducts = async () => {
        setSearchingProducts(true);
        setSearchedProducts(false);
        try {
            const response = await api.get(`${endpoint}/candidates`, {
                params: { search, bundle_product_id: id },
            });
            setCandidates(response.data.data?.items || []);
            setSearchedProducts(true);
        } catch (err) {
            setError(err.response?.data?.message || "Unable to load products.");
        } finally {
            setSearchingProducts(false);
        }
    };
    const save = async (event) => {
        event.preventDefault();
        setBusy(true);
        setError("");
        const payload = {
            ...form,
            items: form.items.map(
                ({ component_product_id, component_variant_id, variant_policy, quantity }) => ({
                    component_product_id,
                    component_variant_id: component_variant_id || null,
                    variant_policy,
                    quantity: form.bundle_type === "mix_match" ? 1 : quantity,
                })
            ),
        };
        try {
            if (seller) await prepareBundleSession();
            await (id ? api.put(`${endpoint}/${id}`, payload) : api.post(endpoint, payload));
            toastNotify.success(id ? "Bundle updated." : "Bundle created.");
            navigate(base);
        } catch (err) {
            setError(
                Object.values(err.response?.data?.errors || {})
                    .flat()
                    .join(" ") ||
                    err.response?.data?.message ||
                    "Unable to save bundle."
            );
        } finally {
            setBusy(false);
        }
    };
    const total = form.items.reduce((sum, item) => {
        const variants = item.product?.variants || [];
        const source =
            variants.find((v) => Number(v.id) === Number(item.component_variant_id)) ||
            variants[0] ||
            item.product;
        return (
            sum + Number(source?.sale_price ?? source?.regular_price ?? 0) * Number(item.quantity)
        );
    }, 0);

    return (
        <section className="mx-auto max-w-5xl space-y-5">
            <div className="flex items-center justify-between">
                <h1 className="text-2xl font-semibold">
                    {edit ? `${id ? "Edit" : "Create"} Bundle` : "Bundles"}
                </h1>
                {(edit || allowCreate) && (
                    <Link
                        className="rounded-lg bg-blue-600 px-4 py-2 text-white"
                        to={edit ? base : `${base}/create`}
                    >
                        {edit ? "All bundles" : "+ Create bundle"}
                    </Link>
                )}
            </div>
            {error && (
                <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                    {error}
                </p>
            )}
            {!edit ? (
                <div className="rounded-xl border bg-white p-5">
                    <input
                        aria-label="Search bundles"
                        className={fieldClass}
                        placeholder="Search bundles"
                        value={search}
                        onChange={(e) => {
                            setSearch(e.target.value);
                            setPage(1);
                        }}
                    />
                    {busy ? (
                        <p className="py-6">Loading bundles…</p>
                    ) : (
                        <table className="mt-4 w-full text-left text-sm">
                            <thead>
                                <tr>
                                    <th className="py-3">Bundle</th>
                                    <th>Price</th>
                                    <th>Status</th>
                                    <th>Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((row) => (
                                    <tr className="border-t" key={row.id}>
                                        <td className="py-4">{row.title}</td>
                                        <td>
                                            {formatCurrency(row.sale_price ?? row.regular_price)}
                                        </td>
                                        <td>{row.status}</td>
                                        <td>
                                            {allowEdit && (
                                                <Link
                                                    className="text-blue-600"
                                                    to={`${base}/${row.id}/edit`}
                                                >
                                                    Edit
                                                </Link>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                    {!busy && !rows.length && (
                        <p className="py-6 text-slate-500">No bundles yet.</p>
                    )}
                    <DataTablePagination
                        page={page}
                        setPage={setPage}
                        meta={{ current_page: page, last_page: lastPage }}
                        loading={busy}
                    />
                </div>
            ) : (
                <form onSubmit={save} className="space-y-5 rounded-xl border bg-white p-5">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <CommonInput
                            required
                            label="Bundle name"
                            value={form.title}
                            onChange={(e) => {
                                change("title", e.target.value);
                                if (!id)
                                    change(
                                        "slug",
                                        e.target.value
                                            .toLowerCase()
                                            .replace(/[^a-z0-9]+/g, "-")
                                            .replace(/^-|-$/g, "")
                                    );
                            }}
                        />
                        <CommonInput
                            required
                            label="SKU"
                            value={form.sku}
                            onChange={(e) => change("sku", e.target.value)}
                        />
                        <CommonInput
                            required
                            label="Slug"
                            value={form.slug}
                            onChange={(e) => change("slug", e.target.value)}
                        />
                        <div>
                            <label className="mb-2 block text-sm">Bundle type</label>
                            <select
                                aria-label="Bundle type"
                                className={fieldClass}
                                value={form.bundle_type}
                                onChange={(event) =>
                                    setForm((current) => ({
                                        ...current,
                                        bundle_type: event.target.value,
                                        required_items: current.required_items || 3,
                                        pricing_type:
                                            event.target.value === "mix_match"
                                                ? "fixed_price"
                                                : current.pricing_type,
                                    }))
                                }
                            >
                                <option value="fixed">Fixed Bundle — predefined package</option>
                                <option value="mix_match">
                                    Mix &amp; Match — customer chooses items
                                </option>
                            </select>
                        </div>
                    </div>
                    {form.bundle_type === "mix_match" && (
                        <section className="space-y-3 rounded-xl border border-blue-100 bg-blue-50/50 p-4">
                            <h2 className="font-semibold">Customer selection</h2>
                            <CommonInput
                                label="Items per bundle"
                                type="number"
                                min="2"
                                max="20"
                                step="1"
                                required
                                value={form.required_items}
                                onChange={(event) => change("required_items", event.target.value)}
                            />
                            <label className="flex items-center gap-2 text-sm">
                                <input
                                    type="checkbox"
                                    checked={Boolean(form.allow_repeated_items)}
                                    onChange={(event) =>
                                        change("allow_repeated_items", event.target.checked)
                                    }
                                />{" "}
                                Allow the same product more than once
                            </label>
                            <p className="text-sm text-slate-600">
                                Customers choose exactly {form.required_items || "N"} items for one
                                fixed bundle price.{" "}
                                {form.allow_repeated_items
                                    ? "Each chosen product uses one selected variant."
                                    : "Each eligible product can be selected once."}
                            </p>
                            <p className="text-xs text-slate-500">
                                Bundle price must not exceed the cheapest allowed selection total.
                                Stock is checked only for the products the customer chooses.
                            </p>
                        </section>
                    )}
                    <CommonInput
                        label="Short description"
                        value={form.short_description}
                        onChange={(e) => change("short_description", e.target.value)}
                    />
                    <p className="text-sm text-slate-500">
                        {form.bundle_type === "mix_match"
                            ? "Add eligible products customers can choose from. Enable variant choice where needed."
                            : "Set the products and quantities in this package. Customers can choose variants when enabled."}
                    </p>
                    <div className="flex gap-2">
                        <input
                            className={fieldClass}
                            placeholder="Search component products"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                        <button
                            type="button"
                            onClick={findProducts}
                            disabled={searchingProducts}
                            className="shrink-0 rounded-lg bg-blue-50 px-4 text-blue-700"
                        >
                            <Plus size={16} className="inline" />{" "}
                            {searchingProducts ? "Searching..." : "Add product"}
                        </button>
                    </div>
                    {searchedProducts &&
                        candidates.filter(
                            (product) =>
                                !form.items.some(
                                    (item) =>
                                        Number(item.component_product_id) === Number(product.id)
                                )
                        ).length === 0 && (
                            <p role="status" className="text-sm text-slate-500">
                                No matching eligible products. Choose published physical products
                                from this catalog; products already added are excluded.
                            </p>
                        )}
                    {candidates.length > 0 && (
                        <div className="max-h-52 overflow-y-auto rounded-lg border">
                            {candidates
                                .filter(
                                    (p) => !form.items.some((i) => i.component_product_id === p.id)
                                )
                                .map((p) => (
                                    <button
                                        type="button"
                                        key={p.id}
                                        className="block w-full p-3 text-left text-sm hover:bg-blue-50"
                                        onClick={() => {
                                            change("items", [
                                                ...form.items,
                                                {
                                                    component_product_id: p.id,
                                                    component_variant_id:
                                                        p.variants?.[0]?.id || null,
                                                    variant_policy:
                                                        form.bundle_type === "mix_match" &&
                                                        p.variants?.length
                                                            ? "customer_choice"
                                                            : "fixed",
                                                    quantity: 1,
                                                    product: p,
                                                },
                                            ]);
                                            setCandidates([]);
                                            setSearchedProducts(false);
                                        }}
                                    >
                                        {p.title} · {p.sku}
                                    </button>
                                ))}
                        </div>
                    )}
                    <BundleComponentEditor
                        mixMatch={form.bundle_type === "mix_match"}
                        items={form.items}
                        onChange={updateItem}
                        onRemove={(index) =>
                            change(
                                "items",
                                form.items.filter((_, i) => i !== index)
                            )
                        }
                    />
                    <p className="text-sm font-medium">
                        {form.bundle_type === "mix_match"
                            ? "Eligible catalog total"
                            : "Component total"}
                        : {formatCurrency(total)}{" "}
                        {form.items.some((i) => i.variant_policy === "customer_choice") &&
                            "(default variants)"}
                    </p>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-2 block text-sm">Pricing method</label>
                            <select
                                className={fieldClass}
                                value={form.pricing_type}
                                onChange={(e) => change("pricing_type", e.target.value)}
                            >
                                <option value="fixed_price">Fixed bundle price</option>
                                {form.bundle_type !== "mix_match" && (
                                    <>
                                        <option value="percentage">Percentage discount</option>
                                        <option value="fixed_discount">
                                            Fixed amount discount
                                        </option>
                                        <option value="component_total">
                                            Sum of component prices
                                        </option>
                                    </>
                                )}
                            </select>
                        </div>
                        {form.pricing_type !== "component_total" && (
                            <CommonInput
                                required
                                type="number"
                                min="0.01"
                                step="0.01"
                                max={form.pricing_type === "percentage" ? 99.99 : undefined}
                                label={
                                    form.pricing_type === "fixed_price"
                                        ? "Bundle price"
                                        : "Discount value"
                                }
                                value={form.pricing_value}
                                onChange={(e) => change("pricing_value", e.target.value)}
                            />
                        )}
                        {seller ? (
                            <p className="text-sm text-slate-500">
                                Saved as draft for admin review.
                            </p>
                        ) : (
                            <select
                                aria-label="Status"
                                className={fieldClass}
                                value={form.status}
                                onChange={(e) => change("status", e.target.value)}
                            >
                                <option value="draft">Draft</option>
                                <option value="published">Published</option>
                            </select>
                        )}
                        <select
                            aria-label="Visibility"
                            className={fieldClass}
                            value={form.visibility}
                            onChange={(e) => change("visibility", e.target.value)}
                        >
                            <option value="public">Public</option>
                            <option value="catalog">Catalog only</option>
                            <option value="private">Private</option>
                        </select>
                    </div>
                    <ImagePickerControl
                        label="Bundle image"
                        mode="media-manager"
                        value={form.feature_image}
                        returnObject
                        folderName="ecommerce-products"
                        MediaPicker={MediaPicker}
                        uploadMedia={uploadMedia}
                        onChange={(image) =>
                            setForm((current) => ({
                                ...current,
                                feature_image: image,
                                thumbnail_media_id: image?.id || null,
                            }))
                        }
                    />
                    <label className="block text-sm">
                        Description
                        <textarea
                            className="mt-2 min-h-28 w-full rounded-lg border p-3"
                            value={form.description || ""}
                            onChange={(event) => change("description", event.target.value)}
                        />
                    </label>
                    <p className="text-xs text-slate-500">
                        Stock is calculated from the selected component variants. Bundle quantity
                        changes all component quantities together.
                    </p>
                    <button
                        disabled={
                            busy ||
                            form.items.length < 2 ||
                            (form.bundle_type === "mix_match" &&
                                !form.allow_repeated_items &&
                                form.items.length < Number(form.required_items))
                        }
                        className="rounded-lg bg-blue-600 px-5 py-3 text-white disabled:opacity-50"
                    >
                        {busy ? "Saving…" : "Save bundle"}
                    </button>
                </form>
            )}
        </section>
    );
}
