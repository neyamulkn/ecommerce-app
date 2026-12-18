import { CalendarDays, Eye, FolderTree, List, Save, Send, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import CommonTitle from "@backend/components/CommonTitle";
import FormSection from "@backend/components/forms/FormSection";
import TagsInput from "@backend/components/input/TagsInput";
import ImagePickerControl from "@backend/components/media/image/ImagePickerControl";
import SeoFields from "@backend/components/seo/SeoFields";
import RichTextContent from "@backend/components/text-editor/RichTextContent";
import TextEditor from "@backend/components/text-editor/TextEditor";
import { Button } from "@backend/components/ui/button";
import useCan from "@backend/hooks/useCan";
import { useValidatorHook } from "@backend/hooks/useValidatorHook";
import { blogService, unwrap } from "@backend/services/blogService";
import { formatDateTime, getDateTimeInputValue } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

const emptyForm = {
    title: "",
    slug: "",
    excerpt: "",
    content: "",
    category_id: "",
    tag_ids: [],
    status: "draft",
    scheduled_at: "",
    featured_image_url: "",
    is_featured: false,
    allow_comments: true,
    seo_title: "",
    seo_description: "",
    seo_image_url: "",
};

const inputClass = "common-input-text min-h-10 w-full rounded-br8 border border-cGray200 bg-white px-3 py-2 text-sm leading-5 outline-none transition-all duration-200 focus:border-cPrimary600 dark:border-cDarkCharcoal dark:bg-cDarkView";
const errorClass = "mt-1 block text-xs text-red-600";
const idValue = (value) => (value === null || value === undefined ? "" : String(value));
const nullableId = (value) => (value ? Number(value) : null);
const mediaUrl = (value) => {
    if (Array.isArray(value)) return mediaUrl(value[0]);
    if (value && typeof value === "object") return mediaUrl(value.url || value.path || value.src || value.image);
    return typeof value === "string" ? value : "";
};

function BlogField({ label, children, error = null, hint = null, required = false }) {
    return (
        <label className="block space-y-1.5">
            <span className="text-fs14 font-medium text-cGray700 dark:text-cGray300">
                {label}{required ? <span className="ml-1 text-red-500">*</span> : null}
            </span>
            {children}
            {error ? <span className={errorClass}>{error}</span> : null}
            {hint ? <span className="block text-xs italic text-cTextLightGray">{hint}</span> : null}
        </label>
    );
}

export default function AddNewBlog() {
    const { id } = useParams();
    const isEdit = Boolean(id);
    const navigate = useNavigate();
    const can = useCan();
    const canList = can("all-blogs");
    const canManageCategories = can("blog-categories");
    const formRef = useRef(null);
    const [form, setForm] = useState(emptyForm);
    const [options, setOptions] = useState({ categories: [], tags: [], authors: [] });
    const [loading, setLoading] = useState(isEdit);
    const [saving, setSaving] = useState(false);
    const [previewOpen, setPreviewOpen] = useState(false);
    const [featuredImageChanged, setFeaturedImageChanged] = useState(false);
    const { errors, setErrors, validateAllInputs } = useValidatorHook(formRef, [loading, options]);

    useEffect(() => {
        const load = async () => {
            try {
                const requests = [blogService.options()];
                if (isEdit) requests.push(blogService.post(id));
                const [optionsResponse, postResponse] = await Promise.all(requests);
                setOptions(unwrap(optionsResponse));

                if (postResponse) {
                    const post = unwrap(postResponse);
                    setForm({
                        ...emptyForm,
                        ...post,
                        category_id: idValue(post.category?.id),
                        tag_ids: (post.tags || []).map((tag) => tag.name),
                        scheduled_at: post.scheduled_at ? getDateTimeInputValue(post.scheduled_at) : "",
                        featured_image_url: post.featured_image_url || "",
                    });
                    setFeaturedImageChanged(false);
                }
            } catch (error) {
                toastNotify.error(error.response?.data?.message || "Unable to open the blog form.");
            } finally {
                setLoading(false);
            }
        };

        load();
    }, [id, isEdit]);

    useEffect(() => {
        if (!previewOpen) return undefined;

        const closeOnEscape = (event) => {
            if (event.key === "Escape") setPreviewOpen(false);
        };
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        window.addEventListener("keydown", closeOnEscape);

        return () => {
            document.body.style.overflow = previousOverflow;
            window.removeEventListener("keydown", closeOnEscape);
        };
    }, [previewOpen]);

    const updateField = (name, value) => {
        setForm((current) => ({
            ...current,
            [name]: value,
        }));
    };

    const updateSelectField = (event) => {
        const { name, value } = event.target;
        setForm((current) => ({
            ...current,
            [name]: idValue(value),
        }));
    };

    const fieldError = (name) => {
        const error = errors[name];
        return Array.isArray(error) ? error[0] : error || null;
    };

    const submit = async (event) => {
        event.preventDefault();
        const saveAndContinue = event.nativeEvent.submitter?.value === "continue";
        const validationErrors = validateAllInputs();
        if (!String(form.content || "").replace(/<[^>]*>/g, "").trim()) {
            validationErrors.content = ["Article content is required"];
            setErrors((current) => ({ ...current, content: validationErrors.content }));
        }
        if (Object.keys(validationErrors).length) {
            toastNotify.error("Please complete the required fields.");
            return;
        }

        setSaving(true);
        try {
            const payload = {
                ...form,
                featured_image_url: mediaUrl(form.featured_image_url),
                seo_image_url: mediaUrl(form.seo_image_url),
                category_id: nullableId(form.category_id),
                tag_ids: [],
                tag_names: form.tag_ids.map(String),
                scheduled_at: form.status === "scheduled" ? form.scheduled_at : null,
            };
            delete payload.slug;
            delete payload.featured_image_alt;
            delete payload.canonical_url;
            delete payload.focus_keyword;
            if (!featuredImageChanged) delete payload.featured_image_url;
            if (featuredImageChanged && !form.featured_image_url) payload.remove_featured_image = true;

            const response = isEdit
                ? await blogService.updatePost(id, payload)
                : await blogService.createPost(payload);
            const savedPost = unwrap(response);
            toastNotify.success(response.data?.message || (isEdit ? "Blog post updated." : "Blog post created."));
            if (saveAndContinue) {
                setFeaturedImageChanged(false);
                if (isEdit) {
                    setForm((current) => ({
                        ...current,
                        ...savedPost,
                        category_id: idValue(savedPost.category?.id),
                        tag_ids: (savedPost.tags || []).map((tag) => tag.name),
                        scheduled_at: savedPost.scheduled_at ? getDateTimeInputValue(savedPost.scheduled_at) : "",
                    }));
                } else {
                    navigate(`/admin/blogs/${savedPost.id}/edit`, { replace: true });
                }
            } else {
                navigate(canList ? "/admin/all-blogs" : `/admin/blogs/${savedPost.id}/edit`);
            }
        } catch (error) {
            if (error.response?.data?.errors) setErrors(error.response.data.errors);
            toastNotify.error(error.response?.data?.message || "Unable to save the blog post.");
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return <div className="rounded-br12 border common-border-color bg-white p-6 text-sm text-cTextLightGray shadow-sales-report">Loading blog post...</div>;
    }

    const previewUrl = `${window.location.origin}/blog/${form.slug || "post-slug"}`;

    return (
        <form ref={formRef} onSubmit={submit} noValidate className="mx-auto max-w-screen-2xl">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <CommonTitle title={isEdit ? "Edit blog post" : "Add new blog post"} link={canList ? "/admin/all-blogs" : "/admin"} sticky={false} />
                <div className="flex flex-wrap items-center gap-2">
                    <Button type="button" variant="outline" onClick={() => setPreviewOpen(true)} disabled={!form.title.trim() && !String(form.content || "").trim()} className="h-10 gap-2">
                        <Eye size={16} /> Preview
                    </Button>
                    {canList ? <Button type="button" variant="outline" onClick={() => navigate("/admin/all-blogs")} className="h-10 gap-2">
                        <List size={16} /> Blog List
                    </Button> : null}
                    {canManageCategories ? <Button type="button" variant="outline" onClick={() => navigate("/admin/blog-categories")} className="h-10 gap-2">
                        <FolderTree size={16} /> Categories
                    </Button> : null}
                </div>
            </div>

            <div className="grid grid-cols-12 gap-6">
                <div className="col-span-12 flex flex-col gap-6 lg:col-span-9">
                    <FormSection title="Blog content">
                        <BlogField label="Title" required error={fieldError("title")}>
                            <input name="title" required data-error="Title is required" className={inputClass} value={form.title} onChange={(event) => updateField("title", event.target.value)} placeholder="Article headline" />
                        </BlogField>
                        <p className="-mt-2 text-xs italic text-cTextLightGray">The public URL is generated automatically from the title and remains stable after publishing.</p>
                        <BlogField label="Summary" error={fieldError("excerpt")} hint="A short introduction used on blog cards, search results, and social previews.">
                            <textarea name="excerpt" rows={3} maxLength={1000} className={inputClass} value={form.excerpt || ""} onChange={(event) => updateField("excerpt", event.target.value)} placeholder="Short, compelling summary" />
                        </BlogField>
                        <BlogField label="Content" required error={fieldError("content")}>
                            <TextEditor content={form.content} handleContentChange={(_format, value) => updateField("content", value)} />
                        </BlogField>
                    </FormSection>

                    <FormSection title="SEO">
                        <SeoFields
                            value={form}
                            onChange={updateField}
                            errors={{ seo_title: fieldError("seo_title"), seo_description: fieldError("seo_description") }}
                            titleField="seo_title"
                            descriptionField="seo_description"
                            sourceTitle={form.title}
                            previewUrl={previewUrl}
                            inputClassName={inputClass}
                            titleMax={70}
                            descriptionMax={170}
                            showPreview
                        />
                        <div className="rounded-br8 border border-cGray100 bg-cGray50 p-3 dark:border-cDarkCharcoal dark:bg-cDarkView">
                            <ImagePickerControl
                                label="SEO / social share image"
                                value={form.seo_image_url}
                                uploadText="Select SEO image"
                                mode="media-manager"
                                folderName="Blog"
                                previewClassName="h-36"
                                onChange={(value) => updateField("seo_image_url", mediaUrl(value))}
                            />
                            <p className="mt-2 text-xs italic text-cTextLightGray">Recommended size: 1200 × 630 px. The feature image can still be used by the public theme as a fallback.</p>
                        </div>
                    </FormSection>
                </div>

                <aside className="col-span-12 flex flex-col gap-4 self-start lg:sticky lg:top-20 lg:col-span-3">
                    <FormSection title="Category & tags">
                        <BlogField label="Category" error={fieldError("category_id")}>
                            <select name="category_id" className={inputClass} value={idValue(form.category_id)} onChange={updateSelectField}>
                                <option value="">-- Uncategorized --</option>
                                {(options.categories || []).map((category) => <option key={category.id} value={idValue(category.id)}>{category.name}</option>)}
                            </select>
                        </BlogField>
                        <BlogField label="Tags" error={fieldError("tag_ids") || fieldError("tag_names")}>
                            <div className="min-h-10 rounded-br8 border border-cGray200 bg-white px-3 py-2 dark:border-cDarkCharcoal dark:bg-cDarkView">
                                <TagsInput
                                    canEdit
                                    allowCreate
                                    options={[]}
                                    value={form.tag_ids}
                                    onChange={(values) => updateField("tag_ids", values.map(String))}
                                    outputFormat="value"
                                    placeholder="Type tag and press Enter..."
                                    emptyText="No tags selected"
                                    mode="inline"
                                />
                            </div>
                        </BlogField>
                    </FormSection>

                    <FormSection title="Feature image">
                        <ImagePickerControl
                            label="Feature image"
                            value={form.featured_image_url}
                            uploadText="Select feature image"
                            mode="media-manager"
                            folderName="Blog"
                            onChange={(value) => {
                                setFeaturedImageChanged(true);
                                updateField("featured_image_url", mediaUrl(value));
                            }}
                        />
                    </FormSection>

                    <FormSection title="Publishing">
                        <div className="space-y-2">
                            {["draft", "review", "scheduled", "published", "archived"].map((status) => (
                                <label key={status} className="flex cursor-pointer items-center gap-2 text-sm capitalize">
                                    <input name="status" type="radio" value={status} checked={form.status === status} onChange={() => updateField("status", status)} />
                                    {status}
                                </label>
                            ))}
                        </div>
                        {form.status === "scheduled" ? (
                            <BlogField label="Publish at" required error={fieldError("scheduled_at")}>
                                <div className="relative"><CalendarDays className="absolute left-3 top-1/2 -translate-y-1/2 text-cTextLightGray" size={15} /><input name="scheduled_at" type="datetime-local" required data-error="Schedule date is required" className={`${inputClass} pl-9`} value={form.scheduled_at || ""} onChange={(event) => updateField("scheduled_at", event.target.value)} /></div>
                            </BlogField>
                        ) : null}
                        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.is_featured} onChange={(event) => updateField("is_featured", event.target.checked)} />Enable featured</label>
                        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.allow_comments} onChange={(event) => updateField("allow_comments", event.target.checked)} />Allow comments</label>
                    </FormSection>

                </aside>
            </div>

            <div className="mt-6 flex justify-end border-t border-cGray100 pt-4 dark:border-cDarkCharcoal">
                <Button type="button" variant="outline" onClick={() => navigate(canList ? "/admin/all-blogs" : "/admin")} className="mr-2 h-11">Cancel</Button>
                <Button type="submit" name="save_action" value="continue" variant="outline" disabled={saving} className="mr-2 h-11">Save & continue</Button>
                <Button type="submit" disabled={saving} className="h-11 w-full gap-2 sm:w-auto sm:min-w-44">
                    {form.status === "published" ? <Send size={16} /> : <Save size={16} />}
                    {saving ? "Saving..." : isEdit ? "Save Changes" : "Create Blog Post"}
                </Button>
            </div>

            {previewOpen ? <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-6" role="dialog" aria-modal="true" aria-labelledby="blog-preview-title" onMouseDown={(event) => { if (event.target === event.currentTarget) setPreviewOpen(false); }}>
                <div className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-cDarkView">
                    <div className="flex items-center justify-between border-b border-cGray100 px-5 py-4 dark:border-cDarkCharcoal">
                        <div>
                            <p className="text-xs font-bold uppercase tracking-[.14em] text-cPrimary600">Private admin preview</p>
                            <h2 id="blog-preview-title" className="mt-0.5 text-lg font-bold text-cGray900 dark:text-white">Article preview</h2>
                        </div>
                        <button type="button" onClick={() => setPreviewOpen(false)} title="Close preview" className="flex h-9 w-9 items-center justify-center rounded-full text-cTextLightGray hover:bg-cGray100 dark:hover:bg-cDarkCharcoal"><X size={18} /></button>
                    </div>
                    <div className="overflow-y-auto bg-[#F7FAFD] px-4 py-8 sm:px-8 sm:py-10">
                        <article className="mx-auto max-w-3xl overflow-hidden rounded-2xl bg-white shadow-sm">
                            {form.featured_image_url ? <img src={form.featured_image_url} alt={form.title || "Article preview"} className="max-h-[420px] w-full object-cover" /> : null}
                            <div className="p-6 sm:p-10">
                                <div className="mb-4 flex flex-wrap items-center gap-2 text-xs font-semibold text-cTextLightGray">
                                    <span className="rounded-full bg-blue-50 px-3 py-1 capitalize text-blue-700">{form.status}</span>
                                    {form.status === "scheduled" && form.scheduled_at ? <span>Scheduled for {formatDateTime(form.scheduled_at)}</span> : null}
                                </div>
                                <h1 className="text-3xl font-extrabold leading-tight text-[#0A1E45] sm:text-4xl">{form.title || "Untitled article"}</h1>
                                {form.excerpt ? <p className="mt-4 text-lg leading-7 text-[#60718A]">{form.excerpt}</p> : null}
                                <RichTextContent value={form.content} className="mt-8 text-[16px] leading-8 text-[#354966]" />
                            </div>
                        </article>
                    </div>
                    <div className="flex items-center justify-between gap-4 border-t border-cGray100 px-5 py-3 text-xs text-cTextLightGray dark:border-cDarkCharcoal">
                        <span>Preview uses current unsaved form content.</span>
                        <Button type="button" onClick={() => setPreviewOpen(false)} className="h-9">Close</Button>
                    </div>
                </div>
            </div> : null}
        </form>
    );
}
