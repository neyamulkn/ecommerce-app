import { Edit, Eye, ImagePlus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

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
};

const createEmptyTranslation = (locale = "") => ({
    locale,
    title: "",
    content: "",
    seo_slug: "",
    meta_title: "",
    meta_description: "",
    meta_keywords: "",
    meta_image: "",
});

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

function PageEdit() {
    const formRef = useRef(null);
    const navigate = useNavigate();
    const { id } = useParams();
    const { errors, validateAllInputs, setErrors } = useValidatorHook(formRef);
    const [formData, setFormData] = useState(initialFormData);
    const [languages, setLanguages] = useState([]);
    const [activeLocale, setActiveLocale] = useState("");
    const [translations, setTranslations] = useState({});
    const [openMediaManagerModal, setOpenMediaManagerModal] = useState(false);
    const { createAutoSlug, formatSlugValue, markCustomSlug, setSlugTouched } = useSlugGenerator();
    const [languageLoading, setLanguageLoading] = useState(true);
    const [loading, setLoading] = useState(false);
    const [translationErrors, setTranslationErrors] = useState({});

    useEffect(() => {
        const fetchPageData = async () => {
            try {
                const [languageRes, pageRes] = await Promise.all([
                    api.get("/languages"),
                    api.get(`/page/edit/${id}`),
                ]);

                const activeLanguages = (languageRes.data || []).filter(
                    (lang) => Number(lang.status) === 1
                );
                const availableLanguages = activeLanguages.length
                    ? activeLanguages
                    : languageRes.data || [];
                const page = pageRes.data?.data;

                if (!pageRes.data?.status || !page) {
                    toastNotify.error(pageRes.data?.message || "Page not found");
                    navigate(ROUTES.page.list);
                    return;
                }

                if (availableLanguages.length > 0) {
                    const defaultLanguage =
                        availableLanguages.find((lang) => Number(lang.is_default) === 1) ||
                        availableLanguages[0];
                    const sortedLanguages = [
                        defaultLanguage,
                        ...availableLanguages.filter((lang) => lang.code !== defaultLanguage.code),
                    ];
                    const nextTranslations = {};
                    const savedTranslations = page.translations || [];

                    sortedLanguages.forEach((lang) => {
                        const savedTranslation = savedTranslations.find(
                            (translation) => translation.locale === lang.code
                        );
                        nextTranslations[lang.code] = {
                            ...createEmptyTranslation(lang.code),
                            ...(savedTranslation || {}),
                            locale: lang.code,
                        };
                    });

                    setLanguages(sortedLanguages);
                    setTranslations(nextTranslations);
                    setActiveLocale(defaultLanguage.code);
                }

                setFormData({
                    name: page.name || "",
                    slug: page.slug || "",
                    is_system: Boolean(page.is_system),
                    type: page.type || "custom",
                    display_type: page.display_type || "static",
                    template: page.template || "default",
                    module_type: page.module_type || "",
                    is_home: page.is_home,
                    status: page.status,
                    redirect_url: page.redirect_url || "",
                });

                setSlugTouched(Boolean(page.slug));
            } catch {
                toastNotify.error("Failed to load page");
            } finally {
                setLanguageLoading(false);
            }
        };

        fetchPageData();
    }, [id, navigate]);

    const handleFormData = (e) => {
        const { name, type, value, checked } = e.target;
        const nextValue = type === "checkbox" ? checked : formatSlugValue(name, value);
        const autoSlug = createAutoSlug(name, value);

        setFormData((prev) => ({
            ...prev,
            ...(autoSlug !== null && !prev.is_system ? { slug: autoSlug } : {}),
            [name]: nextValue,
        }));

        markCustomSlug(name);
    };

    const handleTranslationChange = (locale, field, value) => {
        setTranslations((prev) => ({
            ...prev,
            [locale]: {
                ...(prev[locale] || createEmptyTranslation(locale)),
                locale,
                [field]: value,
            },
        }));

        setTranslationErrors((prev) => {
            const key = `${locale}.${field}`;
            if (!prev[key]) return prev;

            const { [key]: _removed, ...rest } = prev;
            return rest;
        });
    };

    const handleMetaImageUpload = () => {
        if (!activeLocale) return;
        setOpenMediaManagerModal(true);
    };

    const handleImageSelect = (selected) => {
        const imageUrl = resolveImageUrl(Array.isArray(selected) ? selected[0] : selected);

        if (imageUrl) {
            handleTranslationChange(activeLocale, "meta_image", imageUrl);
        }
        setOpenMediaManagerModal(false);
    };

    const hasTranslationValue = (translation) => {
        return [
            "title",
            "content",
            "seo_slug",
            "meta_title",
            "meta_description",
            "meta_keywords",
            "meta_image",
        ].some((field) => String(translation?.[field] || "").trim() !== "");
    };

    const validatePageForm = () => {
        const nextErrors = {};
        const defaultTranslation =
            translations[defaultLocale] || createEmptyTranslation(defaultLocale);

        if (!String(formData.name || "").trim()) {
            nextErrors.name = ["Page name is required"];
        }

        if (!String(defaultTranslation.title || "").trim()) {
            nextErrors[`${defaultLocale}.title`] = "Default language title is required";
        }

        Object.entries(translations).forEach(([locale, translation]) => {
            if (locale === defaultLocale) return;
            if (hasTranslationValue(translation) && !String(translation.title || "").trim()) {
                nextErrors[`${locale}.title`] = "Title is required when saving this language";
            }
        });

        if (formData.display_type === "module" && !String(formData.module_type || "").trim()) {
            nextErrors.module_type = ["Module type is required"];
        }

        if (formData.display_type === "redirect" && !String(formData.redirect_url || "").trim()) {
            nextErrors.redirect_url = ["Redirect URL is required"];
        }

        return nextErrors;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        const errs = validateAllInputs();
        const customErrors = validatePageForm();

        setErrors((prev) => ({
            ...prev,
            ...Object.fromEntries(
                Object.entries(customErrors).filter(([, value]) => Array.isArray(value))
            ),
        }));
        setTranslationErrors(
            Object.fromEntries(
                Object.entries(customErrors).filter(([, value]) => !Array.isArray(value))
            )
        );

        if (Object.keys(errs).length > 0 || Object.keys(customErrors).length > 0) {
            const firstTranslationErrorKey = Object.keys(customErrors).find((key) =>
                key.includes(".")
            );
            if (firstTranslationErrorKey) {
                setActiveLocale(firstTranslationErrorKey.split(".")[0]);
            }
            toastNotify.warning("Please fix the validation errors");
            return;
        }

        setLoading(true);

        try {
            const translationPayload = Object.values(translations)
                .map((translation) => ({
                    ...translation,
                    title: String(translation.title || "").trim(),
                    content: translation.content || null,
                    seo_slug: translation.seo_slug || null,
                    meta_title: translation.meta_title || null,
                    meta_description: translation.meta_description || null,
                    meta_keywords: translation.meta_keywords || null,
                    meta_image: translation.meta_image || null,
                }))
                .filter((translation) => translation.title !== "");

            const payload = {
                ...formData,
                template: formData.template || "default",
                module_type:
                    formData.display_type === "module" ? formData.module_type || null : null,
                redirect_url:
                    formData.display_type === "redirect" ? formData.redirect_url || null : null,
                published_at: formData.published_at || null,
                status: Number(formData.status),
                translations: translationPayload,
            };

            const res = await api.put(`/page/update/${id}`, payload);

            if (res.data.status) {
                toastNotify.success(res.data.message || "Page updated successfully");
                setErrors({});
                setTranslationErrors({});
                navigate(ROUTES.page.list);
                return;
            }

            toastNotify.error(res.data.message || "Failed to update page");
        } catch (err) {
            toastNotify.error(
                err.response?.data?.message || "An error occurred while updating the page"
            );
        } finally {
            setLoading(false);
        }
    };

    const defaultLocale =
        languages.find((lang) => Number(lang.is_default) === 1)?.code || languages[0]?.code || "";
    const currentTranslation = activeLocale
        ? translations[activeLocale] || createEmptyTranslation(activeLocale)
        : createEmptyTranslation();
    const featureImagePreviewUrl = resolvePreviewUrl(currentTranslation.meta_image);
    const permalinkSlug = currentTranslation.seo_slug || formData.slug || "";
    const permalink = permalinkSlug
        ? `${window.location.origin}/${permalinkSlug}`
        : "Add a slug to preview the permalink";

    return (
        <>
            <div className="mb-2 flex flex-col gap-3    p-2 lg:flex-row lg:items-start lg:justify-between">
                <div>
                    <h2 className="text-lg font-medium">
                        {currentTranslation.title
                            ? `Edit: ${currentTranslation.title}`
                            : "Edit Page"}
                    </h2>
                    <p className="mt-1 text-sm text-gray-600">
                        Update page content, layout, and SEO settings.
                    </p>
                </div>

                <div className="flex items-center gap-2">
                    <Link
                        to={ROUTES.page.builderEdit(id)}
                        className="flex items-center gap-1 rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                    >
                        <Edit size={14} /> Template Builder
                    </Link>
                    <Link
                        to={ROUTES.page.list}
                        className="flex items-center gap-1 rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                    >
                        <Eye size={14}></Eye> Page List
                    </Link>
                </div>
            </div>
            <div className="mx-auto mt-8 max-w-350">
                <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-4">
                    <div className="overflow-hidden rounded border border-slate-200 bg-white ">
                        {languageLoading ? (
                            <div className="px-5 py-4 text-sm text-slate-500">
                                Loading languages...
                            </div>
                        ) : languages.length > 1 ? (
                            <div className="flex flex-wrap gap-2 border-b border-slate-200 bg-white px-3 pt-3">
                                {languages.map((lang) => {
                                    const active = activeLocale === lang.code;

                                    return (
                                        <button
                                            key={lang.code}
                                            type="button"
                                            onClick={() => setActiveLocale(lang.code)}
                                            className={`rounded-t border border-b-0 px-4 py-2 text-sm font-medium ${active ? "border-slate-200 bg-gray-200 text-slate-900" : "border bg-white text-slate-600 hover:bg-slate-200"}`}
                                        >
                                            {lang.label || lang.code}
                                        </button>
                                    );
                                })}
                            </div>
                        ) : null}

                        <div className="grid gap-5 bg-slate-100 p-4 xl:grid-cols-[minmax(0,1fr)_300px]">
                            <div className="space-y-4">
                                <section className="overflow-hidden rounded border border-slate-200 bg-white">
                                    <div className="border-b border-slate-200 px-4 py-3">
                                        <h2 className="text-base font-semibold text-slate-900">
                                            Page Content
                                        </h2>
                                    </div>

                                    <div className="space-y-5 p-4">
                                        <div>
                                            <label className="mb-2 block text-sm font-medium text-slate-700">
                                                Title
                                            </label>
                                            <input
                                                type="text"
                                                required={activeLocale === defaultLocale}
                                                value={currentTranslation.title}
                                                onChange={(e) =>
                                                    handleTranslationChange(
                                                        activeLocale,
                                                        "title",
                                                        e.target.value
                                                    )
                                                }
                                                className="w-full rounded border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                                                placeholder={`Title for ${activeLocale || "language"}`}
                                            />
                                            {translationErrors[`${activeLocale}.title`] && (
                                                <p className="mt-1 text-sm text-red-500">
                                                    {translationErrors[`${activeLocale}.title`]}
                                                </p>
                                            )}
                                        </div>

                                        <div>
                                            <label className="mb-2 block text-sm font-medium text-slate-700">
                                                Content
                                            </label>
                                            <TextEditor
                                                content={currentTranslation.content || ""}
                                                handleContentChange={(_field, value) =>
                                                    handleTranslationChange(
                                                        activeLocale,
                                                        "content",
                                                        value
                                                    )
                                                }
                                            />
                                        </div>
                                    </div>
                                </section>

                                <section className="overflow-hidden rounded border border-slate-200 bg-white">
                                    <div className="border-b border-slate-200 px-4 py-3">
                                        <h2 className="text-base font-semibold text-slate-900">
                                            SEO
                                        </h2>
                                    </div>

                                    <div className="grid gap-5 p-4">
                                        <div>
                                            <label className="mb-2 block text-sm font-medium text-slate-700">
                                                Seo Title
                                            </label>
                                            <input
                                                type="text"
                                                value={currentTranslation.meta_title}
                                                placeholder="SEO title for search engines"
                                                onChange={(e) =>
                                                    handleTranslationChange(
                                                        activeLocale,
                                                        "meta_title",
                                                        e.target.value
                                                    )
                                                }
                                                className="w-full rounded border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                                            />
                                        </div>

                                        <div>
                                            <label className="mb-2 block text-sm font-medium text-slate-700">
                                                Seo Description
                                            </label>
                                            <textarea
                                                rows={4}
                                                value={currentTranslation.meta_description}
                                                onChange={(e) =>
                                                    handleTranslationChange(
                                                        activeLocale,
                                                        "meta_description",
                                                        e.target.value
                                                    )
                                                }
                                                className="w-full rounded border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                                            />
                                        </div>

                                        <div>
                                            <label className="mb-2 block text-sm font-medium text-slate-700">
                                                Seo Slug
                                            </label>
                                            <input
                                                type="text"
                                                value={currentTranslation.seo_slug}
                                                onChange={(e) =>
                                                    handleTranslationChange(
                                                        activeLocale,
                                                        "seo_slug",
                                                        e.target.value
                                                    )
                                                }
                                                className="w-full rounded border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                                                placeholder={`Localized slug for ${activeLocale || "language"}`}
                                            />
                                        </div>

                                        <div>
                                            <label className="mb-2 block text-sm font-medium text-slate-700">
                                                Meta Keywords
                                            </label>
                                            <textarea
                                                rows={3}
                                                value={currentTranslation.meta_keywords}
                                                onChange={(e) =>
                                                    handleTranslationChange(
                                                        activeLocale,
                                                        "meta_keywords",
                                                        e.target.value
                                                    )
                                                }
                                                className="w-full rounded border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                                                placeholder="keyword1, keyword2"
                                            />
                                        </div>
                                    </div>
                                </section>
                            </div>

                            <aside className="space-y-4">
                                <section className="overflow-hidden rounded border border-slate-200 bg-white">
                                    <div className="space-y-5 p-4">
                                        <div>
                                            <label
                                                htmlFor="name"
                                                className="mb-2 block text-sm font-medium text-slate-700"
                                            >
                                                Page Name
                                            </label>
                                            <input
                                                id="name"
                                                type="text"
                                                name="name"
                                                required
                                                maxLength={255}
                                                value={formData.name}
                                                onChange={handleFormData}
                                                className="w-full rounded border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                                placeholder="Internal page name"
                                            />
                                            {errors.name && (
                                                <p className="mt-1 text-sm text-red-500">
                                                    {errors.name[0]}
                                                </p>
                                            )}
                                        </div>

                                        <div>
                                            <label
                                                htmlFor="slug"
                                                className="mb-2 block text-sm font-medium text-slate-700"
                                            >
                                                Slug
                                            </label>
                                            <input
                                                id="slug"
                                                type="text"
                                                name="slug"
                                                maxLength={255}
                                                value={formData.slug}
                                                onChange={handleFormData}
                                                disabled={Boolean(formData.is_system)}
                                                className="w-full rounded border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                                                placeholder="Optional custom slug"
                                            />
                                            <p className="mt-1 text-xs text-slate-500">
                                                Permalink: {permalink}
                                            </p>
                                            {formData.is_system ? (
                                                <p className="mt-1 text-xs text-amber-600">
                                                    This page is required by a module, so its slug cannot be changed or the page deleted.
                                                </p>
                                            ) : null}
                                        </div>

                                        <div className="border-t border-slate-200 pt-4">
                                            <p className="mb-3 text-sm font-medium text-slate-700">
                                                Display type
                                            </p>
                                            <div className="space-y-3">
                                                <label className="flex items-center gap-3 text-sm text-slate-700">
                                                    <input
                                                        type="radio"
                                                        name="display_type"
                                                        value="builder"
                                                        checked={
                                                            formData.display_type === "builder"
                                                        }
                                                        onChange={handleFormData}
                                                        className="h-4 w-4 text-blue-600"
                                                    />
                                                    Builder
                                                </label>
                                                <label className="flex items-center gap-3 text-sm text-slate-700">
                                                    <input
                                                        type="radio"
                                                        name="display_type"
                                                        value="static"
                                                        checked={formData.display_type === "static"}
                                                        onChange={handleFormData}
                                                        className="h-4 w-4 text-blue-600"
                                                    />
                                                    Content
                                                </label>
                                                <label className="flex items-center gap-3 text-sm text-slate-700">
                                                    <input
                                                        type="radio"
                                                        name="display_type"
                                                        value="module"
                                                        checked={formData.display_type === "module"}
                                                        onChange={handleFormData}
                                                        className="h-4 w-4 text-blue-600"
                                                    />
                                                    Module
                                                </label>
                                                <label className="flex items-center gap-3 text-sm text-slate-700">
                                                    <input
                                                        type="radio"
                                                        name="display_type"
                                                        value="redirect"
                                                        checked={
                                                            formData.display_type === "redirect"
                                                        }
                                                        onChange={handleFormData}
                                                        className="h-4 w-4 text-blue-600"
                                                    />
                                                    Redirect
                                                </label>
                                            </div>
                                        </div>

                                        {formData.display_type === "module" && (
                                            <div className="border-t border-slate-200 pt-4">
                                                <label
                                                    htmlFor="module_type"
                                                    className="mb-2 block text-sm font-medium text-slate-700"
                                                >
                                                    Module Type
                                                </label>
                                                <select
                                                    id="module_type"
                                                    name="module_type"
                                                    value={formData.module_type}
                                                    onChange={handleFormData}
                                                    className="w-full rounded border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                                >
                                                    <option value="">Select module</option>
                                                    <option value="blog">Blog</option>
                                                    <option value="product">Product</option>
                                                </select>
                                                {errors.module_type && (
                                                    <p className="mt-1 text-sm text-red-500">
                                                        {errors.module_type[0]}
                                                    </p>
                                                )}
                                            </div>
                                        )}

                                        {formData.display_type === "redirect" && (
                                            <div className="border-t border-slate-200 pt-4">
                                                <label
                                                    htmlFor="redirect_url"
                                                    className="mb-2 block text-sm font-medium text-slate-700"
                                                >
                                                    Redirect URL
                                                </label>
                                                <input
                                                    id="redirect_url"
                                                    type="url"
                                                    name="redirect_url"
                                                    value={formData.redirect_url}
                                                    onChange={handleFormData}
                                                    className="w-full rounded border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                                    placeholder="https://example.com/page"
                                                />
                                                {errors.redirect_url && (
                                                    <p className="mt-1 text-sm text-red-500">
                                                        {errors.redirect_url[0]}
                                                    </p>
                                                )}
                                            </div>
                                        )}

                                        <div>
                                            <label
                                                htmlFor="template"
                                                className="mb-2 block text-sm font-medium text-slate-700"
                                            >
                                                Template
                                            </label>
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

                                        <label className="flex items-center gap-3 border-t border-slate-200 pt-4 text-sm text-slate-700">
                                            <input
                                                type="checkbox"
                                                name="is_home"
                                                checked={formData.is_home}
                                                onChange={handleFormData}
                                                className="h-4 w-4 rounded border-slate-300 text-blue-600"
                                            />
                                            Set as home page
                                        </label>

                                        <label
                                            htmlFor="template"
                                            className="mb-2 block text-sm font-medium text-slate-700"
                                        >
                                            Status
                                        </label>

                                        <div className="space-y-3">
                                            <label className="flex items-center gap-3 text-sm text-slate-700">
                                                <input
                                                    type="radio"
                                                    name="status"
                                                    value="1"
                                                    checked={String(formData.status) === "1"}
                                                    onChange={handleFormData}
                                                    className="h-4 w-4 text-blue-600"
                                                />
                                                Publish
                                            </label>
                                            <label className="flex items-center gap-3 text-sm text-slate-700">
                                                <input
                                                    type="radio"
                                                    name="status"
                                                    value="0"
                                                    checked={String(formData.status) === "0"}
                                                    onChange={handleFormData}
                                                    className="h-4 w-4 text-blue-600"
                                                />
                                                Draft
                                            </label>
                                        </div>
                                    </div>
                                </section>

                                <section className="overflow-hidden rounded border border-slate-200 bg-white">
                                    <div className="border-b border-slate-200 px-4 py-3">
                                        <h2 className="text-base font-semibold text-slate-900">
                                            Feature Image
                                        </h2>
                                    </div>

                                    <div className="space-y-4 p-4">
                                    {featureImagePreviewUrl ? (
                                        <div className="overflow-hidden rounded border border-slate-200">
                                            <img
                                                src={featureImagePreviewUrl}
                                                    alt="Feature"
                                                    className="h-40 w-full object-cover"
                                                />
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
                                                        onClick={() =>
                                                            handleTranslationChange(
                                                                activeLocale,
                                                                "meta_image",
                                                                ""
                                                            )
                                                        }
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
                                                className="flex w-full items-center justify-center gap-2 cursor-pointer rounded border border-dashed border-slate-300 bg-slate-50 px-3 py-8 text-sm text-slate-700 hover:border-blue-300 hover:bg-blue-50"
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
                                            multiUpload={true}
                                        />
                                    </div>
                                </section>

                                <button
                                    type="submit"
                                    disabled={loading || languageLoading}
                                    className={`w-full rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 ${loading || languageLoading ? "cursor-not-allowed opacity-50" : ""}`}
                                >
                                    {loading ? "Saving..." : "Update Page"}
                                </button>
                            </aside>
                        </div>
                    </div>
                </form>
            </div>
        </>
    );
}

export default PageEdit;
