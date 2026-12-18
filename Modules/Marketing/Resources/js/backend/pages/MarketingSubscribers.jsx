import { Download, Mail, Pencil, Trash2, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';

import BulkActions from '@backend/components/bulk-actions/BulkActions';
import DataTable, { DataTableCell, DataTableRow } from '@backend/components/table/DataTable';
import DataTableFilters from '@backend/components/table/DataTableFilters';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import { Button } from '@backend/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@backend/components/ui/dialog';
import useBulkSelection from '@backend/hooks/useBulkSelection';
import useCan from '@backend/hooks/useCan';
import { ConfirmAlertModal, useConfirmAlertModalHook } from '@backend/modal/ConfirmAlertModal';
import { formatDateTime } from '@backend/utils/adminDateTimeFormat';
import { toastNotify } from '@backend/utils/toast';

import { Field, fieldClass, PageHeader, textareaClass } from '../components/MarketingComponents';
import { marketingService } from '../services/marketingService';

const initialFilters = { search: '', status: '', per_page: 20 };
const filterFields = [
    { name: 'search', label: 'Search', type: 'text', placeholder: 'Search name or email' },
    { name: 'status', label: 'Subscription status', type: 'select', placeholder: 'All statuses', options: [ { value: 'subscribed', label: 'Subscribed' }, { value: 'unsubscribed', label: 'Unsubscribed' }] },
];

export default function MarketingSubscribers() {
    const can = useCan();
    const confirm = useConfirmAlertModalHook();
    const [filters, setFilters] = useState(initialFilters);
    const [applied, setApplied] = useState(initialFilters);
    const [page, setPage] = useState(1);
    const [rows, setRows] = useState([]);
    const selection = useBulkSelection(rows);
    const [meta, setMeta] = useState({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [refresh, setRefresh] = useState(0);
    const [dialog, setDialog] = useState('');
    const [editing, setEditing] = useState(null);
    const [form, setForm] = useState({ name: '', email: '', emails: '', confirmed_consent: false });
    const [saving, setSaving] = useState(false);
    const [exporting, setExporting] = useState(false);
    const [importPreview, setImportPreview] = useState(null);
    const key = JSON.stringify(applied);
    useEffect(() => {
        let active = true;
        setLoading(true); setError('');
        marketingService.subscribers({ ...JSON.parse(key), page }).then((response) => {
            if (!active) return;
            setRows(response.data?.data?.items || []); setMeta(response.data?.data?.meta || {});
            const lastPage = response.data?.data?.meta?.last_page || 1;
            if (page > lastPage) setPage(lastPage);
        }).catch((failure) => { if (active) setError(failure.response?.data?.message || 'Unable to load subscribers.'); }).finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [key, page, refresh]);
    const open = (mode, row = null) => { setDialog(mode); setEditing(row); setError(''); setImportPreview(null); setForm({ name: row?.name || '', email: row?.email || '', emails: '', confirmed_consent: false }); };
    const save = async (event) => {
        event.preventDefault(); if (saving) return;
        const emails = dialog === 'import' ? form.emails.split(/[\s,;]+/).filter(Boolean) : [form.email];
        if (!emails.length || emails.length > 1000) { setError('Enter between 1 and 1,000 email addresses.'); return; }
        setSaving(true); setError('');
        try {
            if (dialog === 'edit') {
                await marketingService.updateSubscriber(editing.id, { name: form.name, email: form.email });
                toastNotify.success('Subscriber updated.');
            } else {
                const preview = dialog === 'import' && !importPreview;
                const response = await marketingService.importSubscribers({ emails, name: dialog === 'add' ? form.name : undefined, confirmed_consent: form.confirmed_consent, preview });
                const result = response.data?.data || {};
                if (preview) { setImportPreview(result); return; }
                toastNotify.success(String(result.added || 0) + ' added, ' + String(result.skipped || 0) + ' existing addresses skipped.');
            }
            setDialog(''); setRefresh((v) => v + 1);
        } catch (failure) { setError(Object.values(failure.response?.data?.errors || {}).flat().join(' ') || failure.response?.data?.message || 'Unable to save subscribers.'); }
        finally { setSaving(false); }
    };
    const remove = async (row) => {
        const accepted = await confirm.configAlertModal({ title: 'Delete subscriber', message: 'Permanently delete ' + row.email + '? This cannot be undone.', type: 'danger', confirmText: 'Delete', cancelText: 'Cancel' });
        if (!accepted) return;
        try { await marketingService.deleteSubscriber(row.id); selection.clearSelection(); setRefresh((v) => v + 1); toastNotify.success('Subscriber deleted.'); }
        catch (failure) { toastNotify.error(failure.response?.data?.message || 'Unable to delete subscriber.'); }
        finally { confirm.handleAlertClose(); }
    };
    const bulkActions = [
        { key: 'unsubscribe', label: 'Unsubscribe', permission: 'marketing-subscribers-edit', confirm: (count) => 'Stop newsletter emails to ' + count + ' selected subscribers?' },
        { key: 'delete', label: 'Delete', permission: 'marketing-subscribers-delete', variant: 'danger', icon: Trash2, confirm: (count) => 'Permanently delete ' + count + ' selected subscribers? This cannot be undone.' },
    ].map((action) => ({ ...action, handler: async ({ selectedIds }) => {
        try {
            await marketingService.bulkSubscribers(action.key, selectedIds);
            setRefresh((v) => v + 1);
            toastNotify.success(action.key === 'delete' ? 'Selected subscribers deleted.' : 'Selected subscribers unsubscribed.');
        } catch (failure) { toastNotify.error(failure.response?.data?.message || 'Unable to update subscribers.'); throw failure; }
    } }));
    const unsubscribe = async (row) => {
        const accepted = await confirm.configAlertModal({ title: 'Unsubscribe', message: 'Stop newsletter emails to ' + row.email + '?', type: 'warning', confirmText: 'Unsubscribe', cancelText: 'Cancel' });
        if (!accepted) return;
        try { await marketingService.unsubscribeSubscriber(row.id); setRefresh((v) => v + 1); toastNotify.success('Subscriber unsubscribed.'); }
        catch (failure) { toastNotify.error(failure.response?.data?.message || 'Unable to unsubscribe.'); }
        finally { confirm.handleAlertClose(); }
    };
    const download = async () => {
        setExporting(true);
        try {
            const response = await marketingService.exportSubscribers(applied);
            const url = URL.createObjectURL(response.data); const anchor = document.createElement('a');
            anchor.href = url; anchor.download = 'newsletter-subscribers.csv'; anchor.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch { toastNotify.error('Unable to export subscribers.'); }
        finally { setExporting(false); }
    };
    return <div className="space-y-5 bg-slate-50/70 p-4 md:p-6">
        <PageHeader title="Newsletter subscribers" description="Manage website subscribers and use them in email campaigns. Unsubscribed addresses stay excluded." icon={Mail} action={can('marketing-subscribers-create') ? () => open('add') : undefined} actionLabel="Add subscriber" />
        <div className="flex flex-wrap justify-end gap-2">
            {can('marketing-subscribers-create') ? <Button variant="outline" onClick={() => open('import')} title="Import email addresses"><Upload size={15} />Import emails</Button> : null}
            {can('marketing-subscribers-export') ? <Button variant="outline" disabled={exporting} onClick={download} title="Export current results as CSV"><Download size={15} />{exporting ? 'Exporting...' : 'Export CSV'}</Button> : null}
        </div>
        <DataTableFilters title="Find subscribers" fields={filterFields} filters={filters} setFilters={setFilters} manual={false} onSearch={(values) => { setApplied(values); setPage(1); }} />
        {error && !dialog ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}
        <BulkActions actions={bulkActions} selectedIds={selection.selectedIds} onClear={selection.clearSelection} onCompleted={selection.clearSelection} can={can} entityName="subscriber" />
        <DataTable columns={['Name', 'Email', 'Status', 'Subscribed', 'Unsubscribed', 'Actions']} data={rows} loading={loading} selection={can('marketing-subscribers-edit') || can('marketing-subscribers-delete') ? { ...selection, disabled: loading, entityName: 'subscriber' } : undefined} notFoundMessage="No subscribers found. Website signups will appear here." rowKey="id" renderRow={(row) => <DataTableRow key={row.id}>
            <DataTableCell>{row.name || '-'}</DataTableCell><DataTableCell className="break-all">{row.email}</DataTableCell>
            <DataTableCell><span className={'rounded-full px-2 py-1 text-xs ' + (row.status === 'subscribed' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600')}>{row.status === 'subscribed' ? 'Subscribed' : 'Unsubscribed'}</span></DataTableCell>
            <DataTableCell>{formatDateTime(row.subscribed_at)}</DataTableCell><DataTableCell>{row.unsubscribed_at ? formatDateTime(row.unsubscribed_at) : '-'}</DataTableCell>
            <DataTableCell><div className="flex flex-wrap gap-1">
                {can('marketing-subscribers-edit') ? <Button size="sm" variant="outline" onClick={() => open('edit', row)} title="Edit subscriber"><Pencil size={14} /></Button> : null}
                {row.status === 'subscribed' && can('marketing-subscribers-edit') ? <Button size="sm" variant="outline" onClick={() => unsubscribe(row)} title="Unsubscribe this address">Unsubscribe</Button> : null}
                {can('marketing-subscribers-delete') ? <Button size="sm" variant="outline" onClick={() => remove(row)} title="Delete subscriber" className="text-red-600"><Trash2 size={14} /></Button> : null}
            </div></DataTableCell>
        </DataTableRow>} />
        <DataTablePagination perPageOptions={[20, 50, 100]} meta={meta} page={page} setPage={setPage} loading={loading} perPage={applied.per_page} onPerPageChange={(value) => { setFilters((v) => ({ ...v, per_page: value })); setApplied((v) => ({ ...v, per_page: value })); setPage(1); }} />
        <Dialog open={Boolean(dialog)} onOpenChange={(value) => { if (!saving && !value) { setDialog(''); setError(''); } }}><DialogContent><DialogHeader><DialogTitle>{dialog === 'import' ? 'Import email addresses' : dialog === 'edit' ? 'Edit subscriber' : 'Add subscriber'}</DialogTitle></DialogHeader>
            <form className="space-y-4" onSubmit={save}>
                {dialog === 'import' ? <Field label="Email addresses" hint="Paste one address per line, or separate with commas. Maximum 1,000 per import. Existing addresses and opt-outs are preserved." required><textarea className={textareaClass} required disabled={saving} maxLength={255000} value={form.emails} onChange={(e) => { setForm({ ...form, emails: e.target.value }); setImportPreview(null); }} placeholder="neyamulkn@gmail.com" /></Field> : <>
                    <Field label="Name"><input className={fieldClass} value={form.name} maxLength={120} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
                    <Field label="Email address" required hint={dialog === 'edit' && editing?.status === 'unsubscribed' ? 'This address has unsubscribed. Add a new subscriber to use a different address.' : undefined}><input className={fieldClass} type="email" required readOnly={dialog === 'edit' && editing?.status === 'unsubscribed'} maxLength={254} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
                </>}
                {dialog !== 'edit' ? <label className="flex items-start gap-2 text-sm"><input className="mt-1" type="checkbox" required checked={form.confirmed_consent} onChange={(e) => setForm({ ...form, confirmed_consent: e.target.checked })} />These contacts agreed to receive our newsletter.</label> : null}
                {error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}
                {dialog === 'import' && importPreview ? <div className="space-y-2 rounded-lg border border-blue-100 bg-blue-50 p-3 text-sm">
                    <p className="font-medium">Review before importing - nothing saved yet</p>
                    <p>{importPreview.new} new addresses; {importPreview.existing} existing addresses will be skipped.</p>
                    <p>{importPreview.duplicates} repeated entries in this list will be ignored. Unsubscribed addresses stay unsubscribed.</p>
                    {importPreview.skipped_addresses?.length ? <p className="max-h-24 overflow-y-auto break-all text-xs">Skipped: {importPreview.skipped_addresses.join(', ')}</p> : null}
                </div> : null}
                <Button type="submit" disabled={saving}>{saving ? 'Processing...' : dialog === 'import' ? importPreview ? 'Confirm & Import' : 'Check List & Continue' : dialog === 'edit' ? 'Save changes' : 'Add subscriber'}</Button>
            </form>
        </DialogContent></Dialog>
        <ConfirmAlertModal {...confirm} />
    </div>;
}
