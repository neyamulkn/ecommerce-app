import { Clock3, CreditCard, MapPin, Truck } from 'lucide-react';

import LocationSelect from '@backend/components/input/LocationSelect';
import PaymentMethodSelect from '@backend/components/input/PaymentMethodSelect';

import CreateOrderSection, { Field, inputClass } from './CreateOrderSection';

export function DeliverySection({ address, courier, shippingTotal, suggestedShipping, requiresShipping, errors, onAddress, onChange }) {
    if (!requiresShipping) return null;

    return (
        <CreateOrderSection icon={MapPin} title={'Delivery'} description={'Confirm where and how this order will be delivered.'}>
            <div className={'grid gap-4 md:grid-cols-2'}>
                <div className={'md:col-span-2'}>
                    <h3 className={'text-sm font-semibold text-slate-900'}>Shipping address</h3>
                    <p className={'mt-0.5 text-xs text-slate-500'}>Where the customer will receive this order.</p>
                </div>
                <Field label={'Country'} error={errors['shipping_address.country_id']}>
                    <LocationSelect
                        type={'country'}
                        valueMode={'id'}
                        value={address.country_id ? String(address.country_id) : ''}
                        initialLocation={address.country_id ? { id: address.country_id, name: address.country } : null}
                        onChange={(id, location) => {
                            onAddress('country_id', id ? Number(id) : '');
                            onAddress('country', location?.name || '');
                        }}
                        clearable
                    />
                </Field>
                <Field label={'State / Province / Region'} error={errors['shipping_address.state']}>
                    <input className={inputClass} value={address.state || ''} onChange={(event) => onAddress('state', event.target.value)} placeholder={'e.g. Dhaka'} />
                </Field>
                <Field label={'City'} error={errors['shipping_address.city']}>
                    <input className={inputClass} value={address.city || ''} onChange={(event) => onAddress('city', event.target.value)} placeholder={'e.g. Dhaka'} />
                </Field>
                <Field label={'Postal code'} error={errors['shipping_address.postal_code']}>
                    <input className={inputClass} value={address.postal_code || ''} onChange={(event) => onAddress('postal_code', event.target.value)} placeholder={'e.g. 1216'} />
                </Field>
                <Field label={'Address'} required error={errors['shipping_address.address']} className={'md:col-span-2'}>
                    <textarea className={inputClass + ' min-h-20 resize-y'} value={address.address || ''} onChange={(event) => onAddress('address', event.target.value)} placeholder={'Street address, building, floor...'} />
                </Field>
                <Field label={'Courier / delivery partner'}>
                    <input className={inputClass} value={courier} onChange={(event) => onChange('courier', event.target.value)} placeholder={'Assign later or enter courier name'} />
                </Field>
                <Field label={'Shipping charge'} error={errors.shipping_total}>
                    <input type={'number'} min={'0'} step={'0.01'} className={inputClass} value={shippingTotal} onChange={(event) => onChange('shipping_total', event.target.value)} />
                    {suggestedShipping !== null && suggestedShipping !== undefined && Number(suggestedShipping) !== Number(shippingTotal) ? (
                        <button type={'button'} onClick={() => onChange('shipping_total', suggestedShipping)} className={'mt-1.5 text-xs font-semibold text-blue-600 hover:underline'}>
                            Use the shipping zone rate: {suggestedShipping}
                        </button>
                    ) : null}
                </Field>
            </div>
        </CreateOrderSection>
    );
}

const paymentModes = [
    {
        value: 'pay_later',
        label: 'Pay later',
        description: 'Create as unpaid',
        icon: Clock3,
    },
    {
        value: 'cash_on_delivery',
        label: 'Cash on delivery',
        description: 'Collect on delivery',
        icon: Truck,
    },
    {
        value: 'record_payment',
        label: 'Record payment',
        description: 'Full or partial',
        icon: CreditCard,
    },
];

export function PaymentFields({ paymentMode, paymentMethod, receivedAmount, paymentReference, paymentDetails, paymentNote, totalAmount, codAvailable, errors, onModeChange, onChange }) {
    const total = Number(totalAmount || 0);
    const received = Number(receivedAmount || 0);
    const paymentStatus = received >= total && total > 0 ? 'Paid' : 'Partial';

    return (
        <div className={'space-y-4'}>
            <div className={'grid grid-cols-3 gap-2'}>
                {paymentModes.map((mode) => {
                    const Icon = mode.icon;
                    const disabled = mode.value === 'cash_on_delivery' && !codAvailable;
                    const active = paymentMode === mode.value;

                    return (
                        <button
                            key={mode.value}
                            type={'button'}
                            disabled={disabled}
                            title={disabled ? 'Enable Cash on delivery in Payment Methods first.' : mode.label}
                            aria-pressed={active}
                            className={'rounded-lg border px-2 py-3 text-left transition ' + (active
                                ? 'border-blue-500 bg-blue-50 text-blue-700 ring-1 ring-blue-500'
                                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300') + (disabled ? ' cursor-not-allowed opacity-45' : '')}
                            onClick={() => onModeChange(mode.value)}
                        >
                            <Icon size={17} />
                            <span className={'mt-2 block text-xs font-semibold leading-4'}>{mode.label}</span>
                            <span className={'mt-0.5 block text-[11px] leading-4 text-slate-500'}>{mode.description}</span>
                        </button>
                    );
                })}
            </div>

            {paymentMode === 'pay_later' ? (
                <p className={'rounded-lg bg-slate-50 px-3 py-2.5 text-xs leading-5 text-slate-600'}>
                    No payment will be recorded. You can collect and record it from the order later.
                </p>
            ) : null}

            {paymentMode === 'cash_on_delivery' ? (
                <p className={'rounded-lg bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-800'}>
                    The order remains unpaid until cash is collected after delivery.
                </p>
            ) : null}

            {paymentMode === 'record_payment' ? (
                <>
                    <Field label={'Payment method'} required error={errors.payment_method}>
                        <PaymentMethodSelect
                            usage={'receive'}
                            value={paymentMethod}
                            className={inputClass}
                            error={Boolean(errors.payment_method)}
                            excludedValues={['cash_on_delivery']}
                            detailsValue={paymentDetails}
                            referenceValue={paymentReference}
                            onChange={(value) => onChange('payment_method', value)}
                            onDetailsChange={(value) => onChange('payment_details', value)}
                            onReferenceChange={(value) => onChange('payment_reference', value)}
                        />
                    </Field>
                    <Field label={'Amount received'} required error={errors.received_amount}>
                        <div className={'relative'}>
                            <input type={'number'} min={'0.01'} max={total || undefined} step={'0.01'} className={inputClass + ' pr-24'} value={receivedAmount} onChange={(event) => onChange('received_amount', event.target.value)} />
                            {total > 0 && received < total ? (
                                <button type={'button'} className={'absolute right-2 top-1/2 -translate-y-1/2 rounded-md px-2 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-50'} onClick={() => onChange('received_amount', String(total), true)}>
                                    Pay full
                                </button>
                            ) : null}
                        </div>
                        {received > 0 ? <span className={'mt-1.5 inline-flex rounded-full bg-sky-50 px-2 py-0.5 text-xs font-semibold text-sky-700'}>{paymentStatus}</span> : null}
                    </Field>
                    <Field label={'Payment note'}>
                        <textarea className={inputClass + ' min-h-20 resize-y'} value={paymentNote} onChange={(event) => onChange('payment_note', event.target.value)} placeholder={'Optional note about this payment'} />
                    </Field>
                </>
            ) : null}
        </div>
    );
}
