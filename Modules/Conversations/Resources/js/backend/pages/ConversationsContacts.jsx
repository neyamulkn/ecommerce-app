import { Ban, Download, Eye, MessageCircle, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import CommonListDropdown from "@backend/components/dropdown/CommonListDropdown";
import DataTable, { DataTableCell, DataTableRow } from "@backend/components/table/DataTable";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { TableMoreButton } from "@backend/components/ui/buttons";
import { Button } from "@backend/components/ui/button";
import useCan from "@backend/hooks/useCan";
import { toastNotify } from "@backend/utils/toast";

import { CHANNELS, channelMeta, labelize, conversationsService } from "../services/conversationsService";
import ContactDetailModal from "./components/ContactDetailModal";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";

export default function ConversationsContacts() {
    const can = useCan();
    const canEdit = can("conversations-contacts-edit");
    const navigate = useNavigate();
    const [items, setItems] = useState([]);
    const [meta, setMeta] = useState();
    const [loading, setLoading] = useState(true);
    const [page, setPage] = useState(1);
    const [filters, setFilters] = useState({ search: "", channel: "", account_id: "", linked: "", is_blocked: "", per_page: 15 });
    const [options, setOptions] = useState({ accounts: [] });
    const [detail, setDetail] = useState({ open: false, contactId: null });

    const fetchItems = async (p = page, f = filters) => {
        setLoading(true);
        try {
            const res = await conversationsService.contacts.list({ ...f, page: p });
            setItems(res.data?.data?.items || []);
            setMeta(res.data?.data?.meta);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { fetchItems(page); }, [page]); // eslint-disable-line
    useEffect(() => { conversationsService.meta().then((response) => setOptions(response.data?.data || { accounts: [] })); }, []);

    const submitSearch = (f = filters) => (page === 1 ? fetchItems(1, f) : setPage(1));
    const changePerPage = (v) => {
        const f = { ...filters, per_page: Number(v) };
        setFilters(f);
        page === 1 ? fetchItems(1, f) : setPage(1);
    };

    const toggleBlock = async (item) => {
        if (!canEdit) return;
        try {
            const action = item.is_blocked ? conversationsService.contacts.unblock : conversationsService.contacts.block;
            await action(item.id);
            toastNotify.success(item.is_blocked ? "Contact unblocked." : "Contact blocked.");
            fetchItems();
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Action failed.");
        }
    };

    const rowStart = ((meta?.current_page || page) - 1) * Number(filters.per_page) + 1;

    return (
        <div className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                <h1 className="text-2xl font-semibold">Contacts</h1>
                <p className="text-sm text-slate-500">Everyone who has messaged your connected channels.</p>
                </div>
                <Button type="button" variant="outline" className="gap-2" onClick={() => window.location.assign(conversationsService.contacts.exportUrl(Object.fromEntries(Object.entries(filters).filter(([key, value]) => key !== "per_page" && value !== ""))))}><Download size={15} />Export CSV</Button>
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
                <select value={filters.channel} onChange={(event) => { const next = { ...filters, channel: event.target.value }; setFilters(next); submitSearch(next); }} className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm"><option value="">All channels</option>{CHANNELS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select>
                <select value={filters.account_id} onChange={(event) => { const next = { ...filters, account_id: event.target.value }; setFilters(next); submitSearch(next); }} className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm"><option value="">All accounts</option>{(options.accounts || []).filter((item) => !filters.channel || item.channel === filters.channel).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select>
                <select value={filters.linked} onChange={(event) => { const next = { ...filters, linked: event.target.value }; setFilters(next); submitSearch(next); }} className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm"><option value="">All links</option><option value="lead">Linked CRM lead</option><option value="customer">Linked customer</option><option value="unlinked">Unlinked</option></select>
                <select value={filters.is_blocked} onChange={(event) => { const next = { ...filters, is_blocked: event.target.value }; setFilters(next); submitSearch(next); }} className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm"><option value="">All statuses</option><option value="0">Active</option><option value="1">Blocked</option></select>
            </div>

            <DataTableFilters
                title="Contact List"
                variant="dropdown"
                fields={[{ name: "search", type: "text", placeholder: "Search name or phone…", showInToolbar: true }]}
                filters={filters}
                setFilters={setFilters}
                manual={false}
                onSearch={submitSearch}
                debounceMs={400}
            />

            <DataTable
                columns={[
                    { label: "#", width: "44px" },
                    { label: "Contact" },
                    { label: "Channel", width: "130px" },
                    { label: "Account", width: "160px" },
                    { label: "Conversations", width: "105px" },
                    { label: "Assigned Staff", width: "145px" },
                    { label: "Links", width: "170px" },
                    { label: "Labels", width: "160px" },
                    { label: "Last Message", width: "160px" },
                    { label: "Status", width: "110px" },
                    { label: "Actions", width: "150px", className: "text-center" },
                ]}
                data={items}
                loading={loading}
                notFoundMessage="No contacts yet."
                renderRow={(item, index) => (
                    <DataTableRow key={item.id}>
                        <DataTableCell className="text-slate-400">{rowStart + index}</DataTableCell>
                        <DataTableCell>
                            <p className="font-medium text-slate-900 dark:text-white">{item.display_name || item.name || item.username || item.phone || item.external_id}</p>
                            <p className="font-mono text-xs text-slate-400">{item.phone || item.username || item.external_id}</p>
                        </DataTableCell>
                        <DataTableCell>
                            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${channelMeta(item.channel).color}`}>{channelMeta(item.channel).label}</span>
                        </DataTableCell>
                        <DataTableCell className="text-sm text-slate-500">{item.account?.label || "—"}</DataTableCell>
                        <DataTableCell className="text-center text-sm font-semibold">{item.conversations_count || 0}</DataTableCell>
                        <DataTableCell className="text-sm text-slate-500">{item.latest_conversation?.assignee?.name || "Unassigned"}</DataTableCell>
                        <DataTableCell className="text-xs"><p>{item.linked_user?.name ? `Customer: ${item.linked_user.name}` : "No customer"}</p><p className={item.crm_lead_id ? "text-emerald-600" : "text-slate-400"}>{item.crm_lead_id ? `CRM Lead #${item.crm_lead_id}` : "No CRM lead"}</p></DataTableCell>
                        <DataTableCell>
                            <div className="flex flex-wrap gap-1">
                                {(item.labels || []).length === 0 && <span className="text-xs text-slate-300">—</span>}
                                {(item.labels || []).slice(0, 2).map((label) => (
                                    <span key={label} className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">{labelize(label)}</span>
                                ))}
                            </div>
                        </DataTableCell>
                        <DataTableCell className="text-xs text-slate-500">
                            {item.last_message_at ? formatDateTime(item.last_message_at) : "—"}
                        </DataTableCell>
                        <DataTableCell>
                            {item.is_blocked ? (
                                <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                                    <Ban size={11} />Blocked
                                </span>
                            ) : (
                                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                                    <ShieldCheck size={11} />Active
                                </span>
                            )}
                        </DataTableCell>
                        <DataTableCell className="text-center">
                            <div className="flex items-center justify-center gap-1.5">
                                <button
                                    type="button"
                                    title="View contact"
                                    onClick={() => setDetail({ open: true, contactId: item.id })}
                                    className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700"
                                >
                                    <Eye size={14} />
                                </button>
                                <button
                                    type="button"
                                    title="Open conversation"
                                    onClick={() => navigate(`/admin/conversations/inbox?search=${encodeURIComponent(item.phone)}`)}
                                    className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700"
                                >
                                    <MessageCircle size={14} />
                                </button>
                                {canEdit ? <CommonListDropdown
                                    button={<TableMoreButton title="More actions" />}
                                    position="bottom"
                                    width="w-[160px]"
                                    items={[
                                        { label: item.is_blocked ? "Unblock contact" : "Block contact", onClick: () => toggleBlock(item), isRed: !item.is_blocked },
                                    ]}
                                /> : null}
                            </div>
                        </DataTableCell>
                    </DataTableRow>
                )}
            />

            <DataTablePagination meta={meta} page={page} setPage={setPage} loading={loading} perPage={filters.per_page} onPerPageChange={changePerPage} />

            <ContactDetailModal
                open={detail.open}
                contactId={detail.contactId}
                canEdit={canEdit}
                onClose={() => { setDetail({ open: false, contactId: null }); fetchItems(); }}
            />
        </div>
    );
}
