import { ArrowDownLeft, ArrowUpRight, Coins, Loader2, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';

import InputSelect from '@backend/components/input/InputSelect';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import { Button } from '@backend/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@backend/components/ui/dialog';
import { Input } from '@backend/components/ui/input';
import { Label } from '@backend/components/ui/label';
import { customerService } from '@backend/services/customerService';
import { formatCurrency } from '@backend/utils/currencyFormat';
import { toastNotify } from '@backend/utils/toast';
import { formatDateTime as adminFormatDateTime } from "@backend/utils/adminDateTimeFormat";

const EMPTY_FORM = { type: 'credit', amount: '', note: '' };

const formatDateTime = (value) => value
    ? adminFormatDateTime(value)
    : '—';

export default function StoreCreditTab({ customerId, customerName, canAdjust }) {
    const [statement, setStatement] = useState({ balance: '0.00', currency: null, transactions: [], meta: {} });
    const [loading, setLoading] = useState(true);
    const [page, setPage] = useState(1);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [form, setForm] = useState(EMPTY_FORM);
    const [saving, setSaving] = useState(false);

    const loadStatement = async (requestedPage = page) => {
        setLoading(true);
        try {
            const data = await customerService.storeCredit(customerId, { page: requestedPage, per_page: 15 });
            setStatement(data);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || 'Unable to load Store Credit.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadStatement(page);
        // This request is intentionally scoped to the active customer and page.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [customerId, page]);

    const submitAdjustment = async () => {
        setSaving(true);
        try {
            const response = await customerService.adjustStoreCredit(customerId, {
                ...form,
                amount: Number(form.amount),
                currency: statement.currency,
            });
            toastNotify.success(response.message || 'Store Credit updated successfully.');
            setDialogOpen(false);
            setForm(EMPTY_FORM);
            if (page === 1) await loadStatement(1);
            else setPage(1);
        } catch (error) {
            const firstError = Object.values(error.response?.data?.errors || {}).flat()[0];
            toastNotify.error(firstError || error.response?.data?.message || 'Unable to update Store Credit.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 px-5 py-4">
                <div className="flex items-center gap-3">
                    <span className="flex size-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100">
                        <Coins className="size-5" />
                    </span>
                    <div>
                        <h3 className="text-sm font-semibold text-slate-900">Store Credit</h3>
                        <p className="mt-0.5 text-xs text-slate-500">Refund credit and manual balance adjustments for {customerName}.</p>
                    </div>
                </div>
                {canAdjust ? (
                    <Button type="button" size="sm" onClick={() => setDialogOpen(true)}>
                        <Plus className="size-4" /> Adjust balance
                    </Button>
                ) : null}
            </div>

            <div className="border-b border-slate-100 bg-gradient-to-r from-emerald-50/80 to-white px-5 py-5">
                <p className="text-xs font-medium uppercase tracking-wide text-emerald-700">Available balance</p>
                <p className="mt-1 text-3xl font-bold tabular-nums text-slate-950">
                    {formatCurrency(statement.balance, statement.currency)}
                </p>
                <p className="mt-1 text-xs text-slate-500">Usable at checkout when Store Credit payments are enabled.</p>
            </div>

            <div className="px-5 py-4">
                <h4 className="text-sm font-semibold text-slate-900">Transaction history</h4>
                <p className="mt-0.5 text-xs text-slate-500">Every credit and debit is recorded for audit and reconciliation.</p>
            </div>

            {loading ? (
                <div className="flex h-40 items-center justify-center gap-2 text-sm text-slate-500">
                    <Loader2 className="size-4 animate-spin" /> Loading transactions…
                </div>
            ) : statement.transactions?.length ? (
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[720px] text-sm">
                        <thead>
                            <tr className="border-y border-slate-100 bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                <th className="px-5 py-3">Transaction</th>
                                <th className="px-5 py-3">Note</th>
                                <th className="px-5 py-3">Created by</th>
                                <th className="px-5 py-3">Balance</th>
                                <th className="px-5 py-3 text-right">Amount</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {statement.transactions.map((transaction) => {
                                const isCredit = transaction.type === 'credit';
                                const Icon = isCredit ? ArrowDownLeft : ArrowUpRight;

                                return (
                                    <tr key={transaction.id} className="hover:bg-slate-50/60">
                                        <td className="px-5 py-3">
                                            <div className="flex items-center gap-2.5">
                                                <span className={`flex size-8 items-center justify-center rounded-lg ${isCredit ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                                                    <Icon className="size-4" />
                                                </span>
                                                <div>
                                                    <p className="font-medium text-slate-800">{isCredit ? 'Credit added' : 'Credit used'}</p>
                                                    <p className="text-xs text-slate-400">{formatDateTime(transaction.created_at)}</p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="max-w-xs px-5 py-3 text-slate-600">{transaction.description || '—'}</td>
                                        <td className="px-5 py-3 text-slate-600">{transaction.created_by?.name || 'System'}</td>
                                        <td className="px-5 py-3 tabular-nums text-slate-600">{formatCurrency(transaction.balance_after, statement.currency)}</td>
                                        <td className={`px-5 py-3 text-right font-semibold tabular-nums ${isCredit ? 'text-emerald-700' : 'text-amber-700'}`}>
                                            {isCredit ? '+' : '−'}{formatCurrency(transaction.amount, statement.currency)}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            ) : (
                <div className="px-5 pb-10 pt-6 text-center">
                    <Coins className="mx-auto size-8 text-slate-300" />
                    <p className="mt-2 text-sm font-medium text-slate-600">No Store Credit activity yet</p>
                    <p className="mt-1 text-xs text-slate-400">Refunds and manual adjustments will appear here.</p>
                </div>
            )}

            <DataTablePagination type="paginate" meta={statement.meta} page={page} setPage={setPage} loading={loading} />

            <Dialog open={dialogOpen} onOpenChange={(open) => !saving && setDialogOpen(open)}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Adjust Store Credit</DialogTitle>
                        <DialogDescription>
                            Add credit or correct the available balance. This action is permanently recorded.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4 py-2">
                        <div className="space-y-1.5">
                            <Label htmlFor="store-credit-type">Adjustment</Label>
                            <InputSelect
                                id="store-credit-type"
                                value={form.type}
                                onChange={(type) => setForm((current) => ({ ...current, type }))}
                                options={[
                                    { value: 'credit', label: 'Add Store Credit' },
                                    { value: 'debit', label: 'Deduct Store Credit' },
                                ]}
                            />
                        </div>
                        <Input
                            id="store-credit-amount"
                            label={`Amount (${statement.currency || ''})`}
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={form.amount}
                            onChange={(event) => setForm((current) => ({ ...current, amount: event.target.value }))}
                            required
                        />
                        <div className="space-y-1.5">
                            <Label htmlFor="store-credit-note" required>Reason / note</Label>
                            <textarea
                                id="store-credit-note"
                                rows={3}
                                maxLength={500}
                                value={form.note}
                                onChange={(event) => setForm((current) => ({ ...current, note: event.target.value }))}
                                placeholder="Example: Courtesy credit for delayed delivery"
                                className="w-full resize-none rounded-md border border-border bg-background px-3 py-2 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10"
                            />
                        </div>
                    </div>

                    <DialogFooter>
                        <Button type="button" variant="outline" disabled={saving} onClick={() => setDialogOpen(false)}>Cancel</Button>
                        <Button
                            type="button"
                            disabled={saving || Number(form.amount) <= 0 || !form.note.trim()}
                            onClick={submitAdjustment}
                        >
                            {saving ? <Loader2 className="size-4 animate-spin" /> : null}
                            {saving ? 'Saving…' : 'Save adjustment'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
