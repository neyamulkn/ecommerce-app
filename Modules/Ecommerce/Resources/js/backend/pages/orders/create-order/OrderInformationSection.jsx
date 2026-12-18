import { ClipboardList } from 'lucide-react';

import StaffSelect from '@backend/components/input/StaffSelect';

import CreateOrderSection, { Field, inputClass } from './CreateOrderSection';

export default function OrderInformationSection({ sources, source, assignedTo, canAssign, customerNote, internalNote, errors, onChange }) {
    return (
        <CreateOrderSection icon={ClipboardList} title={'Order information'} description={'Track where the order came from and add useful notes.'}>
            <div className={'grid gap-4 md:grid-cols-2'}>
                <Field label={'Order source'} required error={errors.order_source} className={canAssign ? '' : 'md:col-span-2'}>
                    <select className={inputClass} value={source} onChange={(event) => onChange('order_source', event.target.value)}>
                        {(sources || []).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </select>
                </Field>
                {canAssign ? (
                    <Field label={'Assign staff'} error={errors.assigned_to}>
                        <StaffSelect
                            value={assignedTo}
                            onChange={(value) => onChange('assigned_to', value ? Number(value) : '')}
                        />
                        <span className={'mt-1 block text-xs text-slate-500'}>Optional. The selected staff member will be notified.</span>
                    </Field>
                ) : null}
                <Field label={'Customer note'} className={'md:col-span-2'}>
                    <textarea className={inputClass + ' min-h-20 resize-y'} value={customerNote} onChange={(event) => onChange('customer_note', event.target.value)} placeholder={'Visible with the order and useful for fulfilment'} />
                </Field>
                <Field label={'Internal note'} className={'md:col-span-2'}>
                    <textarea className={inputClass + ' min-h-20 resize-y'} value={internalNote} onChange={(event) => onChange('internal_note', event.target.value)} placeholder={'Only admins and staff can see this note'} />
                </Field>
            </div>
        </CreateOrderSection>
    );
}
