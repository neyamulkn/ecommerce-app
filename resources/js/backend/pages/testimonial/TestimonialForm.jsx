import { ArrowLeft, Save, Star } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import CommonTitle from "@backend/components/CommonTitle";
import FormSection from "@backend/components/forms/FormSection";
import ImagePickerControl from "@backend/components/media/image/ImagePickerControl";
import { Button } from "@backend/components/ui/button";
import { useValidatorHook } from "@backend/hooks/useValidatorHook";
import { toastNotify } from "@backend/utils/toast";

import { testimonialService } from "../../services/testimonialService";

/* ── shared input class — same as CRMCustomerForm ── */
const inputClass = "common-input-text min-h-10 w-full rounded-br8 border border-cGray200 bg-white px-3 py-2 text-sm leading-5 outline-none transition-all duration-200 focus:border-cPrimary600 dark:border-cDarkCharcoal dark:bg-cDarkView";
const errClass   = "mt-1 block text-xs text-red-600";

const EMPTY = {
    name:             "",
    designation:      "",
    company:          "",
    photo:            "",
    rating:           5,
    testimonial_text: "",
    video_url:        "",
    status:           "active",
    is_featured:      false,
    sort_order:       0,
};

/* ── interactive star picker ── */
function StarPicker({ value, onChange }) {
    const [hover, setHover] = useState(0);
    return (
        <div className="flex items-center gap-1" onMouseLeave={() => setHover(0)}>
            {[1, 2, 3, 4, 5].map((star) => (
                <button
                    key={star}
                    type="button"
                    title={`${star} star${star > 1 ? "s" : ""}`}
                    onClick={() => onChange(star)}
                    onMouseEnter={() => setHover(star)}
                    className="transition-transform hover:scale-110"
                >
                    <Star
                        size={28}
                        className={`transition-colors ${star <= (hover || value) ? "fill-amber-400 text-amber-400" : "fill-slate-100 text-slate-300"}`}
                    />
                </button>
            ))}
            <span className="ml-2 text-sm font-semibold text-slate-600">{value}/5</span>
        </div>
    );
}

export default function TestimonialForm() {
    const { id }   = useParams();
    const isEdit   = Boolean(id);
    const navigate = useNavigate();
    const formRef  = useRef(null);

    const [form,    setForm]    = useState({ ...EMPTY });
    const [loading, setLoading] = useState(isEdit);
    const [saving,  setSaving]  = useState(false);

    const { errors, setErrors, validateAllInputs } = useValidatorHook(formRef, [loading]);

    /* load for edit */
    useEffect(() => {
        if (!isEdit) return;
        setLoading(true);
        testimonialService.show(id)
            .then(res => setForm({ ...EMPTY, ...(res.data?.data || {}) }))
            .catch(() => toastNotify.error("Failed to load testimonial"))
            .finally(() => setLoading(false));
    }, [id, isEdit]);

    const set = (name, value) => setForm(prev => ({ ...prev, [name]: value }));

    const submit = async (e) => {
        e.preventDefault();
        if (Object.keys(validateAllInputs()).length > 0) {
            toastNotify.error("Please fix the highlighted fields.");
            return;
        }
        setSaving(true);
        try {
            const res = isEdit
                ? await testimonialService.update(id, form)
                : await testimonialService.create(form);
            toastNotify.success(res.data?.message || `Testimonial ${isEdit ? "updated" : "created"} successfully.`);
            navigate("/admin/testimonials");
        } catch (err) {
            if (err.response?.status === 422) setErrors(err.response.data.errors || {});
            toastNotify.error(err.response?.data?.message || "Failed to save testimonial.");
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="rounded-br12 border common-border-color bg-white p-6 text-sm text-cTextLightGray shadow-sm">
                Loading testimonial…
            </div>
        );
    }

    const err = (name) => errors[name]?.[0] || errors[name] || null;

    return (
        <form ref={formRef} onSubmit={submit} noValidate className="mx-auto max-w-screen-xl">
            {/* page title */}
            <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => navigate("/admin/testimonials")}
                        title="Back to testimonials"
                        className="flex h-8 w-8 items-center justify-center rounded-br8 border border-cGray200 text-cGray500 hover:bg-cGray100 dark:border-cDarkCharcoal dark:hover:bg-cDarkBody"
                    >
                        <ArrowLeft size={16} />
                    </button>
                    <CommonTitle
                        title={isEdit ? "Edit Testimonial" : "Add Testimonial"}
                        sticky={false}
                    />
                </div>
                <Button type="submit" disabled={saving} className="h-10 gap-2 sm:min-w-36">
                    <Save size={16} />
                    {saving ? "Saving…" : isEdit ? "Save Changes" : "Create Testimonial"}
                </Button>
            </div>

            {/* two-column layout: main (col-9) + sidebar (col-3) */}
            <div className="grid grid-cols-12 gap-6">

                {/* ── main content ── */}
                <div className="col-span-12 flex flex-col gap-6 lg:col-span-9">

                    {/* person info */}
                    <FormSection title="Person Information">
                        <div className="grid gap-4 md:grid-cols-2">
                            <label className="block space-y-1.5 md:col-span-2">
                                <span className="text-fs14 font-medium text-cGray700 dark:text-cGray300">
                                    Full Name <span className="text-red-500">*</span>
                                </span>
                                <input
                                    name="name"
                                    required
                                    data-error="Name is required"
                                    value={form.name}
                                    onChange={e => set("name", e.target.value)}
                                    placeholder="e.g. Md. Karim Hossain"
                                    className={inputClass}
                                />
                                {err("name") && <span className={errClass}>{err("name")}</span>}
                            </label>

                            <label className="block space-y-1.5">
                                <span className="text-fs14 font-medium text-cGray700 dark:text-cGray300">Designation</span>
                                <input
                                    value={form.designation}
                                    onChange={e => set("designation", e.target.value)}
                                    placeholder="e.g. Managing Director"
                                    className={inputClass}
                                />
                                {err("designation") && <span className={errClass}>{err("designation")}</span>}
                            </label>

                            <label className="block space-y-1.5">
                                <span className="text-fs14 font-medium text-cGray700 dark:text-cGray300">Company / Organisation</span>
                                <input
                                    value={form.company}
                                    onChange={e => set("company", e.target.value)}
                                    placeholder="e.g. Rahman Group Ltd."
                                    className={inputClass}
                                />
                                {err("company") && <span className={errClass}>{err("company")}</span>}
                            </label>
                        </div>
                    </FormSection>

                    {/* rating */}
                    <FormSection title="Rating">
                        <div className="space-y-2">
                            <span className="text-fs14 font-medium text-cGray700 dark:text-cGray300">Star rating</span>
                            <StarPicker value={form.rating} onChange={v => set("rating", v)} />
                            {err("rating") && <span className={errClass}>{err("rating")}</span>}
                        </div>
                    </FormSection>

                    {/* testimonial text */}
                    <FormSection title="Testimonial Content">
                        <label className="block space-y-1.5">
                            <span className="text-fs14 font-medium text-cGray700 dark:text-cGray300">
                                Testimonial text <span className="text-red-500">*</span>
                            </span>
                            <textarea
                                name="testimonial_text"
                                required
                                data-error="Testimonial text is required"
                                rows={5}
                                value={form.testimonial_text}
                                onChange={e => set("testimonial_text", e.target.value)}
                                placeholder="Write what the customer said about your service…"
                                className={inputClass}
                            />
                            {err("testimonial_text") && <span className={errClass}>{err("testimonial_text")}</span>}
                            <span className="block text-xs italic text-cTextLightGray">
                                Tip: Keep it concise and authentic. 50–200 words works best.
                            </span>
                        </label>
                    </FormSection>

                    {/* video URL */}
                    <FormSection title="Video Testimonial (Optional)">
                        <label className="block space-y-1.5">
                            <span className="text-fs14 font-medium text-cGray700 dark:text-cGray300">Video URL</span>
                            <input
                                type="url"
                                value={form.video_url}
                                onChange={e => set("video_url", e.target.value)}
                                placeholder="https://www.youtube.com/watch?v=…"
                                className={inputClass}
                            />
                            {err("video_url") && <span className={errClass}>{err("video_url")}</span>}
                            <span className="block text-xs italic text-cTextLightGray">
                                Supports YouTube, Vimeo or any direct video URL.
                            </span>
                        </label>
                    </FormSection>
                </div>

                {/* ── right sidebar ── */}
                <aside className="col-span-12 flex flex-col gap-5 self-start lg:sticky lg:top-20 lg:col-span-3">

                    {/* status */}
                    <div className="rounded-br12 border border-cGray100 bg-white p-4 shadow-sm dark:border-cDarkCharcoal dark:bg-cDarkView">
                        <h3 className="mb-3 text-sm font-semibold text-cGray800 dark:text-white">Status</h3>
                        <div className="space-y-2">
                            {[["active", "Active", "Visible on the website."], ["inactive", "Inactive", "Hidden from all public pages."]].map(([val, label, note]) => (
                                <label key={val} className="flex cursor-pointer items-start gap-3 rounded-br8 border border-cGray100 px-3 py-2.5 hover:bg-cGray50 dark:border-cDarkCharcoal dark:hover:bg-cDarkBody">
                                    <input
                                        type="radio"
                                        name="status"
                                        value={val}
                                        checked={form.status === val}
                                        onChange={() => set("status", val)}
                                        className="mt-0.5 accent-cPrimary600"
                                    />
                                    <span>
                                        <span className="block text-sm font-medium text-cGray700 dark:text-cGray300">{label}</span>
                                        <span className="mt-0.5 block text-xs text-cTextLightGray">{note}</span>
                                    </span>
                                </label>
                            ))}
                        </div>
                    </div>

                    {/* photo */}
                    <div className="rounded-br12 border border-cGray100 bg-white p-4 shadow-sm dark:border-cDarkCharcoal dark:bg-cDarkView">
                        <h3 className="mb-3 text-sm font-semibold text-cGray800 dark:text-white">Photo</h3>
                        <ImagePickerControl
                            label="Person photo"
                            value={form.photo}
                            uploadText="Upload Photo"
                            onChange={v => set("photo", v)}
                        />
                        <p className="mt-2 text-xs italic text-cTextLightGray">
                            Recommended: square image, at least 200×200 px.
                        </p>
                        {err("photo") && <span className={errClass}>{err("photo")}</span>}
                    </div>

                    {/* featured + sort order */}
                    <div className="rounded-br12 border border-cGray100 bg-white p-4 shadow-sm dark:border-cDarkCharcoal dark:bg-cDarkView">
                        <h3 className="mb-3 text-sm font-semibold text-cGray800 dark:text-white">Display options</h3>

                        <label className="mb-4 flex cursor-pointer items-start gap-3 rounded-br8 border border-cGray100 px-3 py-2.5 hover:bg-cGray50 dark:border-cDarkCharcoal dark:hover:bg-cDarkBody">
                            <input
                                type="checkbox"
                                checked={Boolean(form.is_featured)}
                                onChange={e => set("is_featured", e.target.checked)}
                                className="mt-0.5 rounded accent-amber-500"
                            />
                            <span>
                                <span className="flex items-center gap-1.5 text-sm font-medium text-cGray700 dark:text-cGray300">
                                    <Star size={13} className={form.is_featured ? "fill-amber-400 text-amber-400" : "text-slate-300"} />
                                    Featured testimonial
                                </span>
                                <span className="mt-0.5 block text-xs text-cTextLightGray">Show in hero/homepage sections.</span>
                            </span>
                        </label>

                        <label className="block space-y-1.5">
                            <span className="text-fs14 font-medium text-cGray700 dark:text-cGray300">Sort order</span>
                            <input
                                type="number"
                                min={0}
                                value={form.sort_order}
                                onChange={e => set("sort_order", Number(e.target.value))}
                                placeholder="0"
                                className={inputClass}
                            />
                            <span className="block text-xs italic text-cTextLightGray">Lower number = shown first. Default: 0.</span>
                            {err("sort_order") && <span className={errClass}>{err("sort_order")}</span>}
                        </label>
                    </div>
                </aside>
            </div>

            {/* bottom save bar */}
            <div className="mt-6 flex justify-end border-t border-cGray100 pt-4 dark:border-cDarkCharcoal">
                <Button type="submit" disabled={saving} className="h-11 w-full gap-2 sm:w-auto sm:min-w-44">
                    <Save size={16} />
                    {saving ? "Saving…" : isEdit ? "Save Changes" : "Create Testimonial"}
                </Button>
            </div>
        </form>
    );
}
