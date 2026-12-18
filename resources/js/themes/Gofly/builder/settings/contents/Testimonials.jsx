import RepeaterControl from '@backend/builder/settings/controls/RepeaterControl';

const headingFields = [
    { name: 'eyebrow', label: 'Eyebrow' },
    { name: 'title', label: 'Title' },
];

const itemFields = [
    { name: 'quote', label: 'Quote', type: 'textarea' },
    { name: 'name', label: 'Customer Name' },
    { name: 'role', label: 'Role / Company' },
    { name: 'rating', label: 'Rating (1-5)', type: 'number' },
];

function Field({ field, value, onChange }) {
    const className = 'w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10';

    return (
        <div className="block">
            <span className="mb-1 block text-xs font-semibold text-gray-600">{field.label}</span>
            {field.type === 'textarea' ? (
                <textarea
                    className={className}
                    rows={3}
                    value={value ?? ''}
                    onChange={(event) => onChange(event.target.value)}
                />
            ) : (
                <input
                    className={className}
                    type={field.type === 'number' ? 'number' : 'text'}
                    min={field.type === 'number' ? 1 : undefined}
                    max={field.type === 'number' ? 5 : undefined}
                    value={value ?? ''}
                    onChange={(event) => onChange(field.type === 'number' ? Number(event.target.value) : event.target.value)}
                />
            )}
        </div>
    );
}

export default function TestimonialsContent({ section, handleContentChange, updateNestedField }) {
    const content = section?.content || {};
    const items = Array.isArray(content.items) ? content.items : [];

    return (
        <div className="space-y-5">
            <div className="space-y-3">
                {headingFields.map((field) => (
                    <Field
                        key={field.name}
                        field={field}
                        value={content[field.name]}
                        onChange={(value) => handleContentChange(field.name, value)}
                    />
                ))}
            </div>

            <div className="border-t border-gray-200 pt-4">
                <RepeaterControl
                    title="Testimonials"
                    itemLabel="Testimonial"
                    items={items}
                    onChange={(nextItems) => handleContentChange('items', nextItems)}
                    createItem={() => ({ quote: 'Share what a customer said.', name: 'Customer name', role: 'Role, Company', rating: 5 })}
                    addLabel="Add Testimonial"
                    emptyMessage="No testimonials yet. Add the first one to show this section."
                >
                    {(item, index) => itemFields.map((field) => (
                        <Field
                            key={field.name}
                            field={field}
                            value={item?.[field.name]}
                            onChange={(nextValue) => updateNestedField('items', index, field.name, nextValue)}
                        />
                    ))}
                </RepeaterControl>
            </div>
        </div>
    );
}
