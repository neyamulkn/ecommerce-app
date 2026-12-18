import { useContext } from "react";

import { PaginateContext } from "../helpers/PaginateProvider";

export default function Filter4({ filterFields = [], manual = true, className }) {
  const { filters, setFilters, onSearch } = useContext(PaginateContext);

  if (!filterFields) return null;

    const handleChange = (key, value, type = 'single') => {
        if (type === 'multi') {
            // Toggle value in array
            const current = filters[key] || [];
            const exists = current.includes(value);
            const newValue = exists
                ? current.filter(v => v !== value)
                : [...current, value];
            setFilters(f => ({ ...f, [key]: newValue }));
        } else {
            setFilters(f => ({ ...f, [key]: value }));
        }
    };


    if (!filterFields) return null;

    return (
        <div className={className}>
            {filterFields.map(field => (
                <div className={`${field.class}`} key={field.name} >

                    {field.label && <label>{field.label}</label>}

                    {field.type === 'text' && (
                        <input type="text"
                            className="border p-2 rounded w-full"
                            value={filters[field.name] || ''}
                            placeholder={field.placeholder}
                            onChange={e => handleChange(field.name, e.target.value)}
                        />
                    )}

                    {field.type === 'select' && field.options.length > 0 && (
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

                    {field.type === 'multi-select' && field.options.length > 0 && (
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

                    {field.type === 'checkbox' && field.options.length > 0 && (
                        <div className={`flex flex-col gap-1 ${field?.subClass}`}>
                            {field.options?.map(opt => (
                                <label key={opt.value} className="flex items-center gap-1">
                                    <input
                                        type="checkbox" value={opt.value}
                                        checked={(filters[field.name] || []).includes(opt.value)}
                                        onChange={() => handleChange(field.name, opt.value, 'multi')}
                                    />
                                    {opt.label}
                                </label>
                            ))}
                        </div>
                    )}

                    {field.type === 'radio' && field.options.length > 0 && (
                        <div className={`flex flex-col gap-1 ${field?.subClass}`}>
                            {field.options?.map(opt => (
                                <label key={opt.value} className="flex items-center gap-1">
                                    <input
                                        name={field.name}
                                        type="radio"
                                        checked={(filters[field.name] || []).includes(opt.value)}
                                        onChange={() => handleChange(field.name, opt.value)}
                                    />
                                    {opt.label}
                                </label>
                            ))}
                        </div>
                    )}

                    {field.type === 'range' && (
                        <div className="flex gap-1">
                            <input
                                type="number"
                                className="border p-2 rounded w-full"
                                placeholder={field.placeholder?.min || 'Min'}
                                value={filters[field.name]?.min || ''}
                                onChange={e => handleChange(field.name, { ...filters[field.name], min: e.target.value })}
                            />
                            <input
                                type="number"
                                className="border p-2 rounded w-full"
                                placeholder={field.placeholder?.max || 'Max'}
                                value={filters[field.name]?.max || ''}
                                onChange={e => handleChange(field.name, { ...filters[field.name], max: e.target.value })}
                            />
                        </div>
                    )}
                </div>
            ))}

            {manual && (
                <button className="bg-blue-500 text-white p-2 rounded" onClick={onSearch}>
                    Search
                </button>
            )}
        </div>
    );
}
