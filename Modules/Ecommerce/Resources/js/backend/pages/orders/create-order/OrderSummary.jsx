import { Loader2, ReceiptText } from 'lucide-react';

import { Button } from '@backend/components/ui/button';
import { formatCurrency } from '@backend/utils/currencyFormat';

import { inputClass } from './CreateOrderSection';
import { PaymentFields } from './DeliveryPaymentSection';

function SummaryRow({ label, value, muted = false, negative = false, strong = false }) {
    return (
        <div className={'flex items-center justify-between gap-3 text-sm ' + (strong ? 'font-semibold text-slate-950' : muted ? 'text-slate-500' : 'text-slate-700')}>
            <span>{label}</span>
            <span className={negative ? 'text-emerald-700' : ''}>{negative && Number(value) > 0 ? '−' : ''}{value}</span>
        </div>
    );
}

function AmountInputRow({ label, value, error, onChange }) {
    return (
        <div>
            <div className={'flex items-center justify-between gap-3'}>
                <span className={'min-w-0 flex-1 text-sm text-slate-600'}>{label}</span>
                <div className={'w-24 shrink-0'}>
                    <input
                        type={'number'}
                        aria-label={label + ' amount'}
                        min={'0'}
                        step={'0.01'}
                        placeholder={'0.00'}
                        className={inputClass + ' h-8 px-2 py-1 text-right text-xs'}
                        value={value}
                        onChange={(event) => onChange(event.target.value)}
                    />
                </div>
            </div>
            {error ? <p className={'mt-1 text-right text-xs text-rose-600'}>{error}</p> : null}
        </div>
    );
}

const paymentStatusTone = {
    unpaid: 'bg-amber-100 text-amber-700',
    partial: 'bg-sky-100 text-sky-700',
    paid: 'bg-emerald-100 text-emerald-700',
};

export default function OrderSummary({
    currency,
    quote,
    canDiscount,
    canConfirm,
    createConfirmed,
    discountType,
    discountValue,
    taxTotal,
    paymentMode,
    paymentFee,
    paymentMethod,
    receivedAmount,
    paymentReference,
    paymentDetails,
    paymentNote,
    codAvailable,
    errors,
    loading,
    submitting,
    disabled,
    error,
    onChange,
    onPaymentModeChange,
    onSubmit,
}) {
    const money = (value) => formatCurrency(value || 0, currency);
    const paymentStatus = quote?.payment_status || 'unpaid';

    return (
        <aside className={'rounded-xl border border-slate-200 bg-white shadow-sm xl:sticky xl:top-5 xl:max-h-[calc(100vh-2.5rem)] xl:overflow-y-auto'}>
            <header className={'flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4'}>
                <div className={'flex items-center gap-3'}>
                    <span className={'grid size-9 place-items-center rounded-lg bg-blue-50 text-blue-600'}><ReceiptText size={18} /></span>
                    <div>
                        <h2 className={'font-semibold text-slate-900'}>Order summary</h2>
                        <p className={'text-xs text-slate-500'}>{quote?.items?.length || 0} product line(s)</p>
                    </div>
                </div>
                <span className={'rounded-full px-2.5 py-1 text-xs font-semibold capitalize ' + (paymentStatusTone[paymentStatus] || paymentStatusTone.unpaid)}>{paymentStatus}</span>
            </header>

            <div className={'space-y-4 p-5'}>
                <div className={'space-y-3'}>
                    <SummaryRow label={'Subtotal'} value={money(quote?.subtotal)} />
                    {canDiscount ? (
                        <div className={'flex items-center gap-2'}>
                            <span className={'min-w-0 flex-1 text-sm text-slate-600'}>Discount</span>
                            <div className={'w-20 shrink-0'}>
                                <select
                                    aria-label={'Discount method'}
                                    className={inputClass + ' h-8 px-2 py-1 text-xs'}
                                    value={discountType}
                                    onChange={(event) => onChange('discount_type', event.target.value)}
                                >
                                    <option value={'fixed'}>Fixed</option>
                                    <option value={'percentage'}>%</option>
                                </select>
                            </div>
                            <div className={'w-24 shrink-0'}>
                                <input
                                    type={'number'}
                                    aria-label={'Discount value'}
                                    min={'0'}
                                    step={'0.01'}
                                    placeholder={'0.00'}
                                    className={inputClass + ' h-8 px-2 py-1 text-right text-xs'}
                                    value={discountValue}
                                    onChange={(event) => onChange('discount_value', event.target.value)}
                                />
                            </div>
                        </div>
                    ) : null}
                    <SummaryRow label={'Shipping'} value={money(quote?.shipping_total)} muted />
                    {paymentMode === 'cash_on_delivery' ? (
                        <AmountInputRow label={'COD charge'} value={paymentFee ?? quote?.suggested_payment_fee ?? ''} error={errors.payment_fee} onChange={(value) => onChange('payment_fee', value)} />
                    ) : null}
                    <AmountInputRow label={'Tax / VAT'} value={taxTotal} error={errors.tax_total} onChange={(value) => onChange('tax_total', value)} />
                </div>

                <div className={'border-y border-slate-200 py-4'}>
                    <SummaryRow label={'Total'} value={money(quote?.grand_total)} strong />
                    {paymentStatus !== 'paid' ? (
                        <>
                            <div className={'mt-2'}><SummaryRow label={'Received'} value={money(quote?.received_amount)} muted /></div>
                            <div className={'mt-2'}><SummaryRow label={'Due'} value={money(quote?.due_amount)} strong /></div>
                        </>
                    ) : null}
                </div>

                <div className={'space-y-4 border-b border-slate-200 pb-5'}>
                    <div>
                        <h3 className={'text-sm font-semibold text-slate-900'}>Payment</h3>
                        <p className={'mt-0.5 text-xs text-slate-500'}>Choose when and how payment will be collected.</p>
                    </div>
                    <PaymentFields
                        paymentMode={paymentMode}
                        paymentMethod={paymentMethod}
                        receivedAmount={receivedAmount}
                        paymentReference={paymentReference}
                        paymentDetails={paymentDetails}
                        paymentNote={paymentNote}
                        totalAmount={quote?.grand_total}
                        codAvailable={codAvailable}
                        errors={errors}
                        onModeChange={onPaymentModeChange}
                        onChange={onChange}
                    />
                </div>

                {loading ? <p className={'flex items-center justify-center gap-2 text-xs text-slate-500'}><Loader2 size={14} className={'animate-spin'} />Updating total...</p> : null}
                {error ? <p className={'rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700'}>{error}</p> : null}

                <div className={'space-y-3'}>
                    {canConfirm ? (
                        <label className={'flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 transition hover:border-slate-300'}>
                            <input className={'mt-1 size-4 accent-blue-600'} type={'checkbox'} checked={createConfirmed} onChange={(event) => onChange('create_confirmed', event.target.checked)} />
                            <span className={'min-w-0 flex-1'}>
                                <span className={'flex items-center justify-between gap-2'}>
                                    <span className={'text-sm font-medium text-slate-800'}>Customer already confirmed</span>
                                    <span className={'rounded-full px-2 py-0.5 text-[11px] font-semibold ' + (createConfirmed ? 'bg-blue-100 text-blue-700' : 'bg-amber-100 text-amber-700')}>
                                        {createConfirmed ? 'Confirmed' : 'Pending'}
                                    </span>
                                </span>
                                <span className={'mt-0.5 block text-xs leading-5 text-slate-500'}>
                                    {createConfirmed ? 'Create with Confirmed status.' : 'Create with Pending status.'}
                                </span>
                            </span>
                        </label>
                    ) : null}
                    <Button className={'w-full'} type={'button'} onClick={onSubmit} disabled={disabled || loading || submitting}>
                        {submitting ? <Loader2 size={16} className={'mr-2 animate-spin'} /> : null}
                        Create order
                    </Button>
                </div>
            </div>
        </aside>
    );
}
