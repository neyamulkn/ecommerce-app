import { ArrowLeft, ImagePlus, Save, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import ImagePickerControl from "@backend/components/media/image/ImagePickerControl";
import TextEditor from "@backend/components/text-editor/TextEditor";
import { Button } from "@backend/components/ui/button";
import MediaManagerModal from "@backend/modal/media/MediaManagerModal";
import { toastNotify } from "@backend/utils/toast";
import { businessShowcaseEntryService } from "../services/businessShowcaseService";

const emptyForm = {
    title: "", short_description: "", content: "", featured_image: "", website_url: "",
    started_at: "", completed_at: "", status: "published", is_featured: false,
    meta_title: "", meta_description: "", extra_data: {}, gallery: [],
};

const inputClass = "mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-cPrimary500 dark:border-cDarkCharcoal dark:bg-cDarkView";

function Section({ title, children }) {
    return <section className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-cDarkCharcoal dark:bg-cDarkView"><h2 className="border-b border-slate-100 px-5 py-4 font-semibold text-slate-800 dark:border-cDarkCharcoal dark:text-white">{title}</h2><div className="space-y-4 p-5">{children}</div></section>;
}

function Field({ label, required = false, error, children }) {
    return <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">{label}{required ? " *" : ""}{children}{error ? <span className="mt-1 block text-xs text-red-600">{error}</span> : null}</label>;
}

export default function BusinessShowcaseEntryForm({
    type,
    singular,
    description,
    imageLabel,
    nameLabel = `${singular} Title`,
    mediaSectionTitle = "Media",
    showFullContent = true,
    showTimeline = false,
    showGallery = true,
    renderAdditionalBasicFields,
    renderAdditionalMediaFields,
}) {
    const { id } = useParams();
    const editing = Boolean(id);
    const navigate = useNavigate();
    const [form, setForm] = useState(emptyForm);
    const [errors, setErrors] = useState({});
    const [loading, setLoading] = useState(editing);
    const [saving, setSaving] = useState(false);
    const [galleryOpen, setGalleryOpen] = useState(false);

    useEffect(() => {
        if (!editing) {
            setForm(emptyForm);
            setLoading(false);
            return;
        }
        let active = true;
        setLoading(true);
        businessShowcaseEntryService.show(type, id).then((response) => {
            if (active) setForm({ ...emptyForm, ...(response.data?.data || {}), extra_data: { ...emptyForm.extra_data, ...(response.data?.data?.extra_data || {}) }, gallery: response.data?.data?.gallery || [] });
        }).catch((error) => toastNotify.error(error.response?.data?.message || `${singular} could not be loaded.`)).finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [editing, id, singular, type]);

    const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));
    const error = (key) => errors[key]?.[0] || errors[key] || "";
    const galleryIds = useMemo(() => form.gallery.map((item) => Number(item.id)).filter(Boolean), [form.gallery]);

    const addGallery = (selection) => {
        const selected = Array.isArray(selection) ? selection : [selection];
        setForm((current) => {
            const gallery = [...current.gallery];
            selected.filter(Boolean).forEach((item) => {
                if (item.id && !gallery.some((existing) => Number(existing.id) === Number(item.id))) gallery.push(item);
            });
            return { ...current, gallery };
        });
        setGalleryOpen(false);
    };

    const submit = async (event) => {
        event.preventDefault();
        setSaving(true);
        setErrors({});
        const payload = { ...form, started_at: form.started_at || null, completed_at: form.completed_at || null, gallery_media_ids: galleryIds };
        if (type === "clients") {
            const extraData = { ...(form.extra_data || {}) };
            const relationship = String(extraData.relationship || extraData.relationship_type || "client").toLowerCase();
            delete extraData.relationship;
            payload.extra_data = {
                ...extraData,
                relationship_type: ["client", "partner"].includes(relationship) ? relationship : "client",
            };
        }
        delete payload.gallery;
        delete payload.slug;
        delete payload.sort_order;
        if (!editing) delete payload.status;
        try {
            if (editing) await businessShowcaseEntryService.update(type, id, payload);
            else await businessShowcaseEntryService.create(type, payload);
            toastNotify.success(`${singular} ${editing ? "updated" : "created"} successfully.`);
            navigate(`/admin/business-showcase/${type}`);
        } catch (requestError) {
            setErrors(requestError.response?.data?.errors || {});
            toastNotify.error(requestError.response?.data?.message || `${singular} could not be saved.`);
        } finally {
            setSaving(false);
        }
    };

    if (loading) return <div className="rounded-xl border bg-white p-10 text-center text-sm text-slate-500 dark:border-cDarkCharcoal dark:bg-cDarkView">Loading…</div>;

    return (
        <form onSubmit={submit} className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><Button asChild size="sm" variant="outline"><Link to={`/admin/business-showcase/${type}`}><ArrowLeft size={16} /></Link></Button><div><h1 className="text-2xl font-semibold text-slate-900 dark:text-white">{editing ? "Edit" : "Add"} {singular}</h1><p className="text-sm text-slate-500">{description}</p></div></div><Button type="submit" disabled={saving} className="gap-2"><Save size={16} /> {saving ? "Saving…" : `Save ${singular}`}</Button></div>
            <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
                <div className="space-y-5">
                    <Section title="Basic Information"><Field label={nameLabel} required error={error("title")}><input required className={inputClass} value={form.title} onChange={(event) => set("title", event.target.value)} /></Field><Field label="Short Description" error={error("short_description")}><textarea rows="3" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-cDarkCharcoal dark:bg-cDarkView" value={form.short_description || ""} onChange={(event) => set("short_description", event.target.value)} /></Field>{renderAdditionalBasicFields?.({ form, set, error, inputClass })}{showFullContent ? <div><div className="mb-1 text-sm font-medium">Full Content</div><TextEditor content={form.content || ""} handleContentChange={(typeOrValue, maybeValue) => set("content", maybeValue ?? typeOrValue)} />{error("content") ? <p className="mt-1 text-xs text-red-600">{error("content")}</p> : null}</div> : null}</Section>
                    {showTimeline ? <Section title="Project Timeline"><div className="grid gap-4 md:grid-cols-2"><Field label="Start Date" error={error("started_at")}><input type="date" className={inputClass} value={form.started_at || ""} onChange={(event) => set("started_at", event.target.value)} /></Field><Field label="Completion Date" error={error("completed_at")}><input type="date" className={inputClass} value={form.completed_at || ""} onChange={(event) => set("completed_at", event.target.value)} /></Field></div></Section> : null}
                    <Section title="SEO"><Field label="Meta Title" error={error("meta_title")}><input className={inputClass} value={form.meta_title || ""} onChange={(event) => set("meta_title", event.target.value)} /></Field><Field label="Meta Description" error={error("meta_description")}><textarea rows="3" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-cDarkCharcoal dark:bg-cDarkView" value={form.meta_description || ""} onChange={(event) => set("meta_description", event.target.value)} /></Field></Section>
                </div>
                <aside className="space-y-5">
                    <Section title={editing ? "Publish" : "Display"}>{editing ? <Field label="Status" error={error("status")}><select className={inputClass} value={form.status} onChange={(event) => set("status", event.target.value)}><option value="published">Published</option><option value="draft">Draft</option><option value="archived">Archived</option></select></Field> : null}<label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={Boolean(form.is_featured)} onChange={(event) => set("is_featured", event.target.checked)} /> Featured</label></Section>
                    <Section title={mediaSectionTitle}><ImagePickerControl label={imageLabel} value={form.featured_image} uploadText={`Select ${imageLabel}`} onChange={(value) => set("featured_image", value)} /><Field label="Website URL" error={error("website_url")}><input type="url" className={inputClass} value={form.website_url || ""} onChange={(event) => set("website_url", event.target.value)} /></Field>{renderAdditionalMediaFields?.({ form, set, error, inputClass })}{showGallery ? <div className="border-t border-slate-100 pt-4 dark:border-cDarkCharcoal"><div className="mb-2 flex items-center justify-between"><span className="text-sm font-medium">Gallery</span><Button type="button" size="sm" variant="outline" onClick={() => setGalleryOpen(true)}><ImagePlus size={14} /> Add</Button></div>{form.gallery.length ? <div className="grid grid-cols-3 gap-2">{form.gallery.map((item, index) => <div key={`${item.id}-${index}`} className="relative aspect-square overflow-hidden rounded-lg border"><img src={item.thumb_url || item.url} alt="" className="h-full w-full object-cover" /><button type="button" className="absolute right-1 top-1 rounded bg-white p-1 text-red-600 shadow" onClick={() => set("gallery", form.gallery.filter((_, itemIndex) => itemIndex !== index))}><Trash2 size={13} /></button></div>)}</div> : <button type="button" onClick={() => setGalleryOpen(true)} className="flex h-20 w-full items-center justify-center rounded-lg border border-dashed text-sm text-slate-400"><ImagePlus size={16} className="mr-2" /> Select images</button>}</div> : null}</Section>
                </aside>
            </div>
            <div className="flex justify-end gap-2"><Button asChild variant="outline"><Link to={`/admin/business-showcase/${type}`}>Cancel</Link></Button><Button type="submit" disabled={saving}><Save size={16} /> {saving ? "Saving…" : "Save"}</Button></div>
            {showGallery ? <MediaManagerModal isOpen={galleryOpen} onClose={() => setGalleryOpen(false)} onSelect={addGallery} fileType="image" multiSelect multiUpload returnObject /> : null}
        </form>
    );
}
