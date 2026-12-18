import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import AsyncSearchableSelect from '@backend/components/input/AsyncSearchableSelect';
import { Button } from '@backend/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@backend/components/ui/dialog';
import useCan from '@backend/hooks/useCan';
import { ROUTES } from '@backend/lib/routes';
import { expenseService } from '@backend/services/expenseService';
import { formatCurrency } from '@backend/utils/currencyFormat';
import { toastNotify } from '@backend/utils/toast';

export default function ExpenseBillingSection({ expense }) {
    const can = useCan();
    const navigate = useNavigate();
    const [open, setOpen] = useState(false);
    const [existing, setExisting] = useState(!can('invoices-create'));
    const [invoiceId, setInvoiceId] = useState('');
    const [saving, setSaving] = useState(false);
    const canBill = can('invoices-create') || can('invoices-edit');
    if (!expense.customer_id) return null;

    const submit = async () => {
        setSaving(true);
        try {
            const invoice = await expenseService.bill(expense.id, existing ? invoiceId : null);
            toastNotify.success(`Charge added to ${invoice.invoice_no}.${invoice.status === 'draft' ? ' Review and issue the draft invoice.' : ''}`);
            navigate(invoice.status === 'draft' && can('invoices-edit') ? ROUTES.invoice.edit(invoice.id) : ROUTES.invoice.details(invoice.id));
        } catch (error) {
            toastNotify.error(error.response?.data?.message || 'Unable to add the charge to an invoice.');
        } finally { setSaving(false); }
    };

    return <section className="rounded-lg border bg-white p-5 shadow-sm">
        <h2 className="font-bold">Customer Charge</h2>
        <p className="mt-2 text-sm text-slate-600">{expense.billing_status}</p>
        {expense.is_billable ? <p className="mt-1 font-semibold">{formatCurrency(expense.charge_amount, expense.currency)}</p> : <p className="mt-1 text-xs text-slate-400">This cost is covered by the business.</p>}
        {expense.billed_invoice ? <Link to={ROUTES.invoice.details(expense.billed_invoice.id)} title="View linked invoice" className="mt-3 inline-block text-sm font-semibold text-primary hover:underline">{expense.billed_invoice.invoice_no} · {expense.billed_invoice.status}</Link> : expense.billing_status === 'Ready to Invoice' && canBill ? <Button type="button" title="Add customer charge to an invoice" size="sm" className="mt-3" onClick={() => setOpen(true)}>Add to Invoice</Button> : null}
        <Dialog open={open} onOpenChange={(value) => { if (!saving) setOpen(value); }}>
            <DialogContent><DialogHeader><DialogTitle>Add to Invoice</DialogTitle></DialogHeader>
                <p className="text-sm text-slate-500">Add {formatCurrency(expense.charge_amount, expense.currency)} to an invoice. New invoices use the status selected in Expense Settings.</p>
                <select value={existing ? 'existing' : 'new'} disabled={saving} onChange={(event) => { setExisting(event.target.value === 'existing'); setInvoiceId(''); }} aria-label="Invoice destination" className="rounded-md border px-3 py-2 text-sm">
                    {can('invoices-create') ? <option value="new">Create New Invoice</option> : null}
                    {can('invoices-edit') ? <option value="existing">Use Existing Draft Invoice</option> : null}
                </select>
                {existing ? <AsyncSearchableSelect endpoint={`/expenses/${expense.id}/invoice-options`} value={invoiceId} onChange={setInvoiceId} valueKey="value" labelKey="label" limit={20} placeholder="Select draft invoice" searchPlaceholder="Search invoice number..." /> : null}
                <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={saving} title="Close invoice selection" onClick={() => setOpen(false)}>Cancel</Button><Button type="button" disabled={saving || (existing && !invoiceId)} title="Add this expense charge once" onClick={submit}>{saving ? 'Adding...' : 'Add to Invoice'}</Button></div>
            </DialogContent>
        </Dialog>
    </section>;
}
