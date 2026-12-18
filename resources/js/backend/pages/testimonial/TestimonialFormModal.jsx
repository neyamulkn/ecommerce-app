import { Loader2, Save, Star } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import ImagePickerControl from "@backend/components/media/image/ImagePickerControl";
import { Button } from "@backend/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@backend/components/ui/dialog";
import { useValidatorHook } from "@backend/hooks/useValidatorHook";
import { toastNotify } from "@backend/utils/toast";

import { testimonialService } from "../../services/testimonialService";

const inputClass = "common-input-text min-h-10 w-full rounded-br8 border border-cGray200 bg-white px-3 py-2 text-sm leading-5 outline-none transition-all duration-200 focus:border-cPrimary600 dark:border-cDarkCharcoal dark:bg-cDarkView";
const errClass   = "mt-1 block text-xs text-red-600";
const labelClass = "mb-1.5 block text-fs14 font-medium text-cGray700 dark:text-cGray300";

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
                    className="transition-transform hover:scale-110 focus:outline-none"
                >
                    <Star
                        size={26}
                        className={`transition-colors ${star <= (hover || value)
                            ? "fill-amber-400 text-amber-400"
                            : "fill-slate-100 text-slate-300"}`}
                    />
                </button>
            ))}
            <span className="ml-2 text-sm font-semibold text-cGray600 dark:text-cGray300">
                {value} / 5
            </span>
        </div>
    );
}

export default function TestimonialFormModal({ open, testimonial, onClose }) {
    const isEdit  = Boolean(testimonial?.id);
    const formRef = useRef(null);

    const [form,    setForm]  = useState({ ...EMPTY });
    const [saving,  setSaving] = useState(false);

    const { errors, setErrors, validateAllInputs, clearErrors } = useValidatorHook(formRef, [open]);

    /* reset / pre-fill on open */
    useEffect(() => {
        if (!open) return;
        clearErrors?.();
        setForm(testimonial ? { ...EMPTY, ...testimonial } : { ...EMPTY });
    }, [open, testimonial]); // eslint-disable-line

    const set = (name, value) => setForm(prev => ({ ...prev, [name]: value }));

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (Object.keys(validateAllInputs()).length > 0) {
            toastNotify.error("Please fix the highlighted fields.");
            return;
        }
        setSaving(true);
        try {
            const createPayload = { ...form };
            delete createPayload.sort_order;

            const res = isEdit
                ? await testimonialService.update(testimonial.id, form)
                : await testimonialService.create(createPayload);
            toastNotify.success(res.data?.message || `Testimonial ${isEdit ? "updated" : "created"} successfully.`);
            onClose(true);
        } catch (err) {
            if (err.response?.status === 422) setErrors(err.response.data.errors || {});
            toastNotify.error(err.response?.data?.message || "Failed to save testimonial.");
        } finally {
            setSaving(false);
        }
    };

    const err = (name) => errors[name]?.[0] || errors[name] || null;

    return (
        <Dialog open={open} onOpenChange={(v) => { if (!v && !saving) onClose(false); }}>
            <DialogContent className="max-w-4xl gap-0 p-0">

                <DialogHeader className="border-b border-cGray100 px-6 py-4 dark:border-cDarkCharcoal">
                    <DialogTitle className="text-base font-semibold">
                        {isEdit ? "Edit Testimonial" : "Add Testimonial"}
                    </DialogTitle>
                </DialogHeader>

                <form
                    ref={formRef}
                    id="testimonial-form"
                    onSubmit={handleSubmit}
                    noValidate
                    className="max-h-[72vh] overflow-y-auto px-6 py-5"
                >
                    <div className="space-y-5">

                        {/* photo + basic info side by side */}
                        <div className="flex gap-4">
                            {/* photo picker */}
                            <div className="shrink-0">
                                <div className="w-45">
                                    <ImagePickerControl
                                        label="Photo"
                                        value={form.photo}
                                        uploadText="Upload"
                                        onChange={v => set("photo", v)}
                                    />
                                </div>
                            </div>

                            {/* name / designation / company */}
                            <div className="min-w-0 flex-1 space-y-3">
                                <div>
                                    <label className={labelClass}>
                                        Full name <span className="text-red-500">*</span>
                                    </label>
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
                                </div>

                                <div className="grid gap-3 sm:grid-cols-2">
                                    <div>
                                        <label className={labelClass}>Designation</label>
                                        <input
                                            value={form.designation}
                                            onChange={e => set("designation", e.target.value)}
                                            placeholder="Managing Director"
                                            className={inputClass}
                                        />
                                        {err("designation") && <span className={errClass}>{err("designation")}</span>}
                                    </div>
                                    <div>
                                        <label className={labelClass}>Company</label>
                                        <input
                                            value={form.company}
                                            onChange={e => set("company", e.target.value)}
                                            placeholder="Rahman Group Ltd."
                                            className={inputClass}
                                        />
                                        {err("company") && <span className={errClass}>{err("company")}</span>}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* rating */}
                        <div>
                            <label className={labelClass}>Rating</label>
                            <StarPicker value={form.rating} onChange={v => set("rating", v)} />
                            {err("rating") && <span className={errClass}>{err("rating")}</span>}
                        </div>

                        {/* testimonial text */}
                        <div>
                            <label className={labelClass}>
                                Testimonial text <span className="text-red-500">*</span>
                            </label>
                            <textarea
                                name="testimonial_text"
                                required
                                data-error="Testimonial text is required"
                                rows={4}
                                value={form.testimonial_text}
                                onChange={e => set("testimonial_text", e.target.value)}
                                placeholder="What the customer said about the service…"
                                className={inputClass}
                            />
                            {err("testimonial_text") && <span className={errClass}>{err("testimonial_text")}</span>}
                        </div>

                        {/* video URL */}
                        <div>
                            <label className={labelClass}>Video URL <span className="text-cTextLightGray font-normal text-xs">(optional)</span></label>
                            <input
                                type="url"
                                value={form.video_url}
                                onChange={e => set("video_url", e.target.value)}
                                placeholder="https://www.youtube.com/watch?v=…"
                                className={inputClass}
                            />
                            {err("video_url") && <span className={errClass}>{err("video_url")}</span>}
                        </div>

                        <div className={`grid gap-4 ${isEdit ? "sm:grid-cols-3" : "sm:grid-cols-1"}`}>
                            {isEdit ? (
                                <div>
                                    <label className={labelClass}>Status</label>
                                    <select
                                        value={form.status}
                                        onChange={e => set("status", e.target.value)}
                                        className={inputClass}
                                    >
                                        <option value="active">Active</option>
                                        <option value="inactive">Inactive</option>
                                    </select>
                                </div>
                            ) : null}

                            {/* featured */}
                            <div>
                                <label className={labelClass}>Featured</label>
                                <label className="flex h-10 cursor-pointer items-center gap-2.5 rounded-br8 border border-cGray200 px-3 dark:border-cDarkCharcoal">
                                    <input
                                        type="checkbox"
                                        checked={Boolean(form.is_featured)}
                                        onChange={e => set("is_featured", e.target.checked)}
                                        className="rounded accent-amber-500"
                                    />
                                    <span className="flex items-center gap-1.5 text-sm text-cGray700 dark:text-cGray300">
                                        <Star size={14} className={form.is_featured ? "fill-amber-400 text-amber-400" : "text-cGray300"} />
                                        Show featured
                                    </span>
                                </label>
                            </div>

                            {isEdit ? (
                                <div>
                                    <label className={labelClass}>Sort order</label>
                                    <input
                                        type="number"
                                        min={0}
                                        value={form.sort_order}
                                        onChange={e => set("sort_order", Number(e.target.value))}
                                        placeholder="0"
                                        className={inputClass}
                                    />
                                </div>
                            ) : null}
                        </div>

                    </div>
                </form>

                <DialogFooter className="border-t border-cGray100 px-6 py-4 dark:border-cDarkCharcoal">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => onClose(false)}
                        disabled={saving}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="submit"
                        form="testimonial-form"
                        disabled={saving}
                        className="gap-2"
                    >
                        {saving
                            ? <><Loader2 size={15} className="animate-spin" />Saving…</>
                            : <><Save size={15} />{isEdit ? "Save Changes" : "Add Testimonial"}</>
                        }
                    </Button>
                </DialogFooter>

            </DialogContent>
        </Dialog>
    );
}
