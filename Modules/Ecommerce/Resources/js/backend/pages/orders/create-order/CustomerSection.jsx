import { Mail, Phone, UserRound, UserRoundPlus, UsersRound } from 'lucide-react';

import CustomerSelect from '@backend/components/input/CustomerSelect';
import { Button } from '@backend/components/ui/button';

import CreateOrderSection, { Field, inputClass } from './CreateOrderSection';

export default function CustomerSection({
    mode,
    customer,
    customerId,
    walkInCustomer,
    errors,
    onMode,
    onCustomer,
    onWalkIn,
    onAddCustomer,
}) {
    const existing = mode === 'existing';

    return (
        <CreateOrderSection
            icon={UserRound}
            title={'Customer'}
            description={'Use an existing account or enter a guest / walk-in order.'}
            action={existing ? (
                <Button type={'button'} variant={'outline'} size={'sm'} onClick={onAddCustomer}>
                    <UserRoundPlus size={16} className={'mr-2'} /> New customer
                </Button>
            ) : null}
        >
            <div className={'mb-4 grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1'}>
                <button
                    type={'button'}
                    className={'flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition ' + (existing ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900')}
                    onClick={() => onMode('existing')}
                >
                    <UsersRound size={16} /> Existing customer
                </button>
                <button
                    type={'button'}
                    className={'flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition ' + (!existing ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900')}
                    onClick={() => onMode('walk_in')}
                >
                    <UserRound size={16} /> Guest / Walk-in
                </button>
            </div>

            {existing ? (
                <>
                    <CustomerSelect
                        endpoint={'/ecommerce/orders/customer-options'}
                        value={customerId ? String(customerId) : ''}
                        initialCustomer={customer}
                        status={''}
                        onChange={onCustomer}
                        placeholder={'Search name, phone, email or customer ID'}
                        triggerClassName={errors.customer_id ? 'border-rose-400' : ''}
                    />
                    {errors.customer_id ? <p className={'mt-1 text-xs text-rose-600'}>{errors.customer_id}</p> : null}

                    {customer ? (
                        <div className={'mt-4 rounded-lg border border-blue-100 bg-blue-50/60 p-4'}>
                            <div className={'font-semibold text-slate-900'}>{customer.name}</div>
                            <div className={'mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-600'}>
                                {customer.phone ? <span className={'flex items-center gap-1.5'}><Phone size={14} />{customer.phone}</span> : null}
                                {customer.email ? <span className={'flex items-center gap-1.5'}><Mail size={14} />{customer.email}</span> : null}
                                {customer.customer_code ? <span>{customer.customer_code}</span> : null}
                            </div>
                        </div>
                    ) : null}
                </>
            ) : (
                <>
                    <div className={'grid gap-4 md:grid-cols-2'}>
                        <Field label={'Customer name'} required error={errors['walk_in_customer.name']}>
                            <input
                                className={inputClass}
                                value={walkInCustomer.name}
                                onChange={(event) => onWalkIn('name', event.target.value)}
                                placeholder={'Enter customer name'}
                            />
                        </Field>
                        <Field label={'Phone'} required error={errors['walk_in_customer.phone']}>
                            <input
                                className={inputClass}
                                value={walkInCustomer.phone}
                                onChange={(event) => onWalkIn('phone', event.target.value)}
                                placeholder={'Enter phone number'}
                            />
                        </Field>
                        <Field label={'Email (optional)'} error={errors['walk_in_customer.email']} className={'md:col-span-2'}>
                            <input
                                type={'email'}
                                className={inputClass}
                                value={walkInCustomer.email}
                                onChange={(event) => onWalkIn('email', event.target.value)}
                                placeholder={'customer@example.com'}
                            />
                        </Field>
                    </div>
                </>
            )}
        </CreateOrderSection>
    );
}
