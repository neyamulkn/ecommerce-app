import { formatDateTime as formatAdminDateTime } from "@backend/utils/adminDateTimeFormat";
import {
    BriefcaseBusiness,
    CalendarClock,
    Check,
    CircleUserRound,
    ExternalLink,
    Eye,
    FileText,
    Inbox,
    LoaderCircle,
    Mail,
    MessageSquareText,
    MonitorSmartphone,
    ShieldCheck,
    Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import BulkActions from '@backend/components/bulk-actions/BulkActions';
import StaffSelect from '@backend/components/input/StaffSelect';
import DataTableFilters from '@backend/components/table/DataTableFilters';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import { Button } from '@backend/components/ui/button';
import { Checkbox } from '@backend/components/ui/checkbox';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@backend/components/ui/dialog';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetFooter,
    SheetHeader,
    SheetTitle,
} from '@backend/components/ui/sheet';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@backend/components/ui/table';
import useBulkSelection from '@backend/hooks/useBulkSelection';
import useCan from '@backend/hooks/useCan';
import { ConfirmAlertModal, useConfirmAlertModalHook } from '@backend/modal/ConfirmAlertModal';
import contactSubmissionService from '@backend/services/contactSubmissionService';
import { toastNotify } from '@backend/utils/toast';

const STATUS_OPTIONS = [
    { value: '', label: 'All' },
    { value: 'unread', label: 'Unread' },
    { value: 'read', label: 'Read' },
];

const EMPTY_META = {
    current_page: 1,
    last_page: 1,
    total: 0,
    from: 0,
    to: 0,
};

const formatDate = (value) => {
    if (!value) return 'Not available';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return 'Not available';

    return formatAdminDateTime(date);
};

const normalizedFields = (fields) => (Array.isArray(fields) ? fields : []);

const fieldText = (field) => {
    const value = field?.value;
    if (typeof value === 'boolean') return value ? 'Yes' : 'No';
    if (Array.isArray(value)) return value.join(', ');
    return String(value ?? '').trim();
};

const normalizeFieldIdentifier = (value) => String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const findField = (fields, aliases, types = []) => {
    const normalized = normalizedFields(fields);
    const acceptedTypes = new Set(types.map(normalizeFieldIdentifier));

    if (acceptedTypes.size) {
        const typedField = normalized.find((field) => acceptedTypes.has(normalizeFieldIdentifier(field?.type)));
        if (typedField) return typedField;
    }

    const acceptedAliases = new Set(aliases.map(normalizeFieldIdentifier));
    return normalized.find((field) => (
        acceptedAliases.has(normalizeFieldIdentifier(field?.key))
        || acceptedAliases.has(normalizeFieldIdentifier(field?.label))
    ));
};

const formatVisitorLocation = (location) => [
    location?.city,
    location?.region,
    location?.country_code,
].filter(Boolean).filter((value, index, values) => values.indexOf(value) === index).join(', ') || location?.timezone || '';

const submissionIdentity = (submission) => {
    const fields = normalizedFields(submission?.fields);
    const name = fieldText(findField(fields, ['full name', 'fullname', 'name'])) || 'Website visitor';
    const email = fieldText(findField(fields, ['email', 'email address', 'mail', 'e mail'], ['email']));
    const phone = fieldText(findField(
        fields,
        ['phone', 'phone number', 'mobile', 'mobile number', 'telephone', 'telephone number', 'contact number'],
        ['tel'],
    ));
    const submittedLocation = fieldText(findField(fields, ['address', 'city', 'country', 'location', 'office address']));
    const location = formatVisitorLocation(submission?.visitor_location) || submittedLocation;

    return { name, email, phone, location };
};

const messagePreview = (fields) => {
    const normalized = normalizedFields(fields);
    const preferred = findField(
        normalized,
        ['message', 'your message', 'subject', 'comment', 'details', 'description'],
        ['textarea'],
    );
    const fallback = normalized.find((field) => fieldText(field) !== '');
    const value = fieldText(preferred || fallback);

    return value || 'No message provided';
};

const sourceLabel = (submission) => {
    const sourceUrl = safeExternalUrl(submission?.source_url);
    if (sourceUrl) {
        const url = new URL(sourceUrl);
        return url.pathname === '/' ? url.hostname : url.pathname;
    }

    return 'Website';
};

const safeExternalUrl = (value) => {
    try {
        const url = new URL(String(value || ''));
        return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
    } catch {
        return null;
    }
};

export default function ContactSubmissions() {
    const confirmModal = useConfirmAlertModalHook();
    const can = useCan();
    const canEditEnquiries = can('contacts-edit');
    const canChangeEnquiryStatus = can('contacts-status');
    const canDeleteEnquiries = can('contacts-delete');
    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(true);
    const [detailsLoading, setDetailsLoading] = useState(false);
    const [error, setError] = useState('');
    const [status, setStatus] = useState('');
    const [searchText, setSearchText] = useState('');
    const [appliedSearch, setAppliedSearch] = useState('');
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(15);
    const [meta, setMeta] = useState(EMPTY_META);
    const [selected, setSelected] = useState(null);
    const [notes, setNotes] = useState('');
    const [workingId, setWorkingId] = useState(null);
    const [crmStatus, setCrmStatus] = useState(null);
    const [crmWorking, setCrmWorking] = useState(false);
    const selection = useBulkSelection(rows);

    const fetchRows = async (
        nextPage = page,
        nextStatus = status,
        nextSearch = appliedSearch,
        nextPerPage = perPage
    ) => {
        try {
            setLoading(true);
            setError('');
            const response = await contactSubmissionService.list({
                page: nextPage,
                status: nextStatus || undefined,
                form_name: nextSearch || undefined,
                per_page: nextPerPage,
            });
            const payload = response?.data?.data;

            setRows(payload?.data || []);
            setMeta({
                current_page: payload?.current_page || 1,
                last_page: payload?.last_page || 1,
                total: payload?.total || 0,
                from: payload?.from || 0,
                to: payload?.to || 0,
            });
            setPage(payload?.current_page || 1);
        } catch (requestError) {
            const message = requestError?.response?.data?.message || requestError?.message || 'Failed to load enquiries.';
            setError(message);
            toastNotify.error(message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchRows(page, status, appliedSearch, perPage);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page, status, appliedSearch, perPage]);

    const pageStats = useMemo(() => ({
        unread: rows.filter((item) => item.status === 'unread').length,
        read: rows.filter((item) => item.status === 'read').length,
    }), [rows]);

    const applySearch = (nextFilters = {}) => {
        setPage(1);
        setAppliedSearch(String(nextFilters.search ?? searchText).trim());
        setStatus(nextFilters.status ?? status);
    };

    const setFilterValues = (updater) => {
        const current = { search: searchText, status };
        const next = typeof updater === 'function' ? updater(current) : updater;

        setSearchText(next.search ?? '');
        setStatus(next.status ?? '');
    };

    const resetFilters = () => {
        setSearchText('');
        setPage(1);
        setAppliedSearch('');
        setStatus('');
    };

    const openDetails = async (id) => {
        try {
            setDetailsLoading(true);
            setError('');
            const response = await contactSubmissionService.show(id);
            const submission = response?.data?.data || null;
            setSelected(submission);
            setNotes(submission?.notes || '');
            setCrmStatus(null);
            if (can('crm-leads')) {
                loadCrmStatus(id);
            }
            setRows((current) => current.map((item) => (
                item.id === id ? { ...item, status: 'read' } : item
            )));
        } catch (requestError) {
            const message = requestError?.response?.data?.message || 'Failed to load enquiry details.';
            setError(message);
            toastNotify.error(message);
        } finally {
            setDetailsLoading(false);
        }
    };

    const loadCrmStatus = async (id) => {
        try {
            const response = await contactSubmissionService.crmStatus(id);
            setCrmStatus(response?.data?.data || null);
        } catch (requestError) {
            if (![403, 404].includes(requestError?.response?.status)) {
                setCrmStatus({ error: 'CRM status is temporarily unavailable.' });
            }
        }
    };

    useEffect(() => {
        if (!selected?.id || !['queued', 'processing'].includes(crmStatus?.processing_status)) return undefined;

        const intervalId = window.setInterval(() => loadCrmStatus(selected.id), 4000);

        return () => window.clearInterval(intervalId);
    }, [selected?.id, crmStatus?.processing_status]);

    const convertToLead = async (payload = {}) => {
        if (!selected) return false;

        try {
            setCrmWorking(true);
            const response = await contactSubmissionService.convertToLead(selected.id, payload);
            const result = response?.data?.data || null;
            setCrmStatus((current) => ({ ...current, ...result, available: true, qualified: true }));
            toastNotify.success(response?.data?.message || 'Enquiry converted to a CRM lead.');
            return true;
        } catch (requestError) {
            toastNotify.error(requestError?.response?.data?.message || 'Unable to convert this enquiry to a CRM lead.');
            return false;
        } finally {
            setCrmWorking(false);
        }
    };

    const updateSubmission = async (id, payload, successMessage) => {
        try {
            setWorkingId(id);
            const response = await contactSubmissionService.update(id, payload);
            const updated = response?.data?.data;
            setRows((current) => current.map((item) => (
                item.id === id ? { ...item, ...updated, ...payload } : item
            )));
            if (selected?.id === id) {
                setSelected((current) => (current ? { ...current, ...updated, ...payload } : current));
            }
            toastNotify.success(successMessage);
            return true;
        } catch (requestError) {
            toastNotify.error(requestError?.response?.data?.message || 'Failed to update enquiry.');
            return false;
        } finally {
            setWorkingId(null);
        }
    };

    const saveNotes = async () => {
        if (!selected) return;
        await updateSubmission(selected.id, { notes: notes.trim() || null }, 'Internal notes saved.');
    };

    const removeRow = async (submission) => {
        const confirmed = await confirmModal.configAlertModal({
            title: 'Delete enquiry?',
            message: `This will permanently remove enquiry #${submission.id} from ${submission.form_name || 'Contact Form'}.`,
            type: 'danger',
            confirmText: 'Delete Enquiry',
        });
        if (!confirmed) return;
        confirmModal.handleAlertClose();

        try {
            setWorkingId(submission.id);
            await contactSubmissionService.remove(submission.id);
            if (selected?.id === submission.id) setSelected(null);
            const nextPage = rows.length === 1 && page > 1 ? page - 1 : page;
            if (nextPage !== page) {
                setPage(nextPage);
            } else {
                await fetchRows(nextPage);
            }
            toastNotify.success('Enquiry deleted.');
        } catch (requestError) {
            toastNotify.error(requestError?.response?.data?.message || 'Failed to delete enquiry.');
        } finally {
            setWorkingId(null);
        }
    };

    const runBulkAction = async ({ action, selectedIds }) => {
        try {
            const response = await contactSubmissionService.bulkAction(action.key, selectedIds);
            toastNotify.success(response.data?.message || `${selectedIds.length} enquiries updated.`);
            await fetchRows(page);
        } catch (requestError) {
            toastNotify.error(requestError.response?.data?.message || 'Bulk enquiry action failed.');
            throw requestError;
        }
    };

    const bulkActions = [
        canChangeEnquiryStatus && { key: 'mark_read', label: 'Mark read', icon: Eye, handler: runBulkAction, confirm: (count) => `Mark ${count} selected enquiries as read?` },
        canChangeEnquiryStatus && { key: 'mark_unread', label: 'Mark unread', icon: Mail, handler: runBulkAction, confirm: (count) => `Mark ${count} selected enquiries as unread?` },
        canDeleteEnquiries && { key: 'delete', label: 'Delete', icon: Trash2, variant: 'danger', handler: runBulkAction, dialogTitle: 'Delete selected enquiries?', confirm: (count) => `Permanently delete ${count} selected enquiries?`, confirmLabel: 'Delete enquiries' },
    ].filter(Boolean);

    return (
        <div className="space-y-5">
            <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <div className="flex items-center gap-2">
                        <span className="grid h-9 w-9 place-items-center rounded-lg bg-blue-50 text-blue-600">
                            <Inbox size={19} />
                        </span>
                        <h1 className="text-xl font-bold text-slate-900">Customer Enquiries</h1>
                    </div>
                    <p className="mt-1 text-sm text-slate-500">Review customer enquiries and follow their CRM lead progress from one inbox.</p>
                </div>
            </header>

            <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <SummaryCard icon={Inbox} label={status || appliedSearch ? 'Matching enquiries' : 'Total enquiries'} value={meta.total} tone="blue" />
                <SummaryCard icon={Mail} label="Unread on this page" value={pageStats.unread} tone="amber" />
                <SummaryCard icon={ShieldCheck} label="Read on this page" value={pageStats.read} tone="emerald" />
            </section>

            {error ? (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
            ) : null}

            <div className="relative z-20"><DataTableFilters
                variant="dropdown"
                title="Enquiry List"
                fields={[
                    { name: 'search', type: 'search', placeholder: 'Search by form name...', showInToolbar: true },
                    { name: 'status', type: 'select', label: 'Status', placeholder: 'All statuses', options: STATUS_OPTIONS.filter((option) => option.value) },
                ]}
                filters={{ search: searchText, status }}
                setFilters={setFilterValues}
                onSearch={applySearch}
                onReset={resetFilters}
            />
            {bulkActions.length > 0 && <BulkActions actions={bulkActions} selectedIds={selection.selectedIds} onClear={selection.clearSelection} onCompleted={selection.clearSelection} entityName="enquiry" entityNamePlural="enquiries" floating />}</div>

            <section className="data-table-shell overflow-hidden rounded-b-xl border border-slate-200 bg-white shadow-sm">
                <div className="overflow-x-auto">
                    <Table>
                        <TableHeader>
                            <TableRow className="bg-slate-50/80">
                                <TableHead className="w-11 px-3 text-center"><Checkbox checked={selection.isPageSelected ? true : selection.isPagePartiallySelected ? 'indeterminate' : false} disabled={bulkActions.length === 0 || loading || rows.length === 0} onCheckedChange={(checked) => selection.togglePage(checked === true)} aria-label="Select all enquiries on this page" title="Select all enquiries on this page" /></TableHead>
                                <TableHead className="w-[260px]">Customer</TableHead>
                                <TableHead>Form & Source</TableHead>
                                <TableHead>Message Preview</TableHead>
                                <TableHead className="w-[170px]">Submitted</TableHead>
                                <TableHead className="w-[100px]">Status</TableHead>
                                <TableHead className="w-[120px] text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {loading ? (
                                Array.from({ length: 5 }).map((_, index) => <LoadingRow key={index} />)
                            ) : rows.length ? rows.map((item) => (
                                <SubmissionRow
                                    key={item.id}
                                    item={item}
                                    working={workingId === item.id || detailsLoading}
                                    selected={selection.isSelected(item.id)}
                                    onSelect={(checked) => selection.toggleOne(item.id, checked)}
                                    onView={openDetails}
                                    onDelete={removeRow}
                                    canDelete={canDeleteEnquiries}
                                />
                            )) : (
                                <TableRow>
                                    <TableCell colSpan={7} className="h-64 text-center">
                                        <div className="mx-auto flex max-w-sm flex-col items-center text-slate-400">
                                            <Inbox size={38} className="mb-3 opacity-40" />
                                            <p className="font-semibold text-slate-600">No enquiries found</p>
                                            <p className="mt-1 text-sm">Try changing the status or search filter.</p>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </div>

                <DataTablePagination
                    type="paginate"
                    meta={meta}
                    page={page}
                    setPage={setPage}
                    loading={loading}
                    perPage={perPage}
                    onPerPageChange={(value) => {
                        setPerPage(Number(value));
                        setPage(1);
                    }}
                    className="border-slate-200"
                />
            </section>

            {selected ? (
                <SubmissionDrawer
                    submission={selected}
                    notes={notes}
                    setNotes={setNotes}
                    working={workingId === selected.id}
                    onClose={() => setSelected(null)}
                    onSaveNotes={saveNotes}
                    canEditNotes={canEditEnquiries}
                    canChangeStatus={canChangeEnquiryStatus}
                    canDelete={canDeleteEnquiries}
                    onStatusChange={(nextStatus) => updateSubmission(selected.id, { status: nextStatus }, `Marked as ${nextStatus}.`)}
                    onDelete={() => removeRow(selected)}
                    crmStatus={crmStatus}
                    crmWorking={crmWorking}
                    canCreateLead={can('crm-leads-create')}
                    onConvertToLead={convertToLead}
                />
            ) : null}

            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />
        </div>
    );
}

function SummaryCard({ icon: Icon, label, value, tone }) {
    const tones = {
        blue: 'bg-blue-50 text-blue-600',
        amber: 'bg-amber-50 text-amber-600',
        emerald: 'bg-emerald-50 text-emerald-600',
    };

    return (
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${tones[tone]}`}><Icon size={20} /></span>
            <div className="min-w-0">
                <p className="truncate text-xs font-medium text-slate-500">{label}</p>
                <p className="mt-0.5 text-2xl font-bold text-slate-900">{value}</p>
            </div>
        </div>
    );
}

function LoadingRow() {
    return (
        <TableRow>
            {Array.from({ length: 7 }).map((_, index) => (
                <TableCell key={index}><div className="h-5 animate-pulse rounded bg-slate-100" /></TableCell>
            ))}
        </TableRow>
    );
}

function SubmissionRow({ item, working, selected, onSelect, onView, onDelete, canDelete }) {
    const identity = submissionIdentity(item);

    return (
        <TableRow className={item.status === 'unread' ? 'bg-blue-50/35' : ''}>
            <TableCell className="w-11 px-3 text-center"><Checkbox checked={selected} disabled={working} onCheckedChange={(checked) => onSelect(checked === true)} aria-label="Select enquiry" title="Select enquiry" /></TableCell>
            <TableCell>
                <div className="flex items-start gap-3">
                    <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-500">
                        <CircleUserRound size={18} />
                        {item.status === 'unread' ? <span className="absolute right-0 top-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-blue-500" /> : null}
                    </span>
                    <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-800">{identity.name}</p>
                        <p className="truncate text-xs text-slate-500">{identity.email || identity.phone || `Enquiry #${item.id}`}</p>
                    </div>
                </div>
            </TableCell>
            <TableCell>
                <p className="text-sm font-medium text-slate-700">{item.form_name || 'Contact Form'}</p>
                <p className="mt-0.5 max-w-52 truncate text-xs text-slate-400" title={sourceLabel(item)}>{sourceLabel(item)}</p>
            </TableCell>
            <TableCell>
                <p className="max-w-sm truncate text-sm text-slate-600" title={messagePreview(item.fields)}>{messagePreview(item.fields)}</p>
                <p className="mt-0.5 text-xs text-slate-400">{normalizedFields(item.fields).length} enquiry fields</p>
            </TableCell>
            <TableCell>
                <div className="flex items-center gap-1.5 text-sm text-slate-600"><CalendarClock size={14} className="text-slate-400" />{formatDate(item.created_at)}</div>
            </TableCell>
            <TableCell><StatusBadge status={item.status} /></TableCell>
            <TableCell className="text-right">
                <div className="flex justify-end gap-1.5">
                    <Button size="sm" variant="outline" disabled={working} onClick={() => onView(item.id)} title="View full enquiry"><Eye size={15} /></Button>
                    {canDelete && <Button size="sm" variant="outline" disabled={working} onClick={() => onDelete(item)} title="Delete enquiry" className="text-red-600 hover:bg-red-50 hover:text-red-700"><Trash2 size={15} /></Button>}
                </div>
            </TableCell>
        </TableRow>
    );
}

function StatusBadge({ status }) {
    const unread = status === 'unread';
    return (
        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${unread ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${unread ? 'bg-amber-500' : 'bg-emerald-500'}`} />
            {unread ? 'Unread' : 'Read'}
        </span>
    );
}

function SubmissionDrawer({
    submission,
    notes,
    setNotes,
    working,
    onClose,
    onSaveNotes,
    canEditNotes,
    canChangeStatus,
    canDelete,
    onStatusChange,
    onDelete,
    crmStatus,
    crmWorking,
    canCreateLead,
    onConvertToLead,
}) {
    const identity = submissionIdentity(submission);
    const fields = normalizedFields(submission.fields);
    const sourceUrl = safeExternalUrl(submission.source_url);
    const defaultLeadSubject = fieldText(findField(
        fields,
        ['subject', 'purpose', 'service', 'interested service'],
    ))
        || submission.form_name
        || 'Website enquiry';
    const [conversionOpen, setConversionOpen] = useState(false);
    const [leadSubject, setLeadSubject] = useState(defaultLeadSubject);
    const [assignedTo, setAssignedTo] = useState('');

    useEffect(() => {
        setConversionOpen(false);
        setLeadSubject(defaultLeadSubject);
        setAssignedTo('');
    }, [defaultLeadSubject, submission.id]);

    const confirmConversion = async () => {
        const converted = await onConvertToLead({
            subject: leadSubject.trim() || defaultLeadSubject,
            assigned_to: assignedTo || null,
        });

        if (converted) setConversionOpen(false);
    };

    return (
        <Sheet open onOpenChange={(open) => { if (!open) onClose(); }}>
            <SheetContent
                side="right"
                className="h-screen w-[min(768px,100vw)] max-w-full gap-0 overflow-hidden bg-slate-50 p-0 sm:max-w-none"
                onOpenAutoFocus={(event) => event.preventDefault()}
            >
                <SheetHeader className="shrink-0 border-b border-slate-200 bg-white px-5 py-4 pr-12 text-left sm:px-6">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <SheetTitle className="truncate text-lg font-bold text-slate-900">Enquiry #{submission.id}</SheetTitle>
                        <StatusBadge status={submission.status} />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                        <SheetDescription>{submission.form_name || 'Contact Form'}</SheetDescription>
                        <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                            <CalendarClock size={13} />Received {formatDate(submission.created_at)}
                        </span>
                    </div>
                </SheetHeader>

                <div className="flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
                    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                        <div className="mb-4 flex items-center gap-2">
                            <MessageSquareText size={17} className="text-blue-600" />
                            <h3 className="font-semibold text-slate-800">Submitted Information</h3>
                            <span className="ml-auto rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500">{fields.length} fields</span>
                        </div>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            {fields.length ? fields.map((field, index) => (
                                <FieldCard key={`${field?.key || 'field'}-${index}`} field={field} />
                            )) : (
                                <p className="col-span-full rounded-lg bg-slate-50 p-4 text-sm text-slate-500">No submitted fields are available.</p>
                            )}
                        </div>
                    </section>

                    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                        <div className="mb-4 flex items-center gap-2"><MonitorSmartphone size={17} className="text-blue-600" /><h3 className="font-semibold text-slate-800">Visit Details</h3></div>
                        <div className="grid grid-cols-1 gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
                            <div className="sm:col-span-2">
                                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Submitted From</p>
                                {sourceUrl ? (
                                    <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex max-w-full items-center gap-1 break-all text-sm font-medium text-blue-600 hover:underline">
                                        {submission.source_url}<ExternalLink size={13} className="shrink-0" />
                                    </a>
                                ) : <p className="mt-1 text-slate-500">Not available</p>}
                            </div>
                            <MetaItem label="Language" value={submission.locale?.toUpperCase() || submission.visitor_location?.browser_language} />
                            <MetaItem label="Timezone" value={submission.visitor_location?.timezone} />
                            <MetaItem label="Approx. Location" value={identity.location}  />
                            <MetaItem label="IP Address" value={submission.submitted_from_ip} />
                            <div className="sm:col-span-2">
                                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Device / Browser</p>
                                <p className="mt-1 break-words text-slate-600">{submission.user_agent || 'Not available'}</p>
                            </div>
                        </div>
                    </section>

                    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                        <div className="mb-3 flex items-center gap-2"><FileText size={17} className="text-blue-600" /><h3 className="font-semibold text-slate-800">Internal Notes</h3></div>
                        <textarea
                            value={notes}
                            onChange={(event) => setNotes(event.target.value)}
                            disabled={!canEditNotes}
                            rows={4}
                            maxLength={5000}
                            placeholder="Add follow-up notes for your team..."
                            className="w-full resize-y rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                        />
                        <div className="mt-2 flex items-center justify-between gap-3">
                            <span className="text-xs text-slate-400">{notes.length}/5000</span>
                            {canEditNotes && <Button size="sm" onClick={onSaveNotes} disabled={working}><Check size={14} className="mr-1.5" />Save Notes</Button>}
                        </div>
                    </section>
                </div>

                <SheetFooter className="flex-row flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-4 sm:px-6">
                    {canDelete ? <Button variant="outline" onClick={onDelete} disabled={working} className="text-red-600 hover:bg-red-50 hover:text-red-700"><Trash2 size={15} className="mr-2" />Delete</Button> : <span />}
                    <div className="flex flex-wrap justify-end gap-2">
                        {canChangeStatus && (
                            <Button
                                variant="outline"
                                onClick={() => onStatusChange(submission.status === 'unread' ? 'read' : 'unread')}
                                disabled={working}
                                title={submission.status === 'unread' ? 'Mark this enquiry as read' : 'Return this enquiry to the unread inbox'}
                            >
                                {submission.status === 'unread' ? 'Mark as Read' : 'Mark as Unread'}
                            </Button>
                        )}
                        <CrmLeadFooterAction
                            status={crmStatus}
                            working={crmWorking}
                            canCreate={canCreateLead}
                            onConvert={() => setConversionOpen(true)}
                        />
                    </div>
                </SheetFooter>

                <LeadConversionDialog
                    open={conversionOpen}
                    identity={identity}
                    subject={leadSubject}
                    assignedTo={assignedTo}
                    working={crmWorking}
                    onOpenChange={(open) => { if (!crmWorking) setConversionOpen(open); }}
                    onSubjectChange={setLeadSubject}
                    onAssignedToChange={setAssignedTo}
                    onConfirm={confirmConversion}
                />
            </SheetContent>
        </Sheet>
    );
}

function LeadConversionDialog({
    open,
    identity,
    subject,
    assignedTo,
    working,
    onOpenChange,
    onSubjectChange,
    onAssignedToChange,
    onConfirm,
}) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="w-[min(560px,calc(100vw-2rem))] gap-0 overflow-hidden p-0">
                <DialogHeader className="border-b border-slate-200 px-5 py-4 text-left">
                    <DialogTitle className="flex items-center gap-2 text-lg">
                        <span className="grid size-9 place-items-center rounded-lg bg-blue-50 text-blue-600">
                            <BriefcaseBusiness size={17} />
                        </span>
                        Convert Enquiry to Lead
                    </DialogTitle>
                    <DialogDescription>
                        Review the customer information before creating or matching a CRM lead.
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-5 px-5 py-5">
                    <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2">
                        <ConversionPreview label="Customer" value={identity.name} />
                        <ConversionPreview label="Email" value={identity.email || 'Not provided'} />
                        <ConversionPreview label="Phone" value={identity.phone || 'Not provided'} className="sm:col-span-2" />
                    </div>

                    <label className="block space-y-1.5">
                        <span className="text-sm font-semibold text-slate-800">Lead subject</span>
                        <input
                            type="text"
                            value={subject}
                            maxLength={255}
                            onChange={(event) => onSubjectChange(event.target.value)}
                            placeholder="What is this customer interested in?"
                            className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                        />
                        <span className="text-xs text-slate-500">Used as the lead title. Customer details remain linked to the original enquiry.</span>
                    </label>

                    <div className="space-y-1.5">
                        <div>
                            <p className="text-sm font-semibold text-slate-800">Assign new lead <span className="font-normal text-slate-400">(optional)</span></p>
                            <p className="mt-0.5 text-xs text-slate-500">Existing matched leads keep their current owner. Leave empty to use the CRM default.</p>
                        </div>
                        <StaffSelect
                            value={assignedTo}
                            onChange={(value) => onAssignedToChange(value || '')}
                            disabled={working}
                        />
                    </div>

                    <div className="rounded-lg border border-blue-100 bg-blue-50/70 px-3 py-2.5 text-xs leading-5 text-blue-700">
                        If the email or phone already belongs to a lead, this enquiry will safely link to that existing lead instead of creating a duplicate.
                    </div>
                </div>

                <DialogFooter className="border-t border-slate-200 bg-slate-50/70 px-5 py-4">
                    <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={working}>Cancel</Button>
                    <Button type="button" onClick={onConfirm} disabled={working || !subject.trim()}>
                        {working ? <LoaderCircle size={15} className="mr-2 animate-spin" /> : <BriefcaseBusiness size={15} className="mr-2" />}
                        Confirm Conversion
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function ConversionPreview({ label, value, className = '' }) {
    return (
        <div className={className}>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
            <p className="mt-1 break-words text-sm font-medium text-slate-700">{value}</p>
        </div>
    );
}

function CrmLeadFooterAction({ status, working, canCreate, onConvert }) {
    if (!status?.available || status?.error) return null;

    if (status.linked && status.lead) {
        return (
            <Button
                type="button"
                title="Open the linked CRM lead"
                onClick={() => window.location.assign(`/admin/crm/leads/${status.lead.id}`)}
            >
                <BriefcaseBusiness size={15} className="mr-2" />View Lead<ExternalLink size={14} className="ml-1.5" />
            </Button>
        );
    }

    if (!canCreate || !status.conversion_allowed) return null;

    return (
        <Button type="button" onClick={onConvert} disabled={working} title="Convert this enquiry into a CRM lead">
            {working ? <LoaderCircle size={15} className="mr-2 animate-spin" /> : <BriefcaseBusiness size={15} className="mr-2" />}
            Convert to Lead
        </Button>
    );
}

function FieldCard({ field }) {
    const value = fieldText(field);
    const type = String(field?.type || 'text').toLowerCase();
    const isWide = ['textarea'].includes(type) || value.length > 90;
    const href = type === 'email' && value ? `mailto:${value}` : type === 'tel' && value ? `tel:${value}` : null;
    const externalUrl = type === 'url' ? safeExternalUrl(value) : null;

    return (
        <div className={`min-w-0 rounded-lg border border-slate-200 bg-slate-50/70 p-3 ${isWide ? 'sm:col-span-2' : ''}`}>
            <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-blue-600">{field?.label || field?.key || 'Field'}</p>
            {href || externalUrl ? (
                <a href={href || externalUrl} target={externalUrl ? '_blank' : undefined} rel={externalUrl ? 'noopener noreferrer' : undefined} className="mt-1.5 block break-words text-sm font-medium leading-6 text-blue-700 hover:underline">
                    {value}
                </a>
            ) : (
                <p className={`mt-1.5 break-words text-sm leading-6 ${value ? 'text-slate-700' : 'italic text-slate-400'}`}>{value || 'Not provided'}</p>
            )}
        </div>
    );
}

function MetaItem({ label, value }) {
    return (
        <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</p>
            <p className="mt-1 break-words text-slate-600">{value || 'Not available'}</p>
        </div>
    );
}
