import { CalendarDays, ListChecks, Pencil, Plus, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';

import { BUSINESS_DAYS } from '@/shared/businessHours';

import ToggleControl from '@backend/builder/settings/controls/ToggleControl';
import { Button } from '@backend/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@backend/components/ui/dialog';
import { useValidatorHook } from '@backend/hooks/useValidatorHook';
import { formatDate } from '@backend/utils/adminDateTimeFormat';

import SettingsCard from './SettingsCard';

const name = day => day[0].toUpperCase() + day.slice(1);
const inputClass = 'w-full min-w-0 rounded-md border border-border bg-background px-2 py-1.5 text-sm text-foreground';

function TimeInputs({ row, label, onChange, required = false }) {
    if (row.closed) return null;
    return <div className="flex flex-wrap items-center gap-3">
        {['open', 'close'].map(field => <label key={field} className="text-xs text-muted-foreground">
            {field === 'open' ? 'Opens' : 'Closes'}
            <input type="time" name={required ? field : undefined} required={required} data-error={`Enter the ${field === 'open' ? 'opening' : 'closing'} time.`} aria-label={`${label} ${field === 'open' ? 'opening' : 'closing'} time`}
                value={row[field] || ''} onChange={event => onChange({ [field]: event.target.value })} className={`ml-2 ${inputClass}`} />
        </label>)}
        {row.open && row.close && row.close < row.open && <small className="text-muted-foreground">Closes the next day</small>}
    </div>;
}

function HolidayEditor({ editor, exceptions, timezone, onApply, onClose }) {
    const [draft, setDraft] = useState(() => ({ ...editor.row }));
    const fields = useRef(null);
    const { errors, setErrors, validateAllInputs } = useValidatorHook(fields, [draft.closed]);
    const update = changes => setDraft(current => ({ ...current, ...changes }));
    const apply = () => {
        const nextErrors = { ...validateAllInputs() };
        const end = draft.end_date || draft.date;
        if (draft.end_date && draft.end_date < draft.date) nextErrors.end_date = 'End date must be on or after the start date.';
        if (draft.date && exceptions.some((row, index) => index !== editor.index && draft.date <= (row.end_date || row.date) && end >= row.date)) {
            nextErrors.date = 'These dates overlap another holiday or special-hours entry.';
        }
        if (!draft.closed && draft.open && draft.open === draft.close) nextErrors.close = 'Opening and closing times must differ.';
        setErrors(nextErrors);
        if (!Object.keys(nextErrors).length) onApply(draft);
    };
    return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
        <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto">
            <DialogHeader>
                <DialogTitle>{editor.index === null ? 'Add office holiday' : 'Edit office holiday'}</DialogTitle>
                <DialogDescription>{draft.closed ? 'Your office will be closed on the selected dates.' : 'Your office will use these opening hours on the selected dates.'}</DialogDescription>
            </DialogHeader>
            <div ref={fields} className="space-y-4">
                <p className="text-xs text-muted-foreground">Timezone: {timezone}</p>
                <label className="block text-xs font-medium text-muted-foreground">Name (optional)
                    <input type="text" name="label" maxLength={100} placeholder="e.g. Office holiday" value={draft.label || ''} onChange={event => update({ label: event.target.value })} className={`mt-1 ${inputClass}`} /></label>
                <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-xs font-medium text-muted-foreground">Start date <span className="text-red-600">*</span>
                        <input type="date" name="date" required data-error="Choose a start date." value={draft.date} onChange={event => update({ date: event.target.value })} className={`mt-1 ${inputClass}`} /></label>
                    <label className="block text-xs font-medium text-muted-foreground">End date (optional)
                        <input type="date" name="end_date" min={draft.date || undefined} value={draft.end_date || ''} onChange={event => update({ end_date: event.target.value })} className={`mt-1 ${inputClass}`} /></label>
                </div>
                <p className="text-xs text-muted-foreground">One day? Leave the end date blank.</p>
                <ToggleControl label={draft.closed ? 'Closed' : 'Special hours'} checked={!draft.closed} onChange={open => update({ closed: !open })} />
                <TimeInputs row={draft} label="Holiday" required onChange={update} />
                {draft.closed && <p className="text-xs text-muted-foreground">Closed throughout the selected dates.</p>}
                {Object.entries(errors).map(([key, message]) => <p key={key} role="alert" className="text-sm text-red-600">{message}</p>)}
            </div>
            <DialogFooter>
                <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
                <Button type="button" onClick={apply}>{editor.index === null ? 'Add holiday' : 'Apply changes'}</Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>;
}

export default function BusinessHoursFields({ enabled, hours, timezone, errors, onEnabledChange, onChange, exceptions = [], onExceptionsChange, onTimezoneChange }) {
    const [bulkHours, setBulkHours] = useState(null);
    const [targets, setTargets] = useState([]);
    const [holidayEditor, setHolidayEditor] = useState(null);
    const canApplyHours = bulkHours && (bulkHours.closed || (bulkHours.open && bulkHours.close && bulkHours.open !== bulkHours.close));
    return <SettingsCard title="Business Hours">
        <ToggleControl label="Show office hours" checked={enabled} onChange={onEnabledChange} />
        <div className="space-y-1.5 rounded-lg bg-muted/30 px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span>Timezone: <strong className="font-medium text-foreground">{timezone}</strong></span>
                <button type="button" onClick={onTimezoneChange} className="font-medium text-blue-600 hover:underline" aria-label="Change business timezone">Change</button>
            </div>
            <p className="text-xs text-muted-foreground">Set office hours in your business timezone. Customers see times in their local timezone.</p>
        </div>
        {errors.business_hours && <p className="text-sm text-red-600">{errors.business_hours}</p>}
        {enabled && <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold">Weekly Schedule</h3>
                <Button type="button" variant="outline" size="sm" aria-expanded={Boolean(bulkHours)} onClick={() => {
                    if (bulkHours) setBulkHours(null);
                    else {
                        setBulkHours({ closed: false, open: '', close: '' });
                        setTargets(BUSINESS_DAYS.filter(day => !hours[day].closed));
                    }
                }}><ListChecks size={14} />Bulk set hours</Button>
            </div>
            {bulkHours && <div className="space-y-4 rounded-lg border border-blue-100 bg-blue-50/30 p-4">
                <p className="text-xs text-muted-foreground">Set hours and select days. Only selected days will change.</p>
                <div className="max-w-48"><ToggleControl label={bulkHours.closed ? 'Closed' : 'Open'} checked={!bulkHours.closed}
                    onChange={open => setBulkHours(current => ({ ...current, closed: !open }))} /></div>
                <TimeInputs row={bulkHours} label="Bulk hours" onChange={changes => setBulkHours(current => ({ ...current, ...changes }))} />
                {!bulkHours.closed && bulkHours.open && bulkHours.open === bulkHours.close && <p className="text-xs text-red-600">Opening and closing times must differ.</p>}
                <fieldset><legend className="mb-2 text-xs font-medium text-muted-foreground">Apply to days</legend>
                    <div className="flex flex-wrap gap-3">{BUSINESS_DAYS.map(day =>
                        <label key={day} className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={targets.includes(day)} aria-label={`Apply hours to ${name(day)}`}
                            onChange={event => setTargets(current => event.target.checked ? [...current, day] : current.filter(value => value !== day))} />{name(day)}</label>)}</div>
                </fieldset>
                <div className="flex gap-2">
                    <Button type="button" size="sm" disabled={!targets.length || !canApplyHours} onClick={() => { targets.forEach(day => onChange(day, { ...bulkHours })); setBulkHours(null); }}>Apply</Button>
                    <Button type="button" variant="outline" size="sm" onClick={() => setBulkHours(null)}>Cancel</Button>
                </div>
            </div>}
            {BUSINESS_DAYS.map(day => {
                const row = hours[day];
                const error = errors[`business_hours.${day}`] || errors[`business_hours.${day}.closed`] || errors[`business_hours.${day}.open`] || errors[`business_hours.${day}.close`];
                return <div key={day} className="rounded-lg border border-border p-3">
                    <div className="flex flex-wrap items-center gap-4">
                        <span className="w-24 text-sm font-medium">{name(day)}</span>
                        <div className="w-24"><ToggleControl label={row.closed ? 'Closed' : 'Open'} checked={!row.closed}
                            onChange={open => onChange(day, { closed: !open })} /></div>
                        <TimeInputs row={row} label={name(day)} onChange={changes => onChange(day, changes)} />

                    </div>
                    {error && <p className="mt-2 text-sm text-red-600">{error}</p>}

                </div>;
            })}
            <div className="space-y-3 border-t border-border pt-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div><h3 className="text-sm font-semibold">Holidays &amp; Special Hours</h3>
                        <p className="mt-1 text-xs text-muted-foreground">One day or a date range. These hours replace your weekly schedule.</p></div>
                    <Button type="button" variant="outline" size="sm" disabled={exceptions.length >= 100}
                        onClick={() => setHolidayEditor({ index: null, row: { date: '', end_date: '', label: '', closed: true, open: '', close: '' } })}>
                        <Plus size={14} />Add holiday</Button>
                </div>
                {errors.business_hours_exceptions && <p className="text-sm text-red-600">{errors.business_hours_exceptions}</p>}
                {!exceptions.length && <div className="rounded-lg border border-dashed border-border bg-muted/20 p-5 text-center">
                    <CalendarDays size={22} className="mx-auto mb-2 text-muted-foreground" />
                    <p className="text-sm font-medium">No holidays or special hours added</p>
                    <p className="mt-1 text-xs text-muted-foreground">For example, close for a three-day holiday or open shorter hours on a specific date.</p>
                </div>}
                {exceptions.map((row, index) => {
                    const rowErrors = Object.entries(errors).filter(([key]) => key.startsWith(`business_hours_exceptions.${index}.`));
                    const period = row.date ? `${formatDate(row.date)}${row.end_date && row.end_date !== row.date ? ` - ${formatDate(row.end_date)}` : ''}` : 'Choose a date';
                    return <div key={index} className={`overflow-hidden rounded-xl border ${rowErrors.length ? 'border-red-300' : 'border-border'} bg-background`}>
                        <div className="flex items-center gap-2 bg-muted/30 px-3 py-2">
                            <button type="button" aria-label={`Edit holiday ${index + 1}`} onClick={() => setHolidayEditor({ index, row: { ...row } })}
                                className="flex min-w-0 flex-1 items-center gap-3 py-1 text-left">
                                <CalendarDays size={18} className="shrink-0 text-muted-foreground" />
                                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{row.label || `Holiday ${index + 1}`}</span>
                                    <span className="block text-xs text-muted-foreground">{period}</span></span>
                                <span className={`shrink-0 rounded-full px-2 py-1 text-xs ${row.closed ? 'bg-slate-100 text-slate-600' : 'bg-blue-50 text-blue-700'}`}>{row.closed ? 'Closed' : 'Special hours'}</span>
                                <Pencil size={15} className="shrink-0 text-muted-foreground" />
                            </button>
                            <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove holiday ${index + 1}`} onClick={() => { onExceptionsChange(exceptions.filter((_, i) => i !== index)); }}><Trash2 size={15} className="text-red-500" /></Button>
                        </div>
                        {rowErrors.length > 0 && <div className="border-t border-border p-3">{rowErrors.map(([key, message]) => <p key={key} className="text-sm text-red-600">{message}</p>)}</div>}
                    </div>;
                })}
            </div>
        </div>}
        {holidayEditor && <HolidayEditor editor={holidayEditor} exceptions={exceptions} timezone={timezone}
            onClose={() => setHolidayEditor(null)} onApply={row => {
                onExceptionsChange(holidayEditor.index === null ? [...exceptions, row] : exceptions.map((item, index) => index === holidayEditor.index ? row : item));
                setHolidayEditor(null);
            }} />}
    </SettingsCard>;
}
