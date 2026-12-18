import { BadgeCheck, Check, ExternalLink, Eye, Mail, MessageSquareReply, RotateCcw, Star, Trash2, X } from 'lucide-react';
import { lazy, Suspense, useEffect, useState } from 'react';

import BulkActions from '@backend/components/bulk-actions/BulkActions';
import DataTableFilters from '@backend/components/table/DataTableFilters';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import { Button } from '@backend/components/ui/button';
import { Checkbox } from '@backend/components/ui/checkbox';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@backend/components/ui/sheet';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@backend/components/ui/table';
import useBulkSelection from '@backend/hooks/useBulkSelection';
import useCan from '@backend/hooks/useCan';
import { ConfirmAlertModal, useConfirmAlertModalHook } from '@backend/modal/ConfirmAlertModal';
import reviewService from '@backend/services/reviewService';
import { formatDateTime } from '@backend/utils/adminDateTimeFormat';
import { toastNotify } from '@backend/utils/toast';

const EMPTY_FILTERS = { search: '', module_key: '', status: '', rating: '' };
const FileViewerModal = lazy(() => import('@backend/components/media/file/FileViewerModal'));
const STATUSES = ['pending', 'approved', 'rejected'];
const label = (value) => String(value || 'Unknown').replace(/_/g, ' ').replace(/\b\w/g, (character) => character.toUpperCase());
const date = (value) => value ? formatDateTime(value) : '—';
const message = (error) => error.response?.data?.message || 'The request could not be completed.';

/** Five stars, filled up to the rating. */
function Stars({ value, size = 'size-4' }) {
    return (
        <span className="inline-flex items-center gap-0.5" aria-label={`${value} out of 5`}>
            {[1, 2, 3, 4, 5].map((star) => (
                <Star key={star} className={`${size} ${star <= value ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} />
            ))}
        </span>
    );
}

/** Where the review came from: the reviewed product, linking to its public page. */
function SubjectLink({ item, className = '' }) {
    const title = item.subject?.title || `Record #${item.reviewable_id}`;

    return item.subject?.url ? (
        <a href={item.subject.url} target="_blank" rel="noreferrer" className={`font-medium text-cPrimary700 hover:underline ${className}`}>
            {title}
            <ExternalLink className="ml-1 inline size-3.5 align-[-2px]" />
        </a>
    ) : (
        <span className={`font-medium text-slate-700 ${className}`}>{title}</span>
    );
}

const initials = (name) => String(name || '?').trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();

function StatusBadge({ status }) {
    const tone = status === 'approved' ? 'bg-emerald-50 text-emerald-700' : status === 'rejected' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700';
    return <span className={`inline-flex rounded-full px-2 py-1 text-xs font-medium ${tone}`}>{label(status)}</span>;
}

export default function ReviewList() {
    const can = useCan();
    const confirm = useConfirmAlertModalHook();
    const [filters, setFilters] = useState(EMPTY_FILTERS);
    const [applied, setApplied] = useState(EMPTY_FILTERS);
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(15);
    const [refresh, setRefresh] = useState(0);
    const [rows, setRows] = useState([]);
    const [modules, setModules] = useState([]);
    const [meta, setMeta] = useState({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [detailId, setDetailId] = useState(null);
    const [detail, setDetail] = useState(null);
    const [detailError, setDetailError] = useState('');
    const [reply, setReply] = useState('');
    const [busy, setBusy] = useState(false);
    const [imageIndex, setImageIndex] = useState(null);
    const selection = useBulkSelection(rows);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError('');
        const params = Object.fromEntries(Object.entries({ ...applied, page, per_page: perPage }).filter(([, value]) => value !== ''));
        reviewService.list(params, controller.signal).then((response) => {
            if (controller.signal.aborted) return;
            const payload = response.data.data;
            if (page > 1 && payload.meta.last_page < page) {
                setPage(Math.max(1, payload.meta.last_page));
                return;
            }
            setRows(payload.items || []);
            setModules(payload.modules || []);
            setMeta(payload.meta || {});
        }).catch((requestError) => {
            if (!controller.signal.aborted) { setError(message(requestError)); setRows([]); }
        }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [applied, page, perPage, refresh]);

    useEffect(() => {
        setDetail(null);
        setImageIndex(null);
        setDetailError('');
        if (!detailId) return undefined;
        const controller = new AbortController();
        reviewService.show(detailId, controller.signal).then((response) => {
            if (controller.signal.aborted) return;
            setDetail(response.data.data);
            setReply(response.data.data.reply || '');
        }).catch((requestError) => { if (!controller.signal.aborted) setDetailError(message(requestError)); });
        return () => controller.abort();
    }, [detailId, refresh]);

    const perform = async (operation) => {
        setBusy(true);
        try {
            const response = await operation();
            toastNotify.success(response.data.message || 'Reviews updated.');
            selection.clearSelection();
            setRefresh((value) => value + 1);
            return true;
        } catch (requestError) {
            toastNotify.error(message(requestError));
            return false;
        } finally { setBusy(false); }
    };

    const remove = async (item) => {
        const accepted = await confirm.configAlertModal({ title: 'Permanently delete review?', message: `Permanently delete the review from ${item.name || 'this customer'} and its attached images? This cannot be undone.`, type: 'danger', confirmText: 'Delete permanently', cancelText: 'Cancel', allowEsc: true });
        if (!accepted) return;
        if (await perform(() => reviewService.remove(item.id))) setDetailId(null);
        confirm.handleAlertClose();
    };
    const runBulk = async ({ action, selectedIds }) => {
        if (!await perform(() => reviewService.bulkAction(action.key, selectedIds))) throw new Error('Bulk action failed.');
        setDetailId(null);
    };
    const bulkActions = [
        can('reviews-moderate') && { key: 'approve', label: 'Approve', icon: Check, handler: runBulk },
        can('reviews-moderate') && { key: 'reject', label: 'Reject', icon: X, handler: runBulk },
        can('reviews-moderate') && { key: 'pending', label: 'Mark pending', handler: runBulk },
        can('reviews-delete') && { key: 'delete', label: 'Delete', icon: Trash2, variant: 'danger', handler: runBulk, confirm: (count) => `Permanently delete ${count} selected reviews and their attached images? This cannot be undone.` },
    ].filter(Boolean);

    return (
        <div className="space-y-5">
            <header>
                <h1 className="flex items-center gap-2 text-xl font-bold"><Star className="size-5 text-blue-600" /> Reviews</h1>
                <p className="mt-1 text-sm text-slate-500">Manage customer ratings, photos and replies across your products.</p>
            </header>
            {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-700">{error}</p> : null}
            <div className="relative z-20">
                <DataTableFilters
                    variant="dropdown" title="Review List"
                    fields={[
                        { name: 'search', type: 'search', placeholder: 'Search name, email or feedback...', showInToolbar: true },
                        { name: 'module_key', type: 'select', label: 'Service', placeholder: 'All services', options: modules },
                        { name: 'status', type: 'select', label: 'Status', placeholder: 'All statuses', options: STATUSES.map((value) => ({ value, label: label(value) })) },
                        { name: 'rating', type: 'select', label: 'Rating', placeholder: 'All ratings', options: [5, 4, 3, 2, 1].map((value) => ({ value: String(value), label: `${value} stars` })) },
                    ]}
                    filters={filters} setFilters={setFilters}
                    onSearch={(values) => { setApplied({ ...EMPTY_FILTERS, ...values }); setPage(1); selection.clearSelection(); }}
                    onReset={() => { setFilters(EMPTY_FILTERS); setApplied(EMPTY_FILTERS); setPage(1); selection.clearSelection(); }}
                />
                <BulkActions actions={bulkActions} selectedIds={selection.selectedIds} onClear={selection.clearSelection} entityName="review" floating />
            </div>
            <section className="data-table-shell overflow-hidden rounded-b-xl border border-slate-200 bg-white">
                <div className="overflow-x-auto">
                    <Table>
                        <TableHeader><TableRow>
                            <TableHead className="w-12"><Checkbox aria-label="Select this page" checked={selection.isPageSelected ? true : selection.isPagePartiallySelected ? 'indeterminate' : false} disabled={loading || busy || !bulkActions.length || !rows.length} onCheckedChange={(checked) => selection.togglePage(checked === true)} /></TableHead>
                            <TableHead>Customer</TableHead><TableHead>Service</TableHead><TableHead>Rating & Feedback</TableHead><TableHead>Status</TableHead><TableHead>Submitted</TableHead><TableHead className="text-right">Actions</TableHead>
                        </TableRow></TableHeader>
                        <TableBody>
                            {loading || !rows.length ? <TableRow><TableCell colSpan={7} className="h-40 text-center text-slate-500">{loading ? 'Loading reviews...' : error ? 'Reviews could not be loaded.' : 'No reviews match your filters.'}</TableCell></TableRow> : rows.map((item) => (
                                <TableRow key={item.id}>
                                    <TableCell><Checkbox aria-label={`Select review ${item.id}`} disabled={busy || !bulkActions.length} checked={selection.isSelected(item.id)} onCheckedChange={(checked) => selection.toggleOne(item.id, checked === true)} /></TableCell>
                                    <TableCell><strong>{item.name || 'Customer'}</strong><p className="text-xs text-slate-500">{item.email}</p></TableCell>
                                    <TableCell className="min-w-[180px] max-w-[260px]"><span className="block text-xs font-medium uppercase tracking-wide text-slate-400">{label(item.module_key)}</span><SubjectLink item={item} className="line-clamp-2 text-sm" /></TableCell>
                                    <TableCell className="max-w-xs"><span className="font-semibold text-amber-600">★ {item.rating}/5</span><p className="truncate" title={item.comment}>{item.title || item.comment}</p><p className="text-xs text-slate-500">{item.images_count || 0} images{item.reply ? ' · Replied' : ''}</p></TableCell>
                                    <TableCell><StatusBadge status={item.status} /></TableCell>
                                    <TableCell className="whitespace-nowrap text-xs">{date(item.created_at)}</TableCell>
                                    <TableCell><div className="flex justify-end gap-1">
                                        <Button variant="ghost" size="sm" aria-label="View review" onClick={() => setDetailId(item.id)}><Eye className="size-4" /></Button>
                                        {can('reviews-delete') ? <Button variant="ghost" size="sm" disabled={busy} aria-label="Delete review" onClick={() => remove(item)}><Trash2 className="size-4 text-red-600" /></Button> : null}
                                    </div></TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
                <DataTablePagination type="paginate" meta={meta} page={page} setPage={setPage} loading={loading} perPage={perPage} perPageOptions={[15, 25, 50, 100]} onPerPageChange={(value) => { setPerPage(Number(value)); setPage(1); }} />
            </section>
            <Sheet open={Boolean(detailId)} onOpenChange={(open) => { if (!open) setDetailId(null); }}>
                <SheetContent className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
                    <SheetHeader className="border-b border-slate-100 px-6 py-4">
                        <div className="flex items-center justify-between gap-3 pr-8">
                            <SheetTitle>Review Details</SheetTitle>
                            {detail ? <StatusBadge status={detail.status} /> : null}
                        </div>
                        {detail ? (
                            <p className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                                <span>Submitted {date(detail.created_at)}</span>
                                {detail.is_verified ? <span className="inline-flex items-center gap-1 text-emerald-600"><BadgeCheck className="size-3.5" />Verified purchase</span> : null}
                            </p>
                        ) : null}
                    </SheetHeader>
                    <div className="flex-1 overflow-y-auto px-6 py-5">
                        {detailError ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-700">{detailError}</p> : !detail ? <p className="text-slate-500">Loading review...</p> : (
                            <div className="space-y-5">
                                <section className="rounded-xl border border-slate-200 p-4">
                                    <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{label(detail.module_key)} reviewed</p>
                                    <SubjectLink item={detail} className="mt-1 block text-base" />
                                </section>

                                <section className="flex items-center gap-3">
                                    <span className="grid size-11 shrink-0 place-items-center rounded-full bg-slate-100 text-sm font-semibold text-slate-700">{initials(detail.name)}</span>
                                    <div className="min-w-0">
                                        <p className="truncate font-semibold text-slate-900">{detail.name || 'Customer'}</p>
                                        <a href={`mailto:${detail.email}`} className="inline-flex items-center gap-1 truncate text-sm text-slate-500 hover:text-cPrimary700"><Mail className="size-3.5" />{detail.email}</a>
                                    </div>
                                </section>

                                <section className="rounded-xl bg-amber-50/60 p-4">
                                    <div className="flex items-center gap-3">
                                        <span className="text-3xl font-bold text-slate-900">{Number(detail.rating).toFixed(1)}</span>
                                        <div>
                                            <Stars value={detail.rating} size="size-5" />
                                            <p className="text-xs text-slate-500">Overall rating</p>
                                        </div>
                                    </div>
                                    {Object.keys(detail.breakdown || {}).length ? (
                                        <dl className="mt-4 grid gap-2 sm:grid-cols-2">
                                            {Object.entries(detail.breakdown).map(([key, value]) => (
                                                <div key={key} className="flex items-center gap-2 text-sm">
                                                    <dt className="w-28 shrink-0 truncate text-slate-600">{label(key)}</dt>
                                                    <dd className="flex flex-1 items-center gap-2">
                                                        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-amber-100"><span className="block h-full rounded-full bg-amber-400" style={{ width: `${(Number(value) / 5) * 100}%` }} /></span>
                                                        <span className="w-6 text-right text-xs font-medium text-slate-700">{value}</span>
                                                    </dd>
                                                </div>
                                            ))}
                                        </dl>
                                    ) : null}
                                </section>

                                <section>
                                    <h3 className="mb-2 text-sm font-semibold text-slate-900">Feedback</h3>
                                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                                        {detail.title ? <p className="mb-1 font-semibold text-slate-900">{detail.title}</p> : null}
                                        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700">{detail.comment}</p>
                                    </div>
                                </section>

                                {detail.images?.length ? (
                                    <section>
                                        <h3 className="mb-2 text-sm font-semibold text-slate-900">Customer photos <span className="font-normal text-slate-400">({detail.images.length})</span></h3>
                                        <div className="grid grid-cols-3 gap-2">
                                            {detail.images.map((image, index) => (
                                                <button key={image.id} type="button" aria-label={`View customer photo ${index + 1}`} className="aspect-square cursor-zoom-in overflow-hidden rounded-lg border border-slate-200" onClick={() => setImageIndex(index)}>
                                                    <img src={image.thumbnail_url || image.url} alt="Customer photo attachment" className="size-full object-cover transition hover:scale-105" loading="lazy" />
                                                </button>
                                            ))}
                                        </div>
                                    </section>
                                ) : null}

                                {can('reviews-moderate') ? (
                                    <section>
                                        <h3 className="mb-2 text-sm font-semibold text-slate-900">Moderation</h3>
                                        <div className="grid grid-cols-3 gap-2">
                                            <Button variant={detail.status === 'approved' ? 'default' : 'outline'} disabled={busy || detail.status === 'approved'} className={detail.status === 'approved' ? 'bg-emerald-600 hover:bg-emerald-600' : 'text-emerald-700'} onClick={() => perform(() => reviewService.status(detail.id, 'approved'))}><Check className="size-4" />Approve</Button>
                                            <Button variant={detail.status === 'rejected' ? 'default' : 'outline'} disabled={busy || detail.status === 'rejected'} className={detail.status === 'rejected' ? 'bg-red-600 hover:bg-red-600' : 'text-red-600'} onClick={() => perform(() => reviewService.status(detail.id, 'rejected'))}><X className="size-4" />Reject</Button>
                                            <Button variant="outline" disabled={busy || detail.status === 'pending'} onClick={() => perform(() => reviewService.status(detail.id, 'pending'))}><RotateCcw className="size-4" />Pending</Button>
                                        </div>
                                        <p className="mt-2 text-xs text-slate-500">
                                            {detail.status === 'approved' ? `Shown on the website${detail.approved_at ? ` since ${date(detail.approved_at)}` : ''}.` : detail.status === 'rejected' ? 'Hidden from the website.' : 'Waiting for a decision; not shown on the website yet.'}
                                        </p>
                                    </section>
                                ) : null}

                                <section>
                                    <label htmlFor="review-reply" className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-900"><MessageSquareReply className="size-4" />Public reply</label>
                                    {can('reviews-reply') ? (
                                        <>
                                            <textarea id="review-reply" rows={4} maxLength={3000} disabled={busy} value={reply} onChange={(event) => setReply(event.target.value)} placeholder="Thank the customer or answer their feedback. Leave empty to remove the reply." className="w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-cPrimary600" />
                                            <div className="mt-2 flex items-center justify-between gap-3">
                                                <span className="text-xs text-slate-400">{detail.replied_at ? `Last replied ${date(detail.replied_at)}` : 'Shown under the review on the website.'}</span>
                                                <Button size="sm" disabled={busy || reply === (detail.reply || '')} onClick={() => perform(() => reviewService.reply(detail.id, reply))}>Save reply</Button>
                                            </div>
                                        </>
                                    ) : <p className="whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-sm text-slate-700">{detail.reply || 'No reply yet.'}</p>}
                                </section>
                            </div>
                        )}
                    </div>
                    {detail && can('reviews-delete') ? (
                        <div className="flex justify-end border-t border-slate-100 px-6 py-3">
                            <Button variant="outline" disabled={busy} className="text-red-600 hover:text-red-700" onClick={() => remove(detail)}><Trash2 className="size-4" />Delete review</Button>
                        </div>
                    ) : null}
                    {detail && imageIndex !== null ? (
                        <Suspense fallback={null}>
                            <FileViewerModal files={detail.images} initialIndex={imageIndex} open onClose={() => setImageIndex(null)} />
                        </Suspense>
                    ) : null}
                </SheetContent>
            </Sheet>
            <ConfirmAlertModal alertModalContent={confirm.alertModalContent} handleAlertConfirm={confirm.handleAlertConfirm} handleAlertClose={confirm.handleAlertClose} />
        </div>
    );
}
