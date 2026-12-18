import { useState } from 'react';

import RepeaterControl from '@backend/builder/settings/controls/RepeaterControl';
import DynamicIcon from '@backend/helpers/DynamicIcon';
import { IconManager } from '@backend/modal/IconManager';

const headingFields = [
    { name: 'eyebrow', label: 'Eyebrow' },
    { name: 'title', label: 'Title' },
    { name: 'description', label: 'Description', type: 'textarea' },
];

const itemFields = [
    { name: 'icon', label: 'Icon', type: 'icon' },
    { name: 'title', label: 'Title' },
    { name: 'description', label: 'Description', type: 'textarea' },
];

function IconField({ value, onChange }) {
    const [isOpen, setIsOpen] = useState(false);
    const iconName = value || 'Star';

    return (
        <>
            <div className="flex items-center justify-between rounded-lg border border-gray-200 bg-white px-3 py-2">
                <div className="flex items-center gap-2">
                    <DynamicIcon name={iconName} size={18} />
                    <span className="text-sm text-gray-700">{iconName}</span>
                </div>
                <button
                    type="button"
                    onClick={() => setIsOpen(true)}
                    className="rounded-md border border-gray-300 px-2.5 py-1.5 text-xs font-semibold text-gray-700 hover:border-blue-400 hover:text-blue-600"
                >
                    Choose Icon
                </button>
            </div>
            <IconManager
                isOpen={isOpen}
                onClose={() => setIsOpen(false)}
                onSelect={(nextIcon) => {
                    onChange(nextIcon || 'Star');
                    setIsOpen(false);
                }}
                selectedIconName={iconName}
            />
        </>
    );
}

function Field({ field, value, onChange }) {
    const className = 'w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10';

    return (
        <div className="block">
            <span className="mb-1 block text-xs font-semibold text-gray-600">{field.label}</span>
            {field.type === 'icon' ? (
                <IconField value={value} onChange={onChange} />
            ) : field.type === 'textarea' ? (
                <textarea
                    className={className}
                    rows={3}
                    value={value ?? ''}
                    onChange={(event) => onChange(event.target.value)}
                />
            ) : (
                <input
                    className={className}
                    type="text"
                    value={value ?? ''}
                    onChange={(event) => onChange(event.target.value)}
                />
            )}
        </div>
    );
}

export default function FeaturesContent({ section, handleContentChange, updateNestedField }) {
    const content = section?.content || {};
    const items = Array.isArray(content.features) ? content.features : [];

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
                    title="Feature Cards"
                    itemLabel="Feature"
                    items={items}
                    onChange={(nextItems) => handleContentChange('features', nextItems)}
                    createItem={() => ({ icon: 'Star', title: 'New feature', description: 'Describe this feature.' })}
                    addLabel="Add Feature"
                    emptyMessage="No feature cards yet. Add the first one to show this section."
                >
                    {(item, index) => itemFields.map((field) => (
                        <Field
                            key={field.name}
                            field={field}
                            value={item?.[field.name]}
                            onChange={(nextValue) => updateNestedField('features', index, field.name, nextValue)}
                        />
                    ))}
                </RepeaterControl>
            </div>
        </div>
    );
}
