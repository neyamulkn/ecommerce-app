import { DndContext, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ChevronDown, ChevronUp, Copy, GripVertical, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';

const slugify = (value, fallback = 'field') => {
    const slug = String(value || '')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
    return slug || fallback;
};

const createField = (index = 1) => ({
    id: `field_${Date.now()}_${index}`,
    key: `field_${index}`,
    type: 'text',
    label: `Field ${index}`,
    placeholder: '',
    required: false,
    width: 100,
    options: 'Option 1, Option 2',
});

const SUBMISSION_ACTION_HELP = {
    store: 'Save as a website enquiry and notify active admins.',
    email: 'Send an email only. The enquiry will not be saved or added to CRM.',
    store_email: 'Save as an enquiry, notify active admins, and send an email.',
};

const CRM_LEAD_HANDLING_HELP = {
    default: 'Recommended. Follow the website enquiry setting in CRM.',
    automatic: 'Always create or match a lead when this form receives a qualified enquiry.',
    disabled: 'Keep this form for support, feedback, or other non-sales enquiries.',
};

const crmIsActive = (Array.isArray(globalThis.__ACTIVE_MODULES__) ? globalThis.__ACTIVE_MODULES__ : [])
    .some((module) => String(module || '').trim().toLowerCase() === 'crm');

const normalizeFields = (content = {}) => {
    const source = Array.isArray(content?.fields) && content.fields.length ? content.fields : [createField(1)];
    const usedKeys = new Set();

    return source.map((item, index) => {
        const fallbackKey = `field_${index + 1}`;
        let key = slugify(item?.key || item?.label, fallbackKey);
        while (usedKeys.has(key)) key = `${key}_${index + 1}`;
        usedKeys.add(key);

        const type = String(item?.type || 'text').toLowerCase();

        return {
            id: item?.id || `field_${Date.now()}_${index}`,
            key,
            type,
            label: item?.label || `Field ${index + 1}`,
            placeholder: item?.placeholder || '',
            required: Boolean(item?.required),
            width: [33, 50].includes(Number(item?.width)) ? Number(item.width) : 100,
            options: String(item?.options || ''),
        };
    });
};

export default function ContactForm({ section, handleContentChange }) {
    const content = section?.content || {};
    const fields = normalizeFields(content);
    const [openFieldId, setOpenFieldId] = useState(fields[0]?.id || null);
    const submitAction = ['store', 'email', 'store_email'].includes(content?.submitAction)
        ? content.submitAction
        : 'store';
    const crmLeadHandling = ['default', 'automatic', 'disabled'].includes(content?.crmLeadHandling)
        ? content.crmLeadHandling
        : 'default';
    const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

    const updateFields = (nextFields) => {
        handleContentChange('fields', nextFields);
    };

    const updateField = (fieldId, patch) => {
        const next = fields.map((field) => (field.id === fieldId ? { ...field, ...patch } : field));
        updateFields(next);
    };

    const addField = () => {
        const nextIndex = fields.length + 1;
        const field = createField(nextIndex);
        updateFields([...fields, field]);
        setOpenFieldId(field.id);
    };

    const removeField = (fieldId) => {
        const next = fields.filter((field) => field.id !== fieldId);
        const resolved = next.length ? next : [createField(1)];
        updateFields(resolved);
        if (openFieldId === fieldId) setOpenFieldId(resolved[0]?.id || null);
    };

    const duplicateField = (fieldId) => {
        const sourceIndex = fields.findIndex((field) => field.id === fieldId);
        if (sourceIndex < 0) return;

        const source = fields[sourceIndex];
        const uniqueSuffix = Date.now();
        const duplicate = {
            ...source,
            id: `field_${uniqueSuffix}_${sourceIndex + 2}`,
            key: `${source.key || 'field'}_copy_${uniqueSuffix}`,
            label: source.label ? `${source.label} Copy` : `Field ${sourceIndex + 2}`,
        };
        const next = [
            ...fields.slice(0, sourceIndex + 1),
            duplicate,
            ...fields.slice(sourceIndex + 1),
        ];

        updateFields(next);
        setOpenFieldId(duplicate.id);
    };

    const handleDragEnd = ({ active, over }) => {
        if (!over || active.id === over.id) return;

        const oldIndex = fields.findIndex((field) => field.id === active.id);
        const newIndex = fields.findIndex((field) => field.id === over.id);
        if (oldIndex < 0 || newIndex < 0) return;

        updateFields(arrayMove(fields, oldIndex, newIndex));
    };

    return (
        <div className="space-y-3">
            <ContentGroup title="Heading" defaultOpen>
                    <div>
                        <label className="mb-1 block text-xs text-gray-600">Title</label>
                        <input
                            type="text"
                            value={content?.title || ''}
                            onChange={(e) => handleContentChange('title', e.target.value)}
                            placeholder="Get in Touch"
                            className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                        />
                    </div>

                    <div>
                        <label className="mb-1 block text-xs text-gray-600">Subtitle</label>
                        <input
                            type="text"
                            value={content?.subtitle || ''}
                            onChange={(e) => handleContentChange('subtitle', e.target.value)}
                            placeholder="Fill out the form and we will get back to you shortly."
                            className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                        />
                    </div>
            </ContentGroup>

            <ContentGroup title={`Form Fields (${fields.length})`} defaultOpen>
                    <div className="space-y-2">
                        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                            <SortableContext items={fields.map((field) => field.id)} strategy={verticalListSortingStrategy}>
                                <div className="space-y-2">
                                    {fields.map((field, index) => {
                                        const expanded = openFieldId === field.id;

                                        return (
                                            <SortableField key={field.id} id={field.id}>
                                                {(handleProps) => (
                                                    <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                                                        <div className="flex items-center gap-1.5 px-2 py-2">
                                                            <button
                                                                type="button"
                                                                className="cursor-grab rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600 active:cursor-grabbing"
                                                                title="Drag to reorder"
                                                                aria-label={`Reorder ${field.label || `field ${index + 1}`}`}
                                                                {...handleProps}
                                                            >
                                                                <GripVertical className="h-4 w-4" />
                                                            </button>

                                                            <button
                                                                type="button"
                                                                onClick={() => setOpenFieldId(expanded ? null : field.id)}
                                                                className="flex min-w-0 flex-1 items-center gap-2 px-1 text-left"
                                                            >
                                                                <span className="min-w-0 flex-1 truncate text-[11px] font-semibold text-slate-700">
                                                                    {field.label || `Field ${index + 1}`}
                                                                </span>
                                                                <span className="rounded bg-white px-1.5 py-0.5 text-[9px] font-semibold uppercase text-slate-500">
                                                                    {field.type}
                                                                </span>
                                                                {field.required ? (
                                                                    <span className="text-[10px] font-bold text-red-500" title="Required">*</span>
                                                                ) : null}
                                                            </button>

                                                            <button
                                                                type="button"
                                                                onClick={() => setOpenFieldId(expanded ? null : field.id)}
                                                                className="rounded p-1.5 text-slate-500 hover:bg-slate-200"
                                                                title={expanded ? 'Collapse field' : 'Edit field'}
                                                                aria-label={expanded ? 'Collapse field' : 'Edit field'}
                                                            >
                                                                {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                                                            </button>

                                                            <button
                                                                type="button"
                                                                onClick={() => duplicateField(field.id)}
                                                                className="rounded p-1.5 text-slate-500 hover:bg-slate-200"
                                                                title="Duplicate field"
                                                                aria-label={`Duplicate ${field.label || `field ${index + 1}`}`}
                                                            >
                                                                <Copy className="h-3.5 w-3.5" />
                                                            </button>

                                                            <button
                                                                type="button"
                                                                onClick={() => removeField(field.id)}
                                                                className="rounded p-1.5 text-red-500 hover:bg-red-50"
                                                                title="Delete field"
                                                                aria-label="Delete field"
                                                            >
                                                                <Trash2 className="h-3.5 w-3.5" />
                                                            </button>
                                                        </div>

                                                        {expanded ? (
                                                            <div className="space-y-2 border-t border-slate-200 bg-white p-2.5">
                                                                <div className="grid grid-cols-2 gap-2">
                                                                    <div>
                                                                        <label className="mb-1 block text-xs text-gray-600">Type</label>
                                                                        <select
                                                                            value={field.type}
                                                                            onChange={(e) => updateField(field.id, { type: e.target.value })}
                                                                            className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
                                                                        >
                                                                            <option value="text">Text</option>
                                                                            <option value="email">Email</option>
                                                                            <option value="tel">Phone</option>
                                                                            <option value="number">Number</option>
                                                                            <option value="url">URL</option>
                                                                            <option value="date">Date</option>
                                                                            <option value="textarea">Textarea</option>
                                                                            <option value="select">Select</option>
                                                                            <option value="radio">Radio</option>
                                                                            <option value="checkbox">Checkbox</option>
                                                                            <option value="checkboxes">Checkbox group</option>
                                                                        </select>
                                                                    </div>

                                                                    <div>
                                                                        <label className="mb-1 block text-xs text-gray-600">Width</label>
                                                                        <select
                                                                            value={field.width}
                                                                            onChange={(e) => {
                                                                                const width = Number(e.target.value);
                                                                                updateField(field.id, { width: [33, 50].includes(width) ? width : 100 });
                                                                            }}
                                                                            className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
                                                                        >
                                                                            <option value={100}>Full</option>
                                                                            <option value={50}>Half</option>
                                                                            <option value={33}>One Third</option>
                                                                        </select>
                                                                    </div>
                                                                </div>

                                                                <div>
                                                                    <label className="mb-1 block text-xs text-gray-600">Label</label>
                                                                    <input
                                                                        type="text"
                                                                        value={field.label}
                                                                        onChange={(e) => updateField(field.id, { label: e.target.value })}
                                                                        className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                                                    />
                                                                </div>

                                                                {field.type !== 'checkbox' ? (
                                                                    <div>
                                                                        <label className="mb-1 block text-xs text-gray-600">Placeholder</label>
                                                                        <input
                                                                            type="text"
                                                                            value={field.placeholder}
                                                                            onChange={(e) => updateField(field.id, { placeholder: e.target.value })}
                                                                            className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                                                        />
                                                                    </div>
                                                                ) : null}

                                                                {['select', 'radio', 'checkboxes'].includes(field.type) ? (
                                                                    <div>
                                                                        <label className="mb-1 block text-xs text-gray-600">Options</label>
                                                                        <input
                                                                            type="text"
                                                                            value={field.options}
                                                                            onChange={(e) => updateField(field.id, { options: e.target.value })}
                                                                            className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                                                            placeholder="Option 1, Option 2, Option 3"
                                                                        />
                                                                        <p className="mt-1 text-[10px] text-slate-400">Separate options with commas.</p>
                                                                    </div>
                                                                ) : null}

                                                                <label className="flex items-center gap-2 text-sm text-gray-700">
                                                                    <input
                                                                        type="checkbox"
                                                                        checked={Boolean(field.required)}
                                                                        onChange={(e) => updateField(field.id, { required: e.target.checked })}
                                                                    />
                                                                    Required field
                                                                </label>
                                                            </div>
                                                        ) : null}
                                                    </div>
                                                )}
                                            </SortableField>
                                        );
                                    })}
                                </div>
                            </SortableContext>
                        </DndContext>

                        <button
                            type="button"
                            onClick={addField}
                            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-blue-300 px-3 py-2 text-sm font-medium text-blue-600 hover:bg-blue-50"
                        >
                            <Plus className="h-4 w-4" />
                            Add Field
                        </button>
                    </div>
            </ContentGroup>

            <ContentGroup title="Submit & Confirmation">
                    <div className="space-y-3">
                        <div>
                            <label className="mb-1 block text-xs text-gray-600">Button Text</label>
                            <input
                                type="text"
                                value={content?.submitText || 'Send Message'}
                                onChange={(e) => handleContentChange('submitText', e.target.value)}
                                className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                            />
                        </div>

                        <div>
                            <label className="mb-1 block text-xs text-gray-600">When Form Is Submitted</label>
                            <select
                                value={submitAction}
                                onChange={(e) => handleContentChange('submitAction', e.target.value)}
                                className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
                            >
                                <option value="store">Save as Enquiry</option>
                                <option value="email">Email Only</option>
                                <option value="store_email">Save as Enquiry & Send Email</option>
                            </select>
                            <p className="mt-1 text-[11px] leading-4 text-slate-500">
                                {SUBMISSION_ACTION_HELP[submitAction]}
                            </p>
                        </div>

                        {crmIsActive && submitAction !== 'email' ? (
                            <div className="rounded-lg border border-blue-100 bg-blue-50/60 p-3">
                                <label className="mb-1 block text-xs font-semibold text-slate-700">Lead Creation</label>
                                <select
                                    value={crmLeadHandling}
                                    onChange={(e) => handleContentChange('crmLeadHandling', e.target.value)}
                                    className="w-full rounded border border-blue-200 bg-white px-2 py-1.5 text-sm"
                                >
                                    <option value="default">Use CRM Default (Recommended)</option>
                                    <option value="automatic">Always Create or Match Lead</option>
                                    <option value="disabled">Keep as Enquiry Only</option>
                                </select>
                                <p className="mt-1 text-[11px] leading-4 text-slate-500">
                                    {CRM_LEAD_HANDLING_HELP[crmLeadHandling]}
                                </p>
                            </div>
                        ) : null}

                        {(submitAction === 'email' || submitAction === 'store_email') ? (
                            <>
                                <div>
                                    <label className="mb-1 block text-xs text-gray-600">Recipient Email</label>
                                    <input
                                        type="email"
                                        value={content?.recipientEmail || ''}
                                        onChange={(e) => handleContentChange('recipientEmail', e.target.value)}
                                        placeholder="admin@example.com"
                                        className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                    />
                                </div>
                                <div>
                                    <label className="mb-1 block text-xs text-gray-600">Email Subject</label>
                                    <input
                                        type="text"
                                        value={content?.emailSubject || 'New Website Enquiry'}
                                        onChange={(e) => handleContentChange('emailSubject', e.target.value)}
                                        className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                    />
                                </div>
                            </>
                        ) : null}
                        <div>
                            <label className="mb-1 block text-xs text-gray-600">Success Message</label>
                            <input
                                type="text"
                                value={content?.successMessage || 'Thanks! Your message has been sent.'}
                                onChange={(e) => handleContentChange('successMessage', e.target.value)}
                                className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs text-gray-600">Privacy Note</label>
                            <input
                                type="text"
                                value={content?.privacyNote ?? 'Your details are kept private and secure.'}
                                onChange={(e) => handleContentChange('privacyNote', e.target.value)}
                                placeholder="Your details are kept private and secure."
                                className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                            />
                            <p className="mt-1 text-[11px] leading-4 text-slate-500">
                                Appears below the submit button. Leave empty to hide it.
                            </p>
                        </div>
                    </div>
            </ContentGroup>
        </div>
    );
}

function ContentGroup({ title, defaultOpen = false, children }) {
    const [open, setOpen] = useState(defaultOpen);

    return (
        <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <button
                type="button"
                onClick={() => setOpen((current) => !current)}
                className="flex w-full items-center gap-2 bg-slate-50 px-3 py-2.5 text-left hover:bg-slate-100"
                aria-expanded={open}
            >
                <span className="min-w-0 flex-1 text-xs font-semibold text-slate-700">{title}</span>
                <ChevronDown className={`h-4 w-4 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
            {open ? <div className="space-y-3 border-t border-slate-200 p-3">{children}</div> : null}
        </section>
    );
}

function SortableField({ id, children }) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });

    return (
        <div
            ref={setNodeRef}
            style={{
                transform: CSS.Transform.toString(transform),
                transition,
                opacity: isDragging ? 0.85 : 1,
            }}
            className={isDragging ? 'rounded-lg ring-1 ring-blue-400' : ''}
        >
            {children({ ...attributes, ...listeners })}
        </div>
    );
}
