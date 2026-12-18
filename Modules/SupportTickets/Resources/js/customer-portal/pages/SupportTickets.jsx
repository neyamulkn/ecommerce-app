import { AlertCircle, ChevronLeft, ChevronRight, LifeBuoy, Plus, Search, Send, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { formatDate } from "@/frontend/utils/frontendDateTimeFormat";

import AttachmentPicker, { validateAttachments } from "../components/AttachmentPicker";

import {
    supportTicketError,
    supportTicketPortalService,
} from "../services/supportTicketPortalService";

const emptyForm = { subject: "", description: "", category_id: "", priority: "" };
const statuses = ["", "open", "in_progress", "awaiting_response", "pending", "resolved", "closed"];

export default function SupportTickets() {
    const navigate = useNavigate();
    const [tickets, setTickets] = useState([]);
    const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
    const [options, setOptions] = useState({ categories: [], priorities: [], default_priority: "medium" });
    const [filters, setFilters] = useState({ search: "", status: "", page: 1, per_page: 10 });
    const [draftSearch, setDraftSearch] = useState("");
    const [form, setForm] = useState(emptyForm);
    const [files, setFiles] = useState([]);
    const [validationErrors, setValidationErrors] = useState({});
    const [formOpen, setFormOpen] = useState(false);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [formError, setFormError] = useState("");

    const loadTickets = async (nextFilters = filters) => {
        setLoading(true);
        setError("");
        try {
            const data = await supportTicketPortalService.list(nextFilters);
            setTickets(data.items || []);
            setMeta(data.meta || {});
        } catch (requestError) {
            setError(supportTicketError(requestError, "Unable to load your support tickets."));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        supportTicketPortalService
            .formOptions()
            .then((data) => {
                setOptions(data);
                setForm((current) => ({
                    ...current,
                    priority: current.priority || data.default_priority || "medium",
                }));
            })
            .catch(() => setFormError("Ticket options could not be loaded."));
        loadTickets();
    }, []);

    const applyFilters = (event) => {
        event.preventDefault();
        const next = { ...filters, search: draftSearch.trim(), page: 1 };
        setFilters(next);
        loadTickets(next);
    };

    const setPage = (page) => {
        const next = { ...filters, page };
        setFilters(next);
        loadTickets(next);
    };

    const setStatus = (status) => {
        const next = { ...filters, status, page: 1 };
        setFilters(next);
        loadTickets(next);
    };

    const createTicket = async (event) => {
        event.preventDefault();
        const subject = form.subject.trim();
        const description = form.description.trim();
        const priority = form.priority || options.default_priority;
        const nextErrors = {};
        if (subject.length < 5) nextErrors.subject = "Subject must contain at least 5 characters.";
        if (subject.length > 255) nextErrors.subject = "Subject must not exceed 255 characters.";
        if (description.length < 10) nextErrors.description = "Details must contain at least 10 characters.";
        if (description.length > 10000) nextErrors.description = "Details must not exceed 10,000 characters.";
        if (!(options.priorities || []).includes(priority)) nextErrors.priority = "Select a valid priority.";
        if (form.category_id && !options.categories.some((category) => String(category.id) === String(form.category_id))) nextErrors.category_id = "Select a valid category.";
        const attachmentError = validateAttachments(files, options.attachment_limits);
        if (attachmentError) nextErrors.attachments = attachmentError;
        setValidationErrors(nextErrors);
        if (Object.keys(nextErrors).length) {
            setFormError("Please correct the highlighted fields before submitting.");
            return;
        }

        setSaving(true);
        setFormError("");
        try {
            const response = await supportTicketPortalService.create({
                subject,
                description,
                category_id: form.category_id || null,
                priority,
            }, files);
            navigate(`/account/support-tickets/${response.data.id}`);
        } catch (requestError) {
            setFormError(supportTicketError(requestError, "Unable to create the ticket."));
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="space-y-6">
            <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                <div>
                    <h2 className="text-lg font-bold text-slate-900">How can we help?</h2>
                    <p className="mt-1 text-sm text-slate-500">Create a request and continue the conversation from one place.</p>
                </div>
                <button
                    type="button"
                    title="Create a support ticket"
                    onClick={() => setFormOpen(true)}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700"
                >
                    <Plus size={18} /> New ticket
                </button>
            </section>

            {formOpen ? (
                <section className="rounded-2xl border border-blue-200 bg-white p-5 shadow-sm sm:p-6">
                    <div className="flex items-start justify-between gap-4">
                        <div>
                            <h3 className="text-lg font-bold text-slate-900">New support ticket</h3>
                            <p className="mt-1 text-sm text-slate-500">Share the issue clearly so the right staff can respond quickly.</p>
                        </div>
                        <button type="button" title="Close form" onClick={() => setFormOpen(false)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={18} /></button>
                    </div>
                    <form onSubmit={createTicket} className="mt-5 grid gap-4 sm:grid-cols-2">
                        <Field label="Subject" required error={validationErrors.subject} className="sm:col-span-2">
                            <input required minLength={5} maxLength={255} value={form.subject} onChange={(event) => setForm({ ...form, subject: event.target.value })} placeholder="Briefly describe the issue" className={inputClass} />
                        </Field>
                        <Field label="Category" error={validationErrors.category_id}>
                            <select value={form.category_id} onChange={(event) => setForm({ ...form, category_id: event.target.value })} className={inputClass}>
                                <option value="">General support</option>
                                {options.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                            </select>
                        </Field>
                        <Field label="Priority" error={validationErrors.priority}>
                            <select value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value })} className={inputClass}>
                                {(options.priorities || []).map((priority) => <option key={priority} value={priority}>{labelize(priority)}</option>)}
                            </select>
                        </Field>
                        <Field label="Details" required error={validationErrors.description} className="sm:col-span-2">
                            <textarea required minLength={10} rows={5} maxLength={10000} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="What happened, what did you expect, and any useful reference number" className={`${inputClass} resize-y`} />
                        </Field>
                        <div className="sm:col-span-2">
                            <AttachmentPicker
                                files={files}
                                limits={options.attachment_limits}
                                onChange={setFiles}
                                onError={(message) => setValidationErrors((current) => ({ ...current, attachments: message }))}
                            />
                            {validationErrors.attachments ? <p className="mt-2 text-sm font-medium text-rose-600">{validationErrors.attachments}</p> : null}
                        </div>
                        {formError ? <p className="sm:col-span-2 text-sm font-medium text-rose-600">{formError}</p> : null}
                        <div className="flex justify-end gap-2 sm:col-span-2">
                            <button type="button" onClick={() => setFormOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50">Cancel</button>
                            <button disabled={saving} type="submit" className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60"><Send size={17} /> {saving ? "Creating..." : "Create ticket"}</button>
                        </div>
                    </form>
                </section>
            ) : null}

            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="border-b border-slate-200 p-4 sm:p-5">
                    <form onSubmit={applyFilters} className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                        <div className="relative w-full lg:max-w-md">
                            <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input value={draftSearch} onChange={(event) => setDraftSearch(event.target.value)} placeholder="Search ticket number or subject" className={`${inputClass} pl-10`} />
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <select title="Filter tickets by status" value={filters.status} onChange={(event) => setStatus(event.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 outline-none focus:border-blue-500">
                                {statuses.map((status) => <option key={status || "all"} value={status}>{status ? labelize(status) : "All statuses"}</option>)}
                            </select>
                            <button type="submit" className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50">Search</button>
                        </div>
                    </form>
                </div>

                {loading ? <TicketSkeleton /> : error ? <EmptyState icon={AlertCircle} title="Tickets unavailable" text={error} /> : tickets.length === 0 ? <EmptyState icon={LifeBuoy} title="No support tickets yet" text="Create your first ticket whenever you need help." /> : (
                    <div className="divide-y divide-slate-100">
                        {tickets.map((ticket) => (
                            <Link key={ticket.id} to={`/account/support-tickets/${ticket.id}`} className="block p-4 transition hover:bg-slate-50 sm:p-5">
                                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                    <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-2"><span className="text-xs font-bold text-blue-700">{ticket.ticket_number}</span><Badge value={ticket.status} /><Priority value={ticket.priority} /></div>
                                        <h3 className="mt-2 truncate font-bold text-slate-900">{ticket.subject}</h3>
                                        <p className="mt-1 text-sm text-slate-500">{ticket.category?.name || "General support"} · {ticket.replies_count || 0} replies</p>
                                    </div>
                                    <div className="flex shrink-0 items-center gap-2 text-sm text-slate-400"><span>{formatDate(ticket.updated_at)}</span><ChevronRight size={18} /></div>
                                </div>
                            </Link>
                        ))}
                    </div>
                )}

                {!loading && meta.last_page > 1 ? (
                    <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-sm text-slate-500 sm:px-5">
                        <span>{meta.total} tickets</span>
                        <div className="flex items-center gap-2">
                            <button type="button" title="Previous page" disabled={meta.current_page <= 1} onClick={() => setPage(meta.current_page - 1)} className="rounded-lg border p-2 disabled:opacity-40"><ChevronLeft size={17} /></button>
                            <span>Page {meta.current_page} of {meta.last_page}</span>
                            <button type="button" title="Next page" disabled={meta.current_page >= meta.last_page} onClick={() => setPage(meta.current_page + 1)} className="rounded-lg border p-2 disabled:opacity-40"><ChevronRight size={17} /></button>
                        </div>
                    </div>
                ) : null}
            </section>
        </div>
    );
}

const inputClass = "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
const labelize = (value) => String(value || "").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

function Field({ label, required, error, className = "", children }) { return <label className={className}><span className="mb-1.5 block text-sm font-semibold text-slate-700">{label}{required ? <span className="text-rose-500"> *</span> : null}</span>{children}{error ? <span className="mt-1.5 block text-sm font-medium text-rose-600">{error}</span> : null}</label>; }
function Badge({ value }) { const colors = { open: "bg-blue-50 text-blue-700", in_progress: "bg-violet-50 text-violet-700", awaiting_response: "bg-amber-50 text-amber-700", pending: "bg-orange-50 text-orange-700", resolved: "bg-emerald-50 text-emerald-700", closed: "bg-slate-100 text-slate-600" }; return <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${colors[value] || colors.closed}`}>{labelize(value)}</span>; }
function Priority({ value }) { const colors = { urgent: "text-rose-700", high: "text-orange-700", medium: "text-amber-700", low: "text-slate-500" }; return <span className={`text-xs font-bold ${colors[value] || colors.low}`}>{labelize(value)} priority</span>; }
function EmptyState({ icon: Icon, title, text }) { return <div className="grid min-h-64 place-items-center p-8 text-center"><div><span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-500"><Icon size={23} /></span><h3 className="mt-3 font-bold text-slate-900">{title}</h3><p className="mt-1 max-w-md text-sm text-slate-500">{text}</p></div></div>; }
function TicketSkeleton() { return <div className="space-y-1 p-4">{[1, 2, 3].map((item) => <div key={item} className="h-24 animate-pulse rounded-xl bg-slate-100" />)}</div>; }
