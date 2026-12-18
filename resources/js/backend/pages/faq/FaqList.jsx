import { CircleHelp, Plus, Trash2 } from "lucide-react";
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

import { faqService } from "../../services/faqService";
import FaqFormModal from "./FaqFormModal";

export default function FaqList() {
    const can = useCan();
    const canCreate = can("faq-create");
    const canEdit = can("faq-edit");
    const canDelete = can("faq-delete");
    const confirmModal  = useConfirmAlertModalHook();
    const [items,    setItems]   = useState([]);
    const [meta,     setMeta]    = useState();
    const [loading,  setLoading] = useState(true);
    const [page,     setPage]    = useState(1);
    const [filters,  setFilters] = useState({
        search:   "",
        status:   "",
        per_page: 15,
    });
    const [modal, setModal] = useState({ open: false, faq: null });

    const fetchItems = async (currentPage = page, currentFilters = filters) => {
        setLoading(true);
        try {
            const res = await faqService.list({ ...currentFilters, page: currentPage });
            setItems(res.data?.data?.items || res.data?.data?.data || []);
            setMeta(res.data?.data?.meta || res.data?.meta);
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Failed to load FAQs");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { fetchItems(page); }, [page]); // eslint-disable-line

    const submitSearch = (next = filters) => page === 1 ? fetchItems(1, next) : setPage(1);
    const changePerPage = (v) => {
        const next = { ...filters, per_page: Number(v) };
        setFilters(next);
        page === 1 ? fetchItems(1, next) : setPage(1);
    };

    const toggleStatus = async (item) => {
        const status = item.status === "active" ? "inactive" : "active";
        try {
            await faqService.updateStatus(item.id, status);
            setItems(prev => prev.map(r => r.id === item.id ? { ...r, status } : r));
            toastNotify.success(`FAQ marked as ${status}.`);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Status update failed.");
        }
    };

    const deleteItem = async (item) => {
        const ok = await confirmModal.configAlertModal({
            title:       "Delete FAQ",
            message:     `Delete "${item.question}"? This cannot be undone.`,
            type:        "danger",
            confirmText: "Delete",
            cancelText:  "Cancel",
        });
        if (!ok) return;
        try {
            await faqService.destroy(item.id);
            toastNotify.success("FAQ deleted.");
            fetchItems();
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Delete failed.");
        } finally {
            confirmModal.handleAlertClose();
        }
    };

    const openCreate = () => setModal({ open: true, faq: null });
    const openEdit   = (faq) => setModal({ open: true, faq });
    const closeModal = (saved = false) => { setModal({ open: false, faq: null }); if (saved) fetchItems(); };

    const rowStart = ((meta?.current_page || page) - 1) * Number(filters.per_page) + 1;

    return (
        <div className="space-y-4">
            {/* page header */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-2xl font-semibold">FAQ</h1>
                    <p className="text-sm text-slate-500">
                        Manage reusable questions and answers for your website.
                    </p>
                </div>
                {canCreate && <Button onClick={openCreate} className="gap-2">
                    <Plus size={16} />Add FAQ
                </Button>}
            </div>

            {/* filters */}
            <DataTableFilters
                title="FAQ List"
                variant="dropdown"
                fields={[
                    { name: "search",   type: "text",   placeholder: "Search question or answer…",  showInToolbar: true },
                    { name: "status",   type: "select", placeholder: "All Statuses",
                      options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }] },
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
                    { label: "#",        width: "44px"  },
                    { label: "Question", width: "280px" },
                    { label: "Answer",   width: "320px" },
                    { label: "Order",    width: "70px",  className: "text-center" },
                    { label: "Status",   width: "100px" },
                    { label: "Actions",  width: "110px", className: "text-center" },
                ]}
                data={items}
                loading={loading}
                renderRow={(item, index) => (
                    <DataTableRow key={item.id}>

                        {/* # */}
                        <DataTableCell className="text-slate-400">{rowStart + index}</DataTableCell>

                        {/* question */}
                        <DataTableCell>
                            <p className="line-clamp-2 text-sm font-medium text-slate-800 dark:text-slate-200" title={item.question}>
                                {item.question}
                            </p>
                        </DataTableCell>

                        {/* answer */}
                        <DataTableCell>
                            <p className="line-clamp-2 text-sm text-slate-500" title={item.answer}>
                                {item.answer}
                            </p>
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
                                className={`rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors ${item.status === "active"
                                    ? "bg-green-100 text-green-700 hover:bg-green-200"
                                    : "bg-slate-100 text-slate-500 hover:bg-slate-200"}`}
                            >
                                {item.status === "active" ? "Active" : "Inactive"}
                            </button>
                        </DataTableCell>

                        {/* actions */}
                        <DataTableCell className="text-center">
                            <div className="flex items-center justify-center gap-1.5">
                                <TableEditButton title="Edit FAQ" onClick={() => openEdit(item)} disabled={!canEdit}>
                                    Edit
                                </TableEditButton>
                                {canDelete && (
                                    <CommonListDropdown
                                        button={<TableMoreButton title="More actions" />}
                                        position="bottom"
                                        width="w-[150px]"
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
                        <CircleHelp size={32} className="opacity-40" />
                        <p className="text-sm font-medium">No FAQs found.</p>
                        {canCreate && <button onClick={openCreate} className="text-sm font-semibold text-cPrimary600 hover:underline">
                            Add your first FAQ →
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

            <FaqFormModal
                open={modal.open}
                faq={modal.faq}
                onClose={closeModal}
            />
        </div>
    );
}
