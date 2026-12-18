import { MessageSquareQuote, Plus, Star, Trash2, Video } from "lucide-react";
import { useEffect, useState } from "react";

import CommonListDropdown from "@backend/components/dropdown/CommonListDropdown";
import DataTable, { DataTableCell, DataTableRow } from "@backend/components/table/DataTable";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import { TableEditButton, TableMoreButton } from "@backend/components/ui/buttons";
import useCan from "@backend/hooks/useCan";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { toastNotify } from "@backend/utils/toast";

import { testimonialService } from "../../services/testimonialService";
import TestimonialFormModal from "./TestimonialFormModal";

/* ── star rating display ── */
function StarRating({ value = 0, max = 5 }) {
    return (
        <span className="flex items-center gap-0.5" title={`${value} out of ${max}`}>
            {Array.from({ length: max }).map((_, i) => (
                <Star
                    key={i}
                    size={13}
                    className={i < value ? "fill-amber-400 text-amber-400" : "fill-slate-100 text-slate-300"}
                />
            ))}
        </span>
    );
}

export default function TestimonialList() {
    const can = useCan();
    const canCreate = can("testimonials-create");
    const canEdit = can("testimonials-edit");
    const canDelete = can("testimonials-delete");
    const confirmModal  = useConfirmAlertModalHook();
    const [modal, setModal] = useState({ open: false, testimonial: null });
    const [items,    setItems]   = useState([]);
    const [meta,     setMeta]    = useState();
    const [loading,  setLoading] = useState(true);
    const [page,     setPage]    = useState(1);
    const [filters,  setFilters] = useState({ search: "", status: "", featured: "", rating: "", per_page: 15 });

    const fetchItems = async (currentPage = page, currentFilters = filters) => {
        setLoading(true);
        try {
            const res = await testimonialService.list({ ...currentFilters, page: currentPage });
            setItems(res.data?.data?.items || res.data?.data?.data || []);
            setMeta(res.data?.data?.meta || res.data?.meta);
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Failed to load testimonials");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { fetchItems(page); }, [page]); // eslint-disable-line

    const submitSearch = (next = filters) => page === 1 ? fetchItems(1, next) : setPage(1);
    const changePerPage = (v) => { const next = { ...filters, per_page: Number(v) }; setFilters(next); page === 1 ? fetchItems(1, next) : setPage(1); };

    const toggleStatus = async (item) => {
        const status = item.status === "active" ? "inactive" : "active";
        try {
            await testimonialService.updateStatus(item.id, status);
        } catch { /* optimistic */ }
        setItems(prev => prev.map(r => r.id === item.id ? { ...r, status } : r));
        toastNotify.success(`Testimonial marked as ${status}.`);
    };

    const toggleFeatured = async (item) => {
        const is_featured = !item.is_featured;
        try {
            await testimonialService.updateFeatured(item.id, is_featured);
        } catch { /* optimistic */ }
        setItems(prev => prev.map(r => r.id === item.id ? { ...r, is_featured } : r));
        toastNotify.success(is_featured ? "Marked as featured." : "Removed from featured.");
    };

    const deleteItem = async (item) => {
        const ok = await confirmModal.configAlertModal({
            title:       "Delete Testimonial",
            message:     `Delete testimonial from "${item.name}"? This cannot be undone.`,
            type:        "danger",
            confirmText: "Delete",
            cancelText:  "Cancel",
        });
        if (!ok) return;
        try {
            await testimonialService.destroy(item.id);
            toastNotify.success("Testimonial deleted.");
            fetchItems();
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Delete failed.");
        } finally {
            confirmModal.handleAlertClose();
        }
    };

    const openCreate  = ()           => setModal({ open: true, testimonial: null });
    const openEdit    = (testimonial) => setModal({ open: true, testimonial });
    const closeModal  = (saved = false) => { setModal({ open: false, testimonial: null }); if (saved) fetchItems(); };

    const rowStart = ((meta?.current_page || page) - 1) * Number(filters.per_page) + 1;

    return (
        <div className="space-y-4">
            {/* page header */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-2xl font-semibold">Testimonials</h1>
                    <p className="text-sm text-slate-500">Manage customer reviews, ratings and success stories shown on the website.</p>
                </div>
                {canCreate && <Button onClick={openCreate} className="gap-2">
                    <Plus size={16} />Add Testimonial
                </Button>}
            </div>

            {/* filters */}
            <DataTableFilters
                title="Testimonial List"
                variant="dropdown"
                fields={[
                    { name: "search",   type: "text",   placeholder: "Search name, designation, company…", showInToolbar: true },
                    { name: "status",   type: "select", placeholder: "All Statuses",  options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }] },
                    { name: "featured", type: "select", placeholder: "Featured (All)", options: [{ value: "1", label: "Featured only" }, { value: "0", label: "Non-featured" }] },
                    { name: "rating",   type: "select", placeholder: "All Ratings",   options: [5,4,3,2,1].map(r => ({ value: String(r), label: `${r} stars` })) },
                ]}
                filters={filters}
                setFilters={setFilters}
                manual={false}
                onSearch={submitSearch}
                debounceMs={400}
            />

            {/* table */}
            <DataTable
                columns={[
                    { label: "#",            width: "44px"  },
                    { label: "Person",       width: "240px" },
                    { label: "Rating",       width: "110px" },
                    { label: "Testimonial",  width: "320px" },
                    { label: "Video",        width: "70px",  className: "text-center" },
                    { label: "Featured",     width: "90px",  className: "text-center" },
                    { label: "Order",        width: "70px",  className: "text-center" },
                    { label: "Status",       width: "100px" },
                    { label: "Actions",      width: "110px", className: "text-center" },
                ]}
                data={items}
                loading={loading}
                renderRow={(item, index) => (
                    <DataTableRow key={item.id}>
                        {/* # */}
                        <DataTableCell className="text-slate-400">{rowStart + index}</DataTableCell>

                        {/* person */}
                        <DataTableCell>
                            <div className="flex items-center gap-3">
                                {item.photo ? (
                                    <img
                                        src={item.photo}
                                        alt={item.name}
                                        className="h-9 w-9 shrink-0 rounded-full object-cover ring-2 ring-slate-100"
                                    />
                                ) : (
                                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cPrimary50 text-xs font-bold text-cPrimary700">
                                        {String(item.name || "?").charAt(0).toUpperCase()}
                                    </div>
                                )}
                                <div className="min-w-0">
                                    <p className="truncate font-medium text-slate-900">{item.name}</p>
                                    <p className="truncate text-xs text-slate-400">
                                        {[item.designation, item.company].filter(Boolean).join(" · ") || "—"}
                                    </p>
                                </div>
                            </div>
                        </DataTableCell>

                        {/* rating */}
                        <DataTableCell>
                            <StarRating value={Number(item.rating) || 0} />
                        </DataTableCell>

                        {/* testimonial text */}
                        <DataTableCell>
                            <p
                                className="line-clamp-2 max-w-xs text-sm text-slate-600"
                                title={item.testimonial_text}
                            >
                                {item.testimonial_text || "—"}
                            </p>
                        </DataTableCell>

                        {/* video */}
                        <DataTableCell className="text-center">
                            {item.video_url ? (
                                <a href={item.video_url} target="_blank" rel="noreferrer" title="Watch video" className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-slate-400 hover:border-blue-200 hover:text-blue-600">
                                    <Video size={13} />
                                </a>
                            ) : <span className="text-xs text-slate-300">—</span>}
                        </DataTableCell>

                        {/* featured */}
                        <DataTableCell className="text-center">
                            <button
                                type="button"
                                title={item.is_featured ? "Remove from featured" : "Mark as featured"}
                                onClick={() => toggleFeatured(item)}
                                disabled={!canEdit}
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors ${item.is_featured ? "bg-amber-50 text-amber-700 hover:bg-amber-100" : "bg-slate-100 text-slate-400 hover:bg-amber-50 hover:text-amber-600"}`}
                            >
                                <Star size={11} className={item.is_featured ? "fill-amber-400 text-amber-400" : ""} />
                                {item.is_featured ? "Yes" : "No"}
                            </button>
                        </DataTableCell>

                        {/* sort order */}
                        <DataTableCell className="text-center text-slate-500">
                            {item.sort_order ?? "—"}
                        </DataTableCell>

                        {/* status */}
                        <DataTableCell>
                            <button
                                type="button"
                                title="Toggle status"
                                onClick={() => toggleStatus(item)}
                                disabled={!canEdit}
                                className={`rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors ${item.status === "active" ? "bg-green-100 text-green-700 hover:bg-green-200" : "bg-slate-100 text-slate-500 hover:bg-slate-200"}`}
                            >
                                {item.status === "active" ? "Active" : "Inactive"}
                            </button>
                        </DataTableCell>

                        {/* actions */}
                        <DataTableCell className="text-center">
                            <div className="flex items-center justify-center gap-1.5">
                                <TableEditButton title="Edit testimonial" onClick={() => openEdit(item)} disabled={!canEdit}>
                                    Edit
                                </TableEditButton>
                                {canDelete && (
                                    <CommonListDropdown
                                        button={<TableMoreButton title="More actions" />}
                                        position="bottom"
                                        width="w-[170px]"
                                        items={[
                                            { iconComponent: <Trash2 size={15} />, label: "Delete", onClick: () => deleteItem(item), isRed: true },
                                        ]}
                                    />
                                )}
                            </div>
                        </DataTableCell>
                    </DataTableRow>
                )}
                notFoundMessage={
                    <div className="flex flex-col items-center gap-2 py-8 text-slate-400">
                        <MessageSquareQuote size={32} className="opacity-40" />
                        <p className="text-sm font-medium">No testimonials found.</p>
                        {canCreate && <button onClick={openCreate} className="text-sm font-semibold text-cPrimary600 hover:underline">
                            Add your first testimonial →
                        </button>}
                    </div>
                }
            />

            <DataTablePagination
                meta={meta}
                page={page}
                setPage={setPage}
                loading={loading}
                perPage={filters.per_page}
                onPerPageChange={changePerPage}
                className="-mt-4 rounded-b border border-t-0 bg-white dark:bg-cDarkView"
            />

            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />

            <TestimonialFormModal
                open={modal.open}
                testimonial={modal.testimonial}
                onClose={closeModal}
            />
        </div>
    );
}
