import { Check, ShieldAlert, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import BulkActions from "@backend/components/bulk-actions/BulkActions";
import DataTable, { DataTableCell, DataTableRow } from "@backend/components/table/DataTable";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import useBulkSelection from "@backend/hooks/useBulkSelection";
import useCan from "@backend/hooks/useCan";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { blogService, unwrap } from "@backend/services/blogService";
import { toastNotify } from "@backend/utils/toast";

import { BlogHeader, EmptyState, StatusBadge } from "./BlogUi";
import { formatDate } from "@backend/utils/adminDateTimeFormat";

const initialFilters = { search: "", status: "pending", per_page: 20 };
const queues = [
    { key: "pending", label: "Pending", tone: "border-amber-200 bg-amber-50 text-amber-700" },
    { key: "approved", label: "Approved", tone: "border-emerald-200 bg-emerald-50 text-emerald-700" },
    { key: "spam", label: "Spam", tone: "border-rose-200 bg-rose-50 text-rose-700" },
    { key: "rejected", label: "Rejected", tone: "border-slate-200 bg-slate-50 text-slate-600" },
];

export default function BlogComments() {
    const can = useCan();
    const canModerate = can("blog-comments-moderate");
    const canDelete = can("blog-comments-delete");
    const confirm = useConfirmAlertModalHook();
    const [filters, setFilters] = useState(initialFilters);
    const [applied, setApplied] = useState(initialFilters);
    const [items, setItems] = useState([]);
    const [stats, setStats] = useState({});
    const [meta, setMeta] = useState({});
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const selection = useBulkSelection(items);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const [commentsResponse, statsResponse] = await Promise.all([
                blogService.comments({ ...applied, page }),
                blogService.commentStats(),
            ]);
            const result = unwrap(commentsResponse);
            setItems(result.items || []);
            setMeta(result.meta || {});
            setStats(unwrap(statsResponse));
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to load comments.");
        } finally {
            setLoading(false);
        }
    }, [applied, page]);

    useEffect(() => { load(); }, [load]);

    const selectQueue = (status) => {
        const next = { ...filters, status };
        setFilters(next);
        setApplied(next);
        setPage(1);
    };

    const moderate = async (item, status) => {
        try {
            await blogService.moderateComment(item.id, status);
            toastNotify.success(`Comment marked ${status}.`);
            await load();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Moderation failed.");
        }
    };

    const remove = async (item) => {
        const ok = await confirm.configAlertModal({
            title: "Delete comment?",
            message: "This permanently removes the comment and any replies below it.",
            type: "danger",
            confirmText: "Delete",
            cancelText: "Cancel",
        });
        if (!ok) return;

        try {
            await blogService.deleteComment(item.id);
            toastNotify.success("Comment deleted.");
            await load();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Delete failed.");
        } finally {
            confirm.handleAlertClose();
        }
    };

    const runBulkAction = async ({ action, selectedIds, values }) => {
        try {
            const response = await blogService.bulkCommentAction(action.key, selectedIds, values);
            toastNotify.success(response.data?.message || `${selectedIds.length} comments updated.`);
            await load();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Bulk comment action failed.");
            throw error;
        }
    };

    const bulkActions = [
        canModerate ? {
            key: "moderate",
            label: "Change status",
            icon: Check,
            dialogTitle: "Moderate selected comments",
            confirm: (count) => `Choose the moderation result for ${count} selected comments.`,
            confirmLabel: "Update comments",
            fields: [{
                name: "status",
                label: "Moderation status",
                type: "select",
                required: true,
                options: [
                    { value: "approved", label: "Approved" },
                    { value: "rejected", label: "Rejected" },
                    { value: "spam", label: "Spam" },
                ],
            }],
            handler: runBulkAction,
        } : null,
        canDelete ? {
            key: "delete",
            label: "Delete",
            icon: Trash2,
            variant: "danger",
            dialogTitle: "Delete selected comments?",
            confirm: (count) => `Permanently delete ${count} selected comments and their replies?`,
            confirmLabel: "Delete comments",
            handler: runBulkAction,
        } : null,
    ].filter(Boolean);

    return <div className="space-y-5">
        <BlogHeader title="Comment moderation" subtitle="Review new discussions, understand reply context, and keep published conversations useful." />

        <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
            <button type="button" onClick={() => selectQueue("")} className={`rounded-2xl border p-4 text-left transition ${!applied.status ? "border-indigo-300 bg-indigo-50 ring-2 ring-indigo-100" : "border-slate-200 bg-white hover:border-indigo-200"}`}><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">All comments</p><p className="mt-2 text-2xl font-bold text-slate-900">{stats.total || 0}</p></button>
            {queues.map((queue) => <button key={queue.key} type="button" onClick={() => selectQueue(queue.key)} className={`rounded-2xl border p-4 text-left transition ${applied.status === queue.key ? `${queue.tone} ring-2 ring-current/10` : "border-slate-200 bg-white hover:border-indigo-200"}`}><p className="text-xs font-semibold uppercase tracking-wide opacity-75">{queue.label}</p><p className="mt-2 text-2xl font-bold">{stats[queue.key] || 0}</p></button>)}
        </div>

        <div className="relative z-20"><DataTableFilters variant="dropdown" title="Comment List" fields={[
            { name: "search", type: "search", placeholder: "Search commenter, email, or text...", showInToolbar: true },
            { name: "status", type: "select", label: "Queue", placeholder: "All comments", options: queues.map(({ key, label }) => ({ value: key, label })) },
        ]} filters={filters} setFilters={setFilters} onSearch={(next = filters) => { setApplied(next); setPage(1); selection.clearSelection(); }} onReset={() => { const next = { search: "", status: "", per_page: 20 }; setFilters(next); setApplied(next); setPage(1); selection.clearSelection(); }} manual={false} />
        <BulkActions actions={bulkActions} selectedIds={selection.selectedIds} onClear={selection.clearSelection} onCompleted={selection.clearSelection} entityName="comment" entityNamePlural="comments" floating /></div>

        <DataTable className="rounded-t-2xl" columns={[{ label: "Commenter", width: "190px" }, { label: "Comment", width: "390px" }, { label: "Story", width: "230px" }, { label: "Status", width: "100px" }, { label: "Received", width: "130px" }, { label: "Actions", width: "150px", className: "text-center" }]} data={items} loading={loading} selection={{ ...selection, disabled: loading, entityName: "comment" }} notFoundMessage={<EmptyState title="Queue is clear" message="No comments match this moderation view." />} renderRow={item => <DataTableRow key={item.id}>
            <DataTableCell><div className="flex items-center gap-2.5"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-bold text-indigo-700">{item.name?.slice(0, 1)?.toUpperCase()}</span><div className="min-w-0"><p className="truncate font-semibold text-slate-900">{item.name}</p><p className="truncate text-xs text-slate-400">{item.email}</p></div></div></DataTableCell>
            <DataTableCell>{item.parent ? <div className="mb-2 rounded-lg border-l-2 border-indigo-300 bg-slate-50 px-2.5 py-1.5"><p className="text-[11px] font-semibold text-indigo-600">Reply to {item.parent.name}</p><p className="line-clamp-1 text-xs text-slate-400">{item.parent.content}</p></div> : null}<p className="line-clamp-3 text-sm leading-6 text-slate-600" title={item.content}>{item.content}</p></DataTableCell>
            <DataTableCell>{item.post ? <a href={`/blog/${item.post.slug}`} target="_blank" rel="noreferrer" className="line-clamp-2 text-sm font-medium text-slate-700 hover:text-indigo-600">{item.post.title}</a> : <span className="text-sm text-slate-400">Deleted post</span>}</DataTableCell>
            <DataTableCell><StatusBadge value={item.status} /></DataTableCell>
            <DataTableCell className="text-sm text-slate-500">{formatDate(item.created_at)}</DataTableCell>
            <DataTableCell><div className="flex justify-center gap-1">{canModerate && item.status !== "approved" ? <button title="Approve" onClick={() => moderate(item, "approved")} className="rounded-lg p-2 text-emerald-600 hover:bg-emerald-50"><Check size={16} /></button> : null}{canModerate && item.status !== "rejected" ? <button title="Reject" onClick={() => moderate(item, "rejected")} className="rounded-lg p-2 text-amber-600 hover:bg-amber-50"><X size={16} /></button> : null}{canModerate && item.status !== "spam" ? <button title="Mark as spam" onClick={() => moderate(item, "spam")} className="rounded-lg p-2 text-rose-600 hover:bg-rose-50"><ShieldAlert size={16} /></button> : null}{canDelete ? <button title="Delete comment" onClick={() => remove(item)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><Trash2 size={16} /></button> : null}{!canModerate && !canDelete ? <span className="text-slate-400">—</span> : null}</div></DataTableCell>
        </DataTableRow>} />
        <DataTablePagination meta={meta} page={page} setPage={setPage} loading={loading} perPage={filters.per_page} onPerPageChange={value => { const next = { ...filters, per_page: Number(value) }; setFilters(next); setApplied(next); setPage(1); }} className="-mt-5 rounded-b-2xl border border-t-0 bg-white" />
        <ConfirmAlertModal alertModalContent={confirm.alertModalContent} handleAlertConfirm={confirm.handleAlertConfirm} handleAlertClose={confirm.handleAlertClose} />
    </div>;
}
