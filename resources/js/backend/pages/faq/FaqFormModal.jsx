import { ChevronDown, ChevronUp, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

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

import { faqService } from "../../services/faqService";

/* ── shared styles ── */
const inputClass = "common-input-text min-h-10 w-full rounded-br8 border border-cGray200 bg-white px-3 py-2 text-sm leading-5 outline-none transition-all duration-200 focus:border-cPrimary600 dark:border-cDarkCharcoal dark:bg-cDarkView";
const errClass   = "mt-1 block text-xs text-red-600";
const labelClass = "mb-1.5 block text-fs14 font-medium text-cGray700 dark:text-cGray300";

/* ── blank Q&A entry ── */
const blankEntry = () => ({ question: "", answer: "", is_featured: false });

/* ── shared fields defaults ── */
const SHARED_DEFAULTS = {
    status:      "active",
    locale:      "en",
};

/* ── single edit form defaults ── */
const EDIT_DEFAULTS = {
    ...SHARED_DEFAULTS,
    question: "",
    answer: "",
    is_featured: false,
    sort_order: 0,
};

/* ══════════════════════════════════════════════════════════════
   SINGLE Q&A  (edit mode)
══════════════════════════════════════════════════════════════ */
function SingleForm({ form, set, errors }) {
    const err = (name) => errors[name]?.[0] || errors[name] || null;

    return (
        <div className="space-y-5">
            <div>
                <label className={labelClass}>Sort order</label>
                <input type="number" min={0} value={form.sort_order} onChange={e => set("sort_order", Number(e.target.value))} placeholder="0" className={inputClass} />
                <p className="mt-1 text-xs italic text-cTextLightGray">Lower = shown first.</p>
            </div>

            {/* question */}
            <div>
                <label className={labelClass}>Question <span className="text-red-500">*</span></label>
                <input
                    name="question" required data-error="Question is required"
                    value={form.question} onChange={e => set("question", e.target.value)}
                    placeholder="e.g. How long does delivery take?"
                    className={inputClass}
                />
                {err("question") && <span className={errClass}>{err("question")}</span>}
            </div>

            {/* answer */}
            <div>
                <label className={labelClass}>Answer <span className="text-red-500">*</span></label>
                <textarea
                    name="answer" required data-error="Answer is required"
                    rows={5} value={form.answer} onChange={e => set("answer", e.target.value)}
                    placeholder="Provide a clear, helpful answer…"
                    className={inputClass}
                />
                {err("answer") && <span className={errClass}>{err("answer")}</span>}
            </div>

            {/* status */}
            <div>
                <label className={labelClass}>Status</label>
                <div className="flex flex-wrap gap-3">
                    {[["active","Active"],["inactive","Inactive"]].map(([val, label]) => (
                        <label key={val} className="flex cursor-pointer items-center gap-2 rounded-br8 border border-cGray200 px-4 py-2.5 text-sm font-medium text-cGray700 hover:bg-cGray50 dark:border-cDarkCharcoal dark:text-cGray300 dark:hover:bg-cDarkBody">
                            <input type="radio" name="faq_status" value={val} checked={form.status === val} onChange={() => set("status", val)} className="accent-cPrimary600" />
                            {label}
                        </label>
                    ))}
                    <label className="flex cursor-pointer items-center gap-2 rounded-br8 border border-cGray200 px-4 py-2.5 text-sm font-medium text-cGray700 hover:bg-cGray50 dark:border-cDarkCharcoal dark:text-cGray300 dark:hover:bg-cDarkBody">
                        <input
                            type="checkbox"
                            checked={Boolean(form.is_featured)}
                            onChange={e => set("is_featured", e.target.checked)}
                            className="accent-cPrimary600"
                        />
                        Featured
                    </label>
                </div>
            </div>
        </div>
    );
}

/* ══════════════════════════════════════════════════════════════
   MULTI Q&A REPEATER — numbered + collapsible  (create mode)
══════════════════════════════════════════════════════════════ */
function MultiForm({ entries, setEntries, entryErrors }) {
    /* track which entries are open; new entries default to open */
    const [openIndexes, setOpenIndexes] = useState(new Set([0]));

    const toggleOpen = (i) =>
        setOpenIndexes(prev => {
            const next = new Set(prev);
            next.has(i) ? next.delete(i) : next.add(i);
            return next;
        });

    const addEntry = () => {
        const nextIndex = entries.length;
        setEntries(prev => [...prev, blankEntry()]);
        setOpenIndexes(prev => new Set([...prev, nextIndex])); // auto-open new entry
    };

    const removeEntry = (i) => {
        if (entries.length <= 1) return;
        setEntries(prev => prev.filter((_, idx) => idx !== i));
        setOpenIndexes(prev => {
            const next = new Set();
            prev.forEach(idx => { if (idx < i) next.add(idx); else if (idx > i) next.add(idx - 1); });
            return next;
        });
    };

    const setEntry = (i, field, value) =>
        setEntries(prev => prev.map((e, idx) => idx === i ? { ...e, [field]: value } : e));

    return (
        <div className="space-y-5">
            {/* divider */}
            <div className="flex items-center gap-3">
                <div className="flex-1 border-t border-cGray100 dark:border-cDarkCharcoal" />
                <span className="text-xs font-semibold uppercase tracking-wide text-cGray400">Questions & Answers</span>
                <div className="flex-1 border-t border-cGray100 dark:border-cDarkCharcoal" />
            </div>

            {/* accordion entries */}
            <div className="space-y-2">
                {entries.map((entry, i) => {
                    const isOpen    = openIndexes.has(i);
                    const hasError  = entryErrors?.[i]?.question || entryErrors?.[i]?.answer;
                    const preview   = entry.question.trim() || `Q&A ${i + 1} — click to expand`;

                    return (
                        <div
                            key={i}
                            className={`overflow-hidden rounded-br8 border transition-colors ${hasError
                                ? "border-red-300 dark:border-red-800"
                                : isOpen
                                    ? "border-cPrimary300 dark:border-cPrimary700"
                                    : "border-cGray200 dark:border-cDarkCharcoal"
                            }`}
                        >
                            {/* ── accordion header (always visible) ── */}
                            <div
                                className={`flex cursor-pointer select-none items-center gap-3 px-4 py-3 transition-colors ${isOpen
                                    ? "bg-cPrimary50 dark:bg-cPrimary900/20"
                                    : "bg-white hover:bg-cGray50 dark:bg-cDarkView dark:hover:bg-cDarkBody"
                                }`}
                                onClick={() => toggleOpen(i)}
                            >
                                {/* number badge */}
                                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${isOpen
                                    ? "bg-cPrimary600 text-white"
                                    : "bg-cGray200 text-cGray600 dark:bg-cDarkCharcoal dark:text-cGray400"
                                }`}>
                                    {i + 1}
                                </span>

                                {/* question preview */}
                                <span className={`min-w-0 flex-1 truncate text-sm ${entry.question.trim()
                                    ? "font-medium text-cGray800 dark:text-cGray100"
                                    : "italic text-cTextLightGray"
                                }`}>
                                    {preview}
                                </span>

                                {/* error dot */}
                                {hasError && !isOpen && (
                                    <span className="h-2 w-2 shrink-0 rounded-full bg-red-500" title="This entry has errors" />
                                )}

                                {/* remove button */}
                                {entries.length > 1 && (
                                    <button
                                        type="button"
                                        onClick={e => { e.stopPropagation(); removeEntry(i); }}
                                        title="Remove this Q&A"
                                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-cGray400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/20"
                                    >
                                        <Trash2 size={13} />
                                    </button>
                                )}

                                {/* chevron */}
                                <span className="shrink-0 text-cGray400">
                                    {isOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                                </span>
                            </div>

                            {/* ── accordion body (collapsible) ── */}
                            {isOpen && (
                                <div className="border-t border-cGray100 bg-cGray50 p-4 dark:border-cDarkCharcoal dark:bg-cDarkBody">
                                    {/* question */}
                                    <div className="mb-3">
                                        <label className={labelClass}>
                                            Question <span className="text-red-500">*</span>
                                        </label>
                                        <input
                                            value={entry.question}
                                            onChange={e => setEntry(i, "question", e.target.value)}
                                            placeholder="Enter your question here…"
                                            className={inputClass}
                                            autoFocus={entry.question === "" && entries.length > 1}
                                        />
                                        {entryErrors?.[i]?.question && (
                                            <span className={errClass}>{entryErrors[i].question}</span>
                                        )}
                                    </div>

                                    {/* answer */}
                                    <div>
                                        <label className={labelClass}>
                                            Answer <span className="text-red-500">*</span>
                                        </label>
                                        <textarea
                                            rows={3}
                                            value={entry.answer}
                                            onChange={e => setEntry(i, "answer", e.target.value)}
                                            placeholder="Provide a clear, helpful answer…"
                                            className={inputClass}
                                        />
                                        {entryErrors?.[i]?.answer && (
                                            <span className={errClass}>{entryErrors[i].answer}</span>
                                        )}
                                    </div>

                                    <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm font-medium text-cGray700 dark:text-cGray300">
                                        <input
                                            type="checkbox"
                                            checked={Boolean(entry.is_featured)}
                                            onChange={e => setEntry(i, "is_featured", e.target.checked)}
                                            className="accent-cPrimary600"
                                        />
                                        Featured FAQ
                                    </label>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            {/* add more button */}
            <button
                type="button"
                onClick={addEntry}
                className="flex w-full items-center justify-center gap-2 rounded-br8 border border-dashed border-cPrimary300 py-2.5 text-sm font-semibold text-cPrimary600 transition-colors hover:border-cPrimary400 hover:bg-cPrimary50 dark:border-cPrimary700 dark:hover:bg-cPrimary900/10"
            >
                <Plus size={15} />
                Add another Q&amp;A
            </button>
        </div>
    );
}

/* ══════════════════════════════════════════════════════════════
   MAIN MODAL
══════════════════════════════════════════════════════════════ */
export default function FaqFormModal({ open, faq, onClose }) {
    const isEdit  = Boolean(faq?.id);
    const formRef = useRef(null);

    /* edit mode state */
    const [form,    setForm]    = useState({ ...EDIT_DEFAULTS });

    /* create mode state */
    const [shared,   setShared]  = useState({ ...SHARED_DEFAULTS });
    const [entries,  setEntries] = useState([blankEntry()]);
    const [entryErrors, setEntryErrors] = useState([]);

    const [saving,     setSaving]     = useState(false);

    const { errors, setErrors, validateAllInputs, clearErrors } = useValidatorHook(formRef, [open]);

    /* reset on open */
    useEffect(() => {
        if (!open) return;
        clearErrors?.();
        setEntryErrors([]);
        if (isEdit) {
            setForm({ ...EDIT_DEFAULTS, ...faq });
        } else {
            setShared({ ...SHARED_DEFAULTS });
            setEntries([blankEntry()]);
        }
    }, [open, faq]); // eslint-disable-line

    const setField = (name, value) => setForm(prev => ({ ...prev, [name]: value }));

    /* ── validate multi entries ── */
    const validateEntries = () => {
        const errs = entries.map(e => ({
            question: e.question.trim() ? "" : "Question is required",
            answer:   e.answer.trim()   ? "" : "Answer is required",
        }));
        setEntryErrors(errs);
        return errs.every(e => !e.question && !e.answer);
    };

    /* ── submit ── */
    const handleSubmit = async (e) => {
        e.preventDefault();

        if (isEdit) {
            /* single edit */
            if (Object.keys(validateAllInputs()).length > 0) {
                toastNotify.error("Please fix the highlighted fields.");
                return;
            }
            setSaving(true);
            try {
                const res = await faqService.update(faq.id, form);
                toastNotify.success(res.data?.message || "FAQ updated successfully.");
                onClose(true);
            } catch (err) {
                if (err.response?.status === 422) setErrors(err.response.data.errors || {});
                toastNotify.error(err.response?.data?.message || "Failed to save FAQ.");
            } finally {
                setSaving(false);
            }
        } else {
            /* multi create */
            if (!validateEntries()) {
                toastNotify.error("Please fill in all questions and answers.");
                return;
            }
            setSaving(true);
            try {
                const payloads = entries.map((entry) => ({
                    ...shared,
                    question: entry.question.trim(),
                    answer:   entry.answer.trim(),
                    is_featured: Boolean(entry.is_featured),
                }));

                const results = await Promise.allSettled(
                    payloads.map(p => faqService.create(p))
                );

                const failed    = results.filter(r => r.status === "rejected").length;
                const succeeded = results.length - failed;

                if (succeeded > 0) {
                    toastNotify.success(
                        failed === 0
                            ? `${succeeded} FAQ${succeeded > 1 ? "s" : ""} created successfully.`
                            : `${succeeded} created, ${failed} failed.`
                    );
                    onClose(true);
                } else {
                    toastNotify.error("All FAQs failed to save. Please try again.");
                }
            } catch {
                toastNotify.error("An unexpected error occurred.");
            } finally {
                setSaving(false);
            }
        }
    };

    const totalEntries = isEdit ? 1 : entries.length;

    return (
        <Dialog open={open} onOpenChange={(v) => { if (!v && !saving) onClose(false); }}>
            <DialogContent className="max-w-2xl gap-0 p-0">

                {/* header */}
                <DialogHeader className="border-b border-cGray100 px-6 py-4 dark:border-cDarkCharcoal">
                    <div className="flex items-center justify-between">
                        <DialogTitle className="text-base font-semibold">
                            {isEdit ? "Edit FAQ" : "Add FAQs"}
                        </DialogTitle>
                        {!isEdit && (
                            <span className="rounded-full bg-cPrimary50 px-3 py-0.5 text-xs font-bold text-cPrimary700 dark:bg-cPrimary900/20 dark:text-cPrimary300">
                                {totalEntries} Q&amp;A{totalEntries !== 1 ? "s" : ""}
                            </span>
                        )}
                    </div>
                    {!isEdit && (
                        <p className="mt-0.5 text-xs text-cTextLightGray">
                            Fill in shared settings, then add as many Q&amp;A pairs as needed before saving.
                        </p>
                    )}
                </DialogHeader>

                {/* scrollable body */}
                <form
                    ref={formRef}
                    id="faq-form"
                    onSubmit={handleSubmit}
                    noValidate
                    className="max-h-[70vh] overflow-y-auto px-6 py-5"
                >
                    {isEdit ? (
                        <SingleForm
                            form={form}
                            set={setField}
                            errors={errors}
                        />
                    ) : (
                        <MultiForm
                            entries={entries}
                            setEntries={setEntries}
                            entryErrors={entryErrors}
                        />
                    )}
                </form>

                {/* footer */}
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
                        form="faq-form"
                        disabled={saving}
                        className="gap-2"
                    >
                        {saving
                            ? <><Loader2 size={15} className="animate-spin" />Saving…</>
                            : isEdit
                                ? <><Save size={15} />Save Changes</>
                                : <><Save size={15} />Save {totalEntries} FAQ{totalEntries !== 1 ? "s" : ""}</>
                        }
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
