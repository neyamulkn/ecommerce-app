import { Archive, CalendarClock, ExternalLink, Eye, FileText, MessageSquare, Newspaper, Pencil, RotateCcw, Star, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import BulkActions from "@backend/components/bulk-actions/BulkActions";
import DataTable, { DataTableCell, DataTableRow } from "@backend/components/table/DataTable";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import useBulkSelection from "@backend/hooks/useBulkSelection";
import useCan from "@backend/hooks/useCan";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { blogService, unwrap } from "@backend/services/blogService";
import { toastNotify } from "@backend/utils/toast";

import { BlogHeader, EmptyState, Metric, StatusBadge } from "./BlogUi";
import { formatDate } from "@backend/utils/adminDateTimeFormat";

const initialFilters = { search: "", status: "", category_id: "", trashed: "", sort: "latest", per_page: 15 };

export default function AllBlogs() {
    const navigate = useNavigate();
    const can = useCan();
    const confirm = useConfirmAlertModalHook();
    const [posts, setPosts] = useState([]);
    const [meta, setMeta] = useState({});
    const [stats, setStats] = useState({});
    const [options, setOptions] = useState({ categories: [] });
    const [filters, setFilters] = useState(initialFilters);
    const [applied, setApplied] = useState(initialFilters);
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const canCreate = can("add-new-blog");
    const canEdit = can("blog-posts-edit") || canCreate;
    const canBulkEdit = can("blog-posts-edit");
    const canDelete = can("blog-posts-delete");
    const selection = useBulkSelection(posts);
    const selectedRows = useMemo(
        () => posts.filter((post) => selection.selectedIds.includes(post.id)),
        [posts, selection.selectedIds]
    );

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const [postsResponse, statsResponse, optionsResponse] = await Promise.all([
                blogService.posts({ ...applied, page }),
                blogService.stats(),
                blogService.options(),
            ]);
            const result = unwrap(postsResponse);
            setPosts(result.items || []);
            setMeta(result.meta || {});
            setStats(unwrap(statsResponse));
            setOptions(unwrap(optionsResponse));
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to load blog posts.");
        } finally {
            setLoading(false);
        }
    }, [applied, page]);

    useEffect(() => { load(); }, [load]);

    const remove = async (post, permanent = false) => {
        const ok = await confirm.configAlertModal({
            title: permanent ? "Permanently delete post?" : "Move post to trash?",
            message: permanent
                ? `“${post.title}” and its comments will be permanently deleted. This cannot be undone.`
                : `“${post.title}” can be restored later from Trash.`,
            type: "danger",
            confirmText: permanent ? "Delete permanently" : "Move to trash",
            cancelText: "Cancel",
        });
        if (!ok) return;

        try {
            if (permanent) await blogService.forceDeletePost(post.id);
            else await blogService.deletePost(post.id);
            toastNotify.success(permanent ? "Post permanently deleted." : "Post moved to trash.");
            await load();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to delete post.");
        } finally {
            confirm.handleAlertClose();
        }
    };

    const restore = async (post) => {
        try {
            await blogService.restorePost(post.id);
            toastNotify.success("Post restored.");
            await load();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to restore post.");
        }
    };

    const runBulkAction = async ({ action, selectedIds }) => {
        try {
            const response = await blogService.bulkPostAction(action.key, selectedIds);
            toastNotify.success(response.data?.message || `${selectedIds.length} posts updated.`);
            await load();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Bulk post action failed.");
            throw error;
        }
    };

    const bulkActions = [
        canBulkEdit ? { key: "archive", label: "Archive", icon: Archive, visible: ({ selectedRows: selected }) => selected.every((post) => !post.deleted_at), confirm: (count) => `Archive ${count} selected posts? They will remain available in the admin list.`, confirmLabel: "Archive posts", handler: runBulkAction } : null,
        canDelete ? { key: "trash", label: "Move to trash", icon: Trash2, variant: "danger", visible: ({ selectedRows: selected }) => selected.every((post) => !post.deleted_at), dialogTitle: "Move selected posts to trash?", confirm: (count) => `Move ${count} selected posts to trash? They can be restored later.`, confirmLabel: "Move to trash", handler: runBulkAction } : null,
        canDelete ? { key: "restore", label: "Restore", icon: RotateCcw, visible: ({ selectedRows: selected }) => selected.every((post) => post.deleted_at), confirm: (count) => `Restore ${count} selected posts?`, confirmLabel: "Restore posts", handler: runBulkAction } : null,
        canDelete ? { key: "force_delete", label: "Delete permanently", icon: Trash2, variant: "danger", visible: ({ selectedRows: selected }) => selected.every((post) => post.deleted_at), dialogTitle: "Permanently delete selected posts?", confirm: (count) => `Permanently delete ${count} selected posts and their stored images? This cannot be undone.`, confirmLabel: "Delete permanently", handler: runBulkAction } : null,
    ].filter(Boolean);

    return <div className="space-y-5">
        <BlogHeader title="Blog List" subtitle="Plan, write, review, schedule, and measure every story from one publishing workspace." action={canCreate ? "Create post" : null} onAction={() => navigate("/admin/add-new-blog")} />
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-5">
            <Metric icon={Newspaper} label="Published" value={stats.published} note={`${stats.total || 0} active posts`} />
            <Metric icon={FileText} label="Drafts" value={stats.draft} note={`${stats.trash || 0} in trash`} tone="bg-slate-100 text-slate-700" />
            <Metric icon={CalendarClock} label="Scheduled" value={stats.scheduled} tone="bg-sky-50 text-sky-700" />
            <Metric icon={Eye} label="Lifetime views" value={(stats.views || 0).toLocaleString()} tone="bg-violet-50 text-violet-700" />
            <Metric icon={MessageSquare} label="Needs moderation" value={stats.pending_comments} tone="bg-amber-50 text-amber-700" />
        </div>
        <div className="relative z-20"><DataTableFilters variant="dropdown" title="Blog List" fields={[
            { name: "search", type: "search", placeholder: "Search title, summary, or keyword...", showInToolbar: true },
            { name: "status", type: "select", label: "Workflow", placeholder: "All statuses", options: ["draft", "review", "scheduled", "published", "archived"].map(value => ({ value, label: value[0].toUpperCase() + value.slice(1) })) },
            { name: "category_id", type: "select", label: "Category", placeholder: "All categories", options: (options.categories || []).map(item => ({ value: String(item.id), label: item.name })) },
            { name: "trashed", type: "select", label: "Location", placeholder: "Active posts", options: [{ value: "1", label: "Trash" }] },
            { name: "sort", type: "select", label: "Sort", options: [{ value: "latest", label: "Newest" }, { value: "oldest", label: "Oldest" }, { value: "title", label: "Title" }, { value: "popular", label: "Most viewed" }] },
        ]} filters={filters} setFilters={setFilters} onSearch={(next = filters) => { setApplied(next); setPage(1); selection.clearSelection(); }} onReset={() => { setFilters(initialFilters); setApplied(initialFilters); setPage(1); selection.clearSelection(); }} debounceMs={400} manual={false} />
        <BulkActions actions={bulkActions} selectedIds={selection.selectedIds} selectionContext={{ selectedRows }} onClear={selection.clearSelection} onCompleted={selection.clearSelection} entityName="post" entityNamePlural="posts" floating /></div>
        <DataTable className="rounded-t-2xl" columns={[{ label: "Story", width: "380px" }, { label: "Category", width: "160px" }, { label: "Workflow", width: "120px" }, { label: "Performance", width: "150px" }, { label: "Updated", width: "140px" }, { label: "Actions", width: "140px", className: "text-center" }]} data={posts} loading={loading} selection={{ ...selection, disabled: loading, entityName: "post" }}
            notFoundMessage={<EmptyState title={applied.trashed ? "Trash is empty" : "No stories found"} message={applied.trashed ? "Deleted posts will appear here and can be restored." : "Try another filter or begin your first article."} />}
            renderRow={(post) => <DataTableRow key={post.id}>
                <DataTableCell><div className="flex items-center gap-3"><div className="h-14 w-20 shrink-0 overflow-hidden rounded-xl bg-slate-100">{post.featured_image_url ? <img src={post.featured_image_url} alt={post.title || ""} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-slate-300"><Newspaper size={20} /></div>}</div><div className="min-w-0"><div className="flex items-center gap-1.5"><p className="truncate font-semibold text-slate-900 dark:text-white" title={post.title}>{post.title}</p>{post.is_featured && <Star size={14} className="fill-amber-400 text-amber-400" />}</div><p className="mt-1 text-xs text-slate-500">{post.author?.name || "Unknown author"} · {post.reading_time} min read</p></div></div></DataTableCell>
                <DataTableCell>{post.category ? <span className="rounded-full px-2.5 py-1 text-xs font-semibold" style={{ backgroundColor: `${post.category.color}18`, color: post.category.color }}>{post.category.name}</span> : <span className="text-slate-400">Uncategorized</span>}</DataTableCell>
                <DataTableCell><div className="space-y-1"><StatusBadge value={post.status} />{post.deleted_at ? <p className="text-[11px] font-semibold text-rose-500">In trash</p> : null}</div></DataTableCell>
                <DataTableCell><p className="text-sm font-medium text-slate-700">{Number(post.view_count || 0).toLocaleString()} views</p><p className="text-xs text-slate-400">{post.comments_count || 0} comments</p></DataTableCell>
                <DataTableCell className="text-sm text-slate-500">{formatDate(post.deleted_at || post.updated_at)}</DataTableCell>
                <DataTableCell><div className="flex justify-center gap-1">{post.deleted_at ? <>{canDelete ? <><button title="Restore post" onClick={() => restore(post)} className="rounded-lg p-2 text-emerald-600 hover:bg-emerald-50"><RotateCcw size={16} /></button><button title="Delete permanently" onClick={() => remove(post, true)} className="rounded-lg p-2 text-rose-600 hover:bg-rose-50"><Trash2 size={16} /></button></> : <span className="text-slate-400">—</span>}</> : <>{post.status === "published" ? <a title="View published post" href={`/blog/${post.slug}`} target="_blank" rel="noreferrer" className="rounded-lg p-2 text-sky-600 hover:bg-sky-50"><ExternalLink size={16} /></a> : null}{canEdit ? <button title="Edit post" onClick={() => navigate(`/admin/blogs/${post.id}/edit`)} className="rounded-lg p-2 text-indigo-600 hover:bg-indigo-50"><Pencil size={16} /></button> : null}{canDelete ? <button title="Move to trash" onClick={() => remove(post)} className="rounded-lg p-2 text-rose-600 hover:bg-rose-50"><Trash2 size={16} /></button> : null}</>}</div></DataTableCell>
            </DataTableRow>} />
        <DataTablePagination meta={meta} page={page} setPage={setPage} loading={loading} perPage={filters.per_page} onPerPageChange={(value) => { const next = { ...filters, per_page: Number(value) }; setFilters(next); setApplied(next); setPage(1); }} className="-mt-5 rounded-b-2xl border border-t-0 bg-white" />
        <ConfirmAlertModal alertModalContent={confirm.alertModalContent} handleAlertConfirm={confirm.handleAlertConfirm} handleAlertClose={confirm.handleAlertClose} />
    </div>;
}
