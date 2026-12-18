import { useState } from "react";

export default function FiltersCollapsible({
    filters,
    setFilters,
    fields = [],
    onSearch,
    manual = true,
    groupCollapsible = true // true = collapsible, false = always expanded
}) {
    const [groupOpen, setGroupOpen] = useState({});

    const toggleGroup = (name) => setGroupOpen(prev => ({ ...prev, [name]: !prev[name] }));

    const handleChange = (key, value, type = 'single') => {
        if (type === 'multi') {
            const current = filters[key] || [];
            const exists = current.includes(value);
            const newValue = exists ? current.filter(v => v !== value) : [...current, value];
            setFilters(f => ({ ...f, [key]: newValue }));
        } else {
            setFilters(f => ({ ...f, [key]: value }));
        }
        if (!manual) onSearch?.();
    };

    return (
        <div className="flex flex-col gap-4">
            {fields.map(field => (
                <div key={field.name} className="border rounded">
                    {groupCollapsible && (
                        <button
                            className="w-full text-left p-2 font-semibold flex justify-between items-center bg-gray-100"
                            onClick={() => toggleGroup(field.name)}
                        >
                            {field.label || field.placeholder || field.name}
                            <span>{groupOpen[field.name] ? '-' : '+'}</span>
                        </button>
                    )}

                    <div className={`p-2 ${groupCollapsible ? (groupOpen[field.name] ? 'block' : 'hidden') : 'block'}`}>
                        {field.type === 'text' && (
                            <input
                                type="text"
                                className="border p-2 rounded w-full"
                                value={filters[field.name] || ''}
                                placeholder={field.placeholder}
                                onChange={e => handleChange(field.name, e.target.value)}
                            />
                        )}
                        {field.type === 'select' && (
                            <select
                                className="border p-2 rounded w-full"
                                value={filters[field.name] || ''}
                                onChange={e => handleChange(field.name, e.target.value)}
                            >
                                <option value="">{field.placeholder || 'Select'}</option>
                                {field.options?.map(opt => (
                                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                                ))}
                            </select>
                        )}
                        {field.type === 'multi-select' && (
                            <select
                                className="border p-2 rounded w-full"
                                multiple
                                value={filters[field.name] || []}
                                onChange={e =>
                                    handleChange(field.name, Array.from(e.target.selectedOptions, o => o.value), 'multi')
                                }
                            >
                                {field.options?.map(opt => (
                                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                                ))}
                            </select>
                        )}
                        {field.type === 'checkbox' && (
                            <div className="flex flex-col gap-1 mt-1">
                                {field.options?.map(opt => (
                                    <label key={opt.value} className="flex items-center gap-1">
                                        <input
                                            type="checkbox"
                                            checked={(filters[field.name] || []).includes(opt.value)}
                                            onChange={() => handleChange(field.name, opt.value, 'multi')}
                                        />
                                        {opt.label}
                                    </label>
                                ))}
                            </div>
                        )}
                        
                    </div>
                </div>
            ))}
            {manual && (
                <button className="bg-blue-500 text-white p-2 rounded" onClick={onSearch}>Search</button>
            )}
        </div>
    );
}
