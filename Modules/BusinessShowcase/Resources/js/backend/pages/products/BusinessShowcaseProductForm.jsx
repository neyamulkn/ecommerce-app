import { ArrowLeft, ImagePlus, Plus, Save, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import ImagePickerControl from "@backend/components/media/image/ImagePickerControl";
import { extractVimeoId, extractYouTubeId, VideoSource, VideoUpload } from "@backend/components/media/video/VideoField";
import SeoFields from "@backend/components/seo/SeoFields";
import TextEditor from "@backend/components/text-editor/TextEditor";
import { Button } from "@backend/components/ui/button";
import { useSlugGenerator } from "@backend/hooks/useSlugGenerator";
import MediaManagerModal from "@backend/modal/media/MediaManagerModal";
import { toastNotify } from "@backend/utils/toast";
import { businessShowcaseProductService } from "../../services/businessShowcaseService";

const emptyForm = {
    category_id: "", brand_id: "", name: "", slug: "", sku: "", model: "",
    short_description: "", description: "", price: "", show_price: true, thumbnail: "",
    video_type: "", video_url: "",
    status: "published", is_featured: false,
    meta_title: "", meta_description: "",
    gallery: [], specifications: [],
};

const fieldClass = "mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-cPrimary500 dark:border-cDarkCharcoal dark:bg-cDarkView";

const normalizeVideoUrl = (source, value) => {
    const videoUrl = String(value || "").trim();
    if (!videoUrl) return "";

    if (source === "youtube") {
        const videoId = extractYouTubeId(videoUrl);
        return videoId ? `https://www.youtube.com/watch?v=${videoId}` : videoUrl;
    }

    if (source === "vimeo") {
        const videoId = extractVimeoId(videoUrl);
        return videoId ? `https://vimeo.com/${videoId}` : videoUrl;
    }

    return videoUrl;
};

function Section({ title, description, children }) {
    return <section className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-cDarkCharcoal dark:bg-cDarkView"><div className="border-b border-slate-100 px-5 py-4 dark:border-cDarkCharcoal"><h2 className="font-semibold text-slate-800 dark:text-white">{title}</h2>{description ? <p className="mt-0.5 text-xs text-slate-400">{description}</p> : null}</div><div className="space-y-4 p-5">{children}</div></section>;
}

function Field({ label, required = false, error, children }) {
    return <label className="block text-sm font-medium text-slate-700 dark:text-slate-200"><span>{label}{required ? " *" : ""}</span>{children}{error ? <span className="mt-1 block text-xs text-red-600">{error}</span> : null}</label>;
}

const normalizeProduct = (product) => ({
    ...emptyForm,
    ...product,
    category_id: product.category_id || "",
    brand_id: product.brand_id || "",
    price: product.price ?? "",
    gallery: product.gallery || [],
    specifications: product.specifications || [],
});

export default function BusinessShowcaseProductForm() {
    const { id } = useParams();
    const navigate = useNavigate();
    const editing = Boolean(id);
    const [form, setForm] = useState(emptyForm);
    const [options, setOptions] = useState({ categories: [], brands: [], statuses: [] });
    const [errors, setErrors] = useState({});
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [galleryOpen, setGalleryOpen] = useState(false);
    const { createAutoSlug, formatSlugValue, markCustomSlug, setSlugTouched } = useSlugGenerator({ sourceField: "name" });

    useEffect(() => {
        let active = true;
        const load = async () => {
            setLoading(true);
            try {
                const requests = [businessShowcaseProductService.options(editing ? { exclude_product_id: id } : {})];
                if (editing) requests.push(businessShowcaseProductService.show(id));
                const [optionsResponse, productResponse] = await Promise.all(requests);
                if (!active) return;
                setOptions(optionsResponse.data?.data || {});
                if (productResponse) {
                    setForm(normalizeProduct(productResponse.data?.data || {}));
                    setSlugTouched(false);
                }
            } catch (error) {
                toastNotify.error(error.response?.data?.message || "Product form could not be loaded.");
            } finally {
                if (active) setLoading(false);
            }
        };
        load();
        return () => { active = false; };
    }, [editing, id, setSlugTouched]);

    const set = (key, value) => {
        const next = formatSlugValue(key, value);
        const autoSlug = createAutoSlug(key, value);
        setForm((current) => ({
            ...current,
            ...(autoSlug !== null ? { slug: autoSlug } : {}),
            [key]: next,
        }));
        markCustomSlug(key);
    };
    const fieldError = (key) => errors[key]?.[0] || errors[key] || "";
    const hasBrands = (options.brands || []).length > 0;

    const galleryIds = useMemo(() => form.gallery.map((item) => Number(item.id)).filter(Boolean), [form.gallery]);
    const addGallery = (selection) => {
        const selected = Array.isArray(selection) ? selection : [selection];
        setForm((current) => {
            const merged = [...current.gallery];
            selected.filter(Boolean).forEach((item) => {
                if (item.id && !merged.some((existing) => Number(existing.id) === Number(item.id))) merged.push(item);
            });
            return { ...current, gallery: merged };
        });
        setGalleryOpen(false);
    };

    const addSpecification = () => set("specifications", [...form.specifications, { label: "", value: "", sort_order: form.specifications.length + 1 }]);
    const updateSpecification = (index, key, value) => set("specifications", form.specifications.map((item, itemIndex) => itemIndex === index ? { ...item, [key]: value } : item));
    const removeSpecification = (index) => set("specifications", form.specifications.filter((_, itemIndex) => itemIndex !== index));
    const updateVideoSource = (source) => setForm((current) => ({ ...current, video_type: source || "", video_url: "" }));

    const submit = async (event) => {
        event.preventDefault();
        setSaving(true);
        setErrors({});
        const videoUrl = normalizeVideoUrl(form.video_type, form.video_url);
        const payload = {
            ...form,
            category_id: form.category_id || null,
            brand_id: form.brand_id || null,
            price: form.price === "" ? null : Number(form.price),
            video_type: videoUrl ? form.video_type : null,
            video_url: videoUrl || null,
            gallery_media_ids: galleryIds,
            specifications: form.specifications.map((item, index) => ({ ...item, sort_order: index + 1 })),
        };
        delete payload.gallery;
        try {
            if (editing) await businessShowcaseProductService.update(id, payload);
            else await businessShowcaseProductService.create(payload);
            toastNotify.success(editing ? "Product updated successfully." : "Product created successfully.");
            navigate("/admin/business-showcase/products");
        } catch (error) {
            setErrors(error.response?.data?.errors || {});
            toastNotify.error(error.response?.data?.message || "Product could not be saved.");
        } finally {
            setSaving(false);
        }
    };

    if (loading) return <div className="rounded-xl border bg-white p-10 text-center text-sm text-slate-500 dark:border-cDarkCharcoal dark:bg-cDarkView">Loading product form…</div>;

    return (
        <form onSubmit={submit} className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><Button asChild type="button" size="sm" variant="outline"><Link to="/admin/business-showcase/products"><ArrowLeft size={16} /></Link></Button><div><h1 className="text-2xl font-semibold text-slate-900 dark:text-white">{editing ? "Edit Product" : "Add Product"}</h1><p className="text-sm text-slate-500">Catalog item without cart or checkout.</p></div></div><Button type="submit" disabled={saving} className="gap-2"><Save size={16} /> {saving ? "Saving…" : "Save Product"}</Button></div>

            <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
                <div className="space-y-5">
                    <Section title="Basic Information" description="Name, classification and public product description.">
                        <Field label="Product Name" required error={fieldError("name")}><input required className={fieldClass} value={form.name} onChange={(event) => set("name", event.target.value)} /></Field><Field label="Slug" error={fieldError("slug")}><input className={fieldClass} value={form.slug || ""} placeholder="Generated from name if blank" onChange={(event) => set("slug", event.target.value)} /></Field>
                        <div className="grid gap-4 md:grid-cols-2">
                        <Field label="Category" error={fieldError("category_id")}><select className={fieldClass} value={form.category_id} onChange={(event) => set("category_id", event.target.value)}><option value="">No category</option>{(options.categories || []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
                        
                        {hasBrands ? <Field label="Brand" error={fieldError("brand_id")}><select className={fieldClass} value={form.brand_id} onChange={(event) => set("brand_id", event.target.value)}><option value="">No brand</option>{options.brands.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field> : null}

                        <Field label="SKU" error={fieldError("sku")}><input className={fieldClass} value={form.sku || ""} onChange={(event) => set("sku", event.target.value)} /></Field><Field label="Model" error={fieldError("model")}><input className={fieldClass} value={form.model || ""} onChange={(event) => set("model", event.target.value)} /></Field></div>
                        <Field label="Short Description" error={fieldError("short_description")}><textarea rows="3" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-cDarkCharcoal dark:bg-cDarkView" value={form.short_description || ""} onChange={(event) => set("short_description", event.target.value)} /></Field>
                        <div><div className="mb-1 text-sm font-medium">Full Description</div><TextEditor content={form.description || ""} handleContentChange={(typeOrValue, maybeValue) => set("description", maybeValue ?? typeOrValue)} />{fieldError("description") ? <p className="mt-1 text-xs text-red-600">{fieldError("description")}</p> : null}</div>
                    </Section>

                    <Section title="Specifications" description="Add the technical facts customers need to compare this product.">
                        {form.specifications.length ? <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-cDarkCharcoal">
                            <div className="divide-y divide-slate-200 dark:divide-cDarkCharcoal">{form.specifications.map((item, index) => <div key={item.id || index} className="bg-slate-50/60 p-3 md:p-4 dark:bg-slate-900/20">
                                <div className="mb-2 flex items-center justify-between"></div>
                                <div className="flex items-end gap-2 md:gap-3">
                                    <label className="min-w-0 flex-1 text-xs font-semibold text-slate-500"><span className="mb-1.5 block">Label</span><input required className={fieldClass.replace("mt-1 ", "")} placeholder="e.g. Ice Output" value={item.label || ""} onChange={(event) => updateSpecification(index, "label", event.target.value)} /></label>
                                    <label className="min-w-0 flex-1 text-xs font-semibold text-slate-500"><span className="mb-1.5 block">Value</span><input required className={fieldClass.replace("mt-1 ", "")} placeholder="e.g. 165 kg / 24 hours" value={item.value || ""} onChange={(event) => updateSpecification(index, "value", event.target.value)} /></label>
                                    <button type="button" className="grid size-10 shrink-0 place-items-center rounded-lg border border-slate-200 bg-white text-red-500 transition hover:border-red-200 hover:bg-red-50 dark:border-cDarkCharcoal dark:bg-cDarkView" aria-label={`Remove specification ${index + 1}`} onClick={() => removeSpecification(index)}><Trash2 size={15} /></button>
                                </div>
                            </div>)}</div>
                        </div> : <div className="rounded-xl border border-dashed border-slate-200 px-5 py-8 text-center text-sm text-slate-400 dark:border-cDarkCharcoal">No specifications added yet.</div>}
                        <Button type="button" variant="outline" onClick={addSpecification} className="gap-2"><Plus size={15} /> Add Specification</Button>
                    </Section>

                    <Section title="SEO" description="Optional. Add a clear title and description for search results; blank fields use the product content automatically.">
                        <SeoFields
                            value={form}
                            onChange={set}
                            errors={{ meta_title: fieldError("meta_title"), meta_description: fieldError("meta_description") }}
                            sourceTitle={form.name}
                            inputClassName={fieldClass.replace("mt-1 ", "")}
                        />
                    </Section>
                </div>

                <aside className="space-y-5">
                    <Section title="Publish"><Field label="Status" error={fieldError("status")}><select className={fieldClass} value={form.status} onChange={(event) => set("status", event.target.value)}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></Field><label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={Boolean(form.is_featured)} onChange={(event) => set("is_featured", event.target.checked)} /> Featured product</label></Section>

                    <Section title="Price"><Field label="Display Price" error={fieldError("price")}><input type="number" step="0.01" min="0" className={fieldClass} value={form.price} onChange={(event) => set("price", event.target.value)} /></Field><label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={Boolean(form.show_price)} onChange={(event) => set("show_price", event.target.checked)} /> Show price publicly</label></Section>

                    <Section title="Media"><ImagePickerControl label="Thumbnail" value={form.thumbnail} uploadText="Select Product Image" onChange={(value) => set("thumbnail", value)} /><div className="border-t border-slate-100 pt-4 dark:border-cDarkCharcoal"><div className="mb-2 flex items-center justify-between"><span className="text-sm font-medium">Gallery</span><Button type="button" size="sm" variant="outline" onClick={() => setGalleryOpen(true)}><ImagePlus size={14} /> Add</Button></div>{form.gallery.length ? <div className="grid grid-cols-3 gap-2">{form.gallery.map((item, index) => <div key={`${item.id}-${index}`} className="group relative aspect-square overflow-hidden rounded-lg border"><img src={item.thumb_url || item.url} alt="" className="h-full w-full object-cover" /><button type="button" className="absolute right-1 top-1 rounded bg-white p-1 text-red-600 shadow" onClick={() => set("gallery", form.gallery.filter((_, itemIndex) => itemIndex !== index))}><Trash2 size={13} /></button></div>)}</div> : <button type="button" onClick={() => setGalleryOpen(true)} className="flex h-20 w-full items-center justify-center rounded-lg border border-dashed text-sm text-slate-400"><ImagePlus size={16} className="mr-2" /> Select gallery images</button>}</div><div className="space-y-3 border-t border-slate-100 pt-4 dark:border-cDarkCharcoal"><div><span className="text-sm font-medium text-slate-700 dark:text-slate-200">Product Video</span><p className="mt-0.5 text-xs text-slate-400">Optional. Add one local, YouTube, Vimeo or direct video.</p></div><VideoSource value={form.video_type} onChange={updateVideoSource} inputClassName={fieldClass.replace("mt-1 ", "")} includeEmpty emptyLabel="Select video source" /><VideoUpload source={form.video_type} value={form.video_url} error={fieldError("video_url")} name="video_url" inputClassName={fieldClass.replace("mt-1 ", "")} onChange={(value) => set("video_url", value)} />{fieldError("video_type") ? <p className="text-xs text-red-600">{fieldError("video_type")}</p> : null}</div></Section>
                </aside>
            </div>

            <div className="flex justify-end gap-2"><Button asChild type="button" variant="outline"><Link to="/admin/business-showcase/products">Cancel</Link></Button><Button type="submit" disabled={saving} className="gap-2"><Save size={16} /> {saving ? "Saving…" : "Save Product"}</Button></div>
            <MediaManagerModal isOpen={galleryOpen} onClose={() => setGalleryOpen(false)} onSelect={addGallery} fileType="image" multiSelect multiUpload returnObject />
        </form>
    );
}
