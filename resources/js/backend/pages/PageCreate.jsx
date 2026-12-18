import { Eye, ImagePlus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import TextEditor from "@/backend/components/text-editor/TextEditor";

import api from "@backend/api/axios";
import MediaManagerModal from "@backend/modal/media/MediaManagerModal";
import { toastNotify } from "@backend/utils/toast";

import { useSlugGenerator } from "../hooks/useSlugGenerator";
import { useValidatorHook } from "../hooks/useValidatorHook";
import { ROUTES } from "../lib/routes";

const initialFormData = {
    name: "",
    slug: "",
    type: "custom",
    display_type: "static",
    template: "default",
    module_type: "",
    redirect_url: "",
    is_home: false,
    published_at: "",
    status: "1",
    title: "",
    content: "",
    seo_slug: "",
    meta_title: "",
    meta_description: "",
    meta_keywords: "",
    meta_image: "",
};

const resolveImageUrl = (image) => {
    if (!image) return "";
    if (typeof image === "string") return image;
    return image.url || image.file_url || image.path || image.thumb_url || "";
};

const resolvePreviewUrl = (image) => {
    const value = resolveImageUrl(image);

    if (!value) return "";
    if (/^(https?:|data:|blob:|\/)/.test(value)) return value;

    return `/storage/${value}`;
};

function PageCreate() {
    const formRef = useRef(null);
    const navigate = useNavigate();
    const { errors, validateAllInputs, setErrors } = useValidatorHook(formRef);
    const [formData, setFormData] = useState(initialFormData);
    const [openMediaManagerModal, setOpenMediaManagerModal] = useState(false);
    const { createAutoSlug, formatSlugValue, markCustomSlug, setSlugTouched } = useSlugGenerator();
    const [loading, setLoading] = useState(false);

    const handleFormData = (e) => {
        const { name, type, value, checked } = e.target;
        const nextValue = type === "checkbox" ? checked : formatSlugValue(name, value);
        const autoSlug = createAutoSlug(name, value);

        setFormData((prev) => ({
            ...prev,
            ...(autoSlug !== null ? { slug: autoSlug } : {}),
            [name]: nextValue,
        }));

        markCustomSlug(name);
    };

    const handleMetaImageUpload = () => {
        setOpenMediaManagerModal(true);
    };

    const handleImageSelect = (selected) => {
        const imageUrl = resolveImageUrl(Array.isArray(selected) ? selected[0] : selected);

        if (imageUrl) {
            setFormData((prev) => ({
                ...prev,
                meta_image: imageUrl,
            }));
        }
        setOpenMediaManagerModal(false);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        const errs = validateAllInputs();

        if (Object.keys(errs).length > 0) {
            toastNotify.warning("Please fix the validation errors");
            return;
        }

        setLoading(true);

        try {
            const translationPayload = [{
                title: String(formData.title || "").trim(),
                content: formData.content || null,
                seo_slug: formData.seo_slug || null,
                meta_title: formData.meta_title || null,
                meta_description: formData.meta_description || null,
                meta_keywords: formData.meta_keywords || null,
                meta_image: formData.meta_image || null,
            }];

            const payload = {
                ...formData,
                template: formData.template || "default",
                module_type: formData.display_type === "module" ? formData.module_type || null : null,
                redirect_url: formData.display_type === "redirect" ? formData.redirect_url || null : null,
                translations: translationPayload,
            };

            const res = await api.post("/page/create", payload);

            if (res.data.status) {
                toastNotify.success(res.data.message || "Page created successfully");
                setErrors({});
                setFormData(initialFormData);
                setSlugTouched(false);
                navigate(ROUTES.page.list);
                return;
            }

            toastNotify.error(res.data.message || "Failed to create page");
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "An error occurred while creating the page");
        } finally {
            setLoading(false);
        }
    };

    const permalinkSlug = formData.seo_slug || formData.slug || "";
    const permalink = permalinkSlug ? `${window.location.origin}/${permalinkSlug}` : "Add a slug to preview the permalink";

    const featureImagePreviewUrl = resolvePreviewUrl(formData.meta_image);

    return (
        <>
        <div className="mb-2 flex flex-col gap-3    p-2 lg:flex-row lg:items-start lg:justify-between"><div>
                <h2 className="text-lg font-medium">{formData.title ? `Create: ${formData.title}` : "Create New Page"}</h2>
                <p className="mt-1 text-sm text-gray-600">Manage page content, SEO configuration, and display settings.</p>
            </div>

            <div>
                <Link to={ROUTES.page.list} className="flex items-center gap-1 rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
                    <Eye size={14}></Eye> Page List
                </Link>
            </div>
        </div>

        <div className="mx-auto mt-8 max-w-[1400px]">


            <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-4">
                <div className="overflow-hidden rounded bg-white ">
                    <div className="grid gap-5 bg-slate-100  xl:grid-cols-[minmax(0,1fr)_300px]">
                        <div className="space-y-4">
                            <section className="overflow-hidden rounded border border-slate-200 bg-white">
                                <div className="border-b border-slate-200 px-4 py-3">
                                    <h2 className="text-base font-semibold text-slate-900">Page Content</h2>
                                </div>

                                <div className="space-y-5 p-4">
                                    <div>
                                        <label htmlFor="name" className="mb-2 block text-sm font-medium text-slate-700">Page Name  <span className="text-red-500">*</span></label>
                                        <input
                                            id="name"
                                            type="text"
                                            name="name"
                                            required
                                            maxLength={255}
                                            value={formData.name}
                                            onChange={handleFormData}
                                            className="w-full rounded border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                            placeholder="Page name"
                                        />
                                        {errors.name && <p className="mt-1 text-sm text-red-500">{errors.name[0]}</p>}
                                    </div>

                                    <div>
                                        <label htmlFor="slug" className="mb-2 block text-sm font-medium text-slate-700">Slug</label>
                                        <input
                                            id="slug"
                                            type="text"
                                            name="slug"
                                            maxLength={255}
                                            value={formData.slug}
                                            onChange={handleFormData}
                                            className="w-full rounded border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                            placeholder="Optional custom slug"
                                        />
                                        <p className="mt-1 text-xs text-slate-500">Permalink: {permalink}</p>
                                    </div>

                                    <div>
                                        <label className="mb-2 block text-sm font-medium text-slate-700">Content</label>
                                        <TextEditor
                                            content={formData.content || ""}
                                            handleContentChange={(_field, value) => {
                                                setFormData((prev) => ({
                                                    ...prev,
                                                    content: value,
                                                }));
                                            }}
                                        />
                                    </div>
                                </div>
                            </section>

                            <section className="overflow-hidden rounded border border-slate-200 bg-white">
                                <div className="border-b border-slate-200 px-4 py-3">
                                    <h2 className="text-base font-semibold text-slate-900">SEO</h2>
                                </div>

                                <div className="grid gap-5 p-4">
                                    <div>
                                        <label className="mb-2 block text-sm font-medium text-slate-700">Seo Title</label>
                                        <input
                                            type="text"
                                            name="meta_title"
                                            value={formData.meta_title}
                                            placeholder="SEO title for search engines"
                                            onChange={handleFormData}
                                            className="w-full rounded border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                                        />
                                    </div>

                                    <div>
                                        <label className="mb-2 block text-sm font-medium text-slate-700">Seo Description</label>
                                        <textarea
                                            rows={4}
                                            name="meta_description"
                                            value={formData.meta_description}
                                            onChange={handleFormData}
                                            className="w-full rounded border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                                        />
                                    </div>



                                    <div>
                                        <label className="mb-2 block text-sm font-medium text-slate-700">Meta Keywords</label>
                                        <textarea
                                            rows={3}
                                            name="meta_keywords"
                                            value={formData.meta_keywords}
                                            onChange={handleFormData}
                                            className="w-full rounded border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                                            placeholder="keyword1, keyword2"
                                        />
                                    </div>
                                </div>
                            </section>
                        </div>

                        <aside className="space-y-4">
                            <section className="overflow-hidden rounded border border-slate-200 bg-white">
                                <div className="border-b border-slate-200 px-4 py-3">
                                    <h2 className="text-base font-semibold text-slate-900">Status</h2>
                                </div>

                                <div className="space-y-5 p-4">

                                    <div className="space-y-3">
                                        <label className="flex items-center gap-3 text-sm text-slate-700">
                                            <input type="radio" name="status" value="1" checked={String(formData.status) === "1"} onChange={handleFormData} className="h-4 w-4 text-blue-600" />
                                            Publish
                                        </label>
                                        <label className="flex items-center gap-3 text-sm text-slate-700">
                                            <input type="radio" name="status" value="0" checked={String(formData.status) === "0"} onChange={handleFormData} className="h-4 w-4 text-blue-600" />
                                            Draft
                                        </label>
                                    </div>

                                    <div className="border-t border-slate-200 pt-4">
                                        <p className="mb-3 text-sm font-medium text-slate-700">Display type</p>
                                        <div className="space-y-3">
                                            <label className="flex items-center gap-3 text-sm text-slate-700">
                                                <input type="radio" name="display_type" value="builder" checked={formData.display_type === "builder"} onChange={handleFormData} className="h-4 w-4 text-blue-600" />
                                                Builder
                                            </label>
                                            <label className="flex items-center gap-3 text-sm text-slate-700">
                                                <input type="radio" name="display_type" value="static" checked={formData.display_type === "static"} onChange={handleFormData} className="h-4 w-4 text-blue-600" />
                                                Content
                                            </label>
                                            <label className="flex items-center gap-3 text-sm text-slate-700">
                                                <input type="radio" name="display_type" value="module" checked={formData.display_type === "module"} onChange={handleFormData} className="h-4 w-4 text-blue-600" />
                                                Module
                                            </label>
                                            <label className="flex items-center gap-3 text-sm text-slate-700">
                                                <input type="radio" name="display_type" value="redirect" checked={formData.display_type === "redirect"} onChange={handleFormData} className="h-4 w-4 text-blue-600" />
                                                Redirect
                                            </label>
                                        </div>
                                    </div>

                                    {formData.display_type === "module" && (
                                        <div className="border-t border-slate-200 pt-4">
                                            <label htmlFor="module_type" className="mb-2 block text-sm font-medium text-slate-700">Module Type</label>
                                            <select
                                                id="module_type"
                                                name="module_type"
                                                required
                                                data-error="Module type is required"
                                                value={formData.module_type}
                                                onChange={handleFormData}
                                                className="w-full rounded border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                            >
                                                <option value="">Select module</option>
                                                <option value="blog">Blog</option>
                                                <option value="product">Product</option>
                                            </select>
                                            {errors.module_type && <p className="mt-1 text-sm text-red-500">{errors.module_type[0]}</p>}
                                        </div>
                                    )}

                                    {formData.display_type === "redirect" && (
                                        <div className="border-t border-slate-200 pt-4">
                                            <label htmlFor="redirect_url" className="mb-2 block text-sm font-medium text-slate-700">Redirect URL</label>
                                            <input
                                                id="redirect_url"
                                                type="url"
                                                name="redirect_url"
                                                required
                                                value={formData.redirect_url}
                                                onChange={handleFormData}
                                                className="w-full rounded border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                                placeholder="https://example.com/page"
                                            />
                                            {errors.redirect_url && <p className="mt-1 text-sm text-red-500">{errors.redirect_url[0]}</p>}
                                        </div>
                                    )}

                                    <div>
                                        <label htmlFor="template" className="mb-2 block text-sm font-medium text-slate-700">Template</label>
                                        <select
                                            id="template"
                                            name="template"
                                            value={formData.template}
                                            onChange={handleFormData}
                                            className="w-full rounded border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                        >
                                            <option value="default">Default</option>
                                            <option value="full-width">Full Width</option>
                                            <option value="sidebar-left">Sidebar Left</option>
                                            <option value="sidebar-right">Sidebar Right</option>
                                        </select>
                                    </div>
                                </div>
                            </section>

                            <section className="overflow-hidden rounded border border-slate-200 bg-white">
                                <div className="border-b border-slate-200 px-4 py-3">
                                    <h2 className="text-base font-semibold text-slate-900">Feature Image</h2>
                                </div>

                                <div className="space-y-4 p-4">
                                    {featureImagePreviewUrl ? (
                                        <div className="overflow-hidden rounded border border-slate-200">
                                            <img src={featureImagePreviewUrl} alt="Feature" className="h-40 w-full object-cover" />
                                            <div className="flex items-center justify-end gap-2 bg-white p-2">
                                                <button
                                                    type="button"
                                                    onClick={handleMetaImageUpload}
                                                    className="rounded border border-slate-300 px-2 py-1 text-xs text-slate-700 hover:bg-slate-50"
                                                >
                                                    Change
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setFormData((prev) => ({
                                                            ...prev,
                                                            meta_image: "",
                                                        }));
                                                    }}
                                                    className="rounded border border-red-200 px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                                                >
                                                    <Trash2 className="mr-1 inline h-3.5 w-3.5" />
                                                    Remove
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={handleMetaImageUpload}
                                            className="flex w-full items-center justify-center gap-2 rounded border border-dashed border-slate-300 bg-slate-50 px-3 py-8 text-sm text-slate-700 hover:border-blue-300 hover:bg-blue-50"
                                        >
                                            <ImagePlus className="h-4 w-4" />
                                            Select Image
                                        </button>
                                    )}

                                    <MediaManagerModal
                                        isOpen={openMediaManagerModal}
                                        onClose={() => setOpenMediaManagerModal(false)}
                                        onSelect={handleImageSelect}
                                        multiSelect={false}
                                        multiUpload={false}
                                    />
                                </div>
                            </section>

                            <button
                                type="submit"
                                disabled={loading}
                                className={`w-full rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 ${loading ? "cursor-not-allowed opacity-50" : ""}`}
                            >
                                {loading ? "Saving..." : "Create Page"}
                            </button>
                        </aside>
                    </div>
                </div>
            </form>
        </div>
        </>
    );
}

export default PageCreate;
