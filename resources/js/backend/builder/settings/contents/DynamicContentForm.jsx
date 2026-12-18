import {
	DndContext,
	MouseSensor,
	closestCenter,
	useSensor,
	useSensors,
} from '@dnd-kit/core';
import {
	SortableContext,
	arrayMove,
	useSortable,
	verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import api from '@backend/api/axios';

const normalizeOptions = (options) => {
	if (!Array.isArray(options)) return [];

	return options
		.map((option) => {
			if (typeof option === 'object' && option !== null) {
				const value = option.value ?? option.id ?? option.slug ?? option.name ?? '';
				const label = option.label ?? option.name ?? option.title ?? String(value);

				return {
					...option,
					label: String(label),
					value,
				};
			}

			return { label: String(option), value: option };
		})
		.filter((option) => option.value !== undefined && option.value !== null && option.value !== '');
};

const getFieldValue = (values, path, fallback = '') => {
	if (!path) return fallback;

	return String(path)
		.split('.')
		.reduce((acc, key) => (acc && acc[key] !== undefined ? acc[key] : undefined), values) ?? fallback;
};

const extractDynamicOptions = (source, payload) => {
	if (Array.isArray(payload)) return payload;
	if (!payload || typeof payload !== 'object') return [];

	if (Array.isArray(payload[source])) return payload[source];
	if (Array.isArray(payload.data)) return payload.data;
	if (Array.isArray(payload.items)) return payload.items;

	const firstArray = Object.values(payload).find((value) => Array.isArray(value));
	return Array.isArray(firstArray) ? firstArray : [];
};

const normalizeApiPath = (path) => {
	if (!path) return '';
	const rawPath = String(path).trim();

	if (rawPath.startsWith('http://') || rawPath.startsWith('https://')) {
		return rawPath;
	}

	return rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
};

const toSelectValue = (value, multiple) => {
	if (multiple) {
		return Array.isArray(value) ? value : [];
	}

	if (value === undefined || value === null) return '';
	return value;
};

const supportsMultiple = (fieldType, multiple) => {
	return Boolean(multiple || fieldType === 'multi-select' || fieldType === 'multiselect');
};

const checkDependField = (field, values) => {
	if (!field?.onDepend) return true;

	const { dependField, value } = field.onDepend;
	if (!dependField) return true;

	const dependValue = getFieldValue(values, dependField);
	const expectedValue = value;

	if (expectedValue === undefined) {
		if (Array.isArray(dependValue)) return dependValue.length > 0;
		return Boolean(dependValue);
	}

	if (Array.isArray(expectedValue)) {
		if (Array.isArray(dependValue)) {
			return expectedValue.some((item) => dependValue.some((entry) => String(entry) === String(item)));
		}

		return expectedValue.some((item) => String(item) === String(dependValue));
	}

	if (Array.isArray(dependValue)) {
		return dependValue.some((entry) => String(entry) === String(expectedValue));
	}

	return String(dependValue) === String(expectedValue);
};

const buildVisibleFields = (fields, values) => {
	const nextVisibleFields = [];
	let stopAfterDependMismatch = false;

	(fields || []).forEach((field) => {
		if (!field || stopAfterDependMismatch) return;

		const canShow = checkDependField(field, values);
		if (canShow) {
			nextVisibleFields.push(field);
			return;
		}

		if (field.onDepend) {
			stopAfterDependMismatch = true;
		}
	});

	return nextVisibleFields;
};

const inferRepeatedFieldName = (values, fields) => {
	if (!values || typeof values !== 'object') return '';

	const fieldNames = new Set((fields || []).map((field) => field?.name).filter(Boolean));
	if (fieldNames.size === 0) return '';

	for (const [key, value] of Object.entries(values)) {
		if (!Array.isArray(value) || value.length === 0) continue;
		const firstItem = value[0];
		if (!firstItem || typeof firstItem !== 'object') continue;

		const matches = Object.keys(firstItem).some((itemKey) => fieldNames.has(itemKey));
		if (matches) return key;
	}

	for (const [key, value] of Object.entries(values)) {
		if (Array.isArray(value)) return key;
	}

	return '';
};

function SortableRepeatedItem({
	id,
	index,
	item,
	fields,
	darkMode,
	renderControl,
	onRemove,
}) {
	const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
	const style = {
		transform: CSS.Transform.toString(transform),
		transition,
		opacity: isDragging ? 0.7 : 1,
	};

	return (
		<div ref={setNodeRef} style={style} className={`rounded border p-3 ${darkMode ? 'border-gray-700' : 'border-gray-200'}`}>
			<div className="mb-2 flex items-center justify-between">
				<div className="flex items-center gap-2">
					<button
						type="button"
						{...listeners}
						{...attributes}
						className={`rounded p-1 ${darkMode ? 'hover:bg-gray-800' : 'hover:bg-gray-100'} cursor-move`}
						title="Drag to reorder"
					>
						<GripVertical className={`h-4 w-4 ${darkMode ? 'text-gray-300' : 'text-gray-600'}`} />
					</button>
					<span className={darkMode ? 'text-xs text-gray-300' : 'text-xs text-gray-500'}>Item {index + 1}</span>
				</div>
				<button
					type="button"
					onClick={onRemove}
					className={`rounded p-1 ${darkMode ? 'hover:bg-red-950' : 'hover:bg-red-50'}`}
					title="Delete"
				>
					<Trash2 className="h-4 w-4 text-red-600" />
				</button>
			</div>

			<div className="space-y-2">
				{fields.map((field, fieldIndex) => {
					if (!field?.name) return null;
					if (!checkDependField(field, item)) return null;

					return (
						<div key={`${id}-${field.name}-${fieldIndex}`} className="space-y-1">
							<label className={darkMode ? 'block text-xs text-gray-300' : 'block text-xs text-gray-500'}>
								{field.label || field.name}
								{field.required ? <span className="text-red-500">*</span> : null}
							</label>
							{renderControl(field, item, index, fieldIndex)}
						</div>
					);
				})}
			</div>
		</div>
	);
}

export default function DynamicContentForm({
	fields = [],
	values = {},
	onFieldChange = () => {},
	darkMode = false,
	fieldType,
}) {
	const [dynamicOptions, setDynamicOptions] = useState({});
	const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { delay: 4, tolerance: 5 } }));

	const optionSources = useMemo(() => {
		const sourceSet = new Set();

		(fields || []).forEach((field) => {
			if (field?.optionsSource) {
				sourceSet.add(String(field.optionsSource).trim());
			}
		});

		return [...sourceSet].filter(Boolean);
	}, [fields]);

	const visibleFields = useMemo(() => buildVisibleFields(fields, values), [fields, values]);
	const isRepeatedMode = String(fieldType || '').toLowerCase() === 'repeated';
	const repeatedFieldName = useMemo(() => inferRepeatedFieldName(values, fields), [values, fields]);
	const repeatedItems = useMemo(() => {
		if (!isRepeatedMode) return [];
		const target = repeatedFieldName ? values?.[repeatedFieldName] : [];
		return Array.isArray(target) ? target : [];
	}, [isRepeatedMode, repeatedFieldName, values]);

	useEffect(() => {
		let cancelled = false;

		const loadDynamicOptions = async () => {
			if (optionSources.length === 0) return;

			const nextOptions = {};

			await Promise.all(
				optionSources.map(async (source) => {
					const requestPath = normalizeApiPath(source);

					try {
						const res = await api.get(requestPath);
						nextOptions[source] = normalizeOptions(extractDynamicOptions(source, res.data));
					} catch (error) {
						console.error(`Failed to load options from: ${requestPath}`, error);
						nextOptions[source] = [];
					}
				})
			);

			if (!cancelled) {
				setDynamicOptions((prev) => ({ ...prev, ...nextOptions }));
			}
		};

		loadDynamicOptions();

		return () => {
			cancelled = true;
		};
	}, [optionSources]);

	if (!Array.isArray(fields) || fields.length === 0) {
		return <p className="text-gray-400 italic">No content fields available.</p>;
	}

	const labelClass = darkMode ? 'block text-xs text-gray-300' : 'block text-xs text-gray-500';
	const inputClass = darkMode
		? 'w-full rounded border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-gray-100 placeholder:text-gray-500'
		: 'w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700';
	const numericFieldTypes = new Set(['number', 'range']);

	const getOptionsForField = (field) => {
		if (field?.optionsSource) {
			return dynamicOptions[String(field.optionsSource).trim()] || [];
		}

		return normalizeOptions(field?.options);
	};

	const updateRepeatedArray = (nextItems) => {
		if (!repeatedFieldName) return;
		onFieldChange(repeatedFieldName, nextItems);
	};

	const updateRepeatedItemField = (itemIndex, fieldName, nextValue) => {
		const nextItems = repeatedItems.map((item, index) => {
			if (index !== itemIndex) return item;
			return { ...(item || {}), [fieldName]: nextValue };
		});

		updateRepeatedArray(nextItems);
	};

	const addRepeatedItem = () => {
		const nextItem = {};

		(fields || []).forEach((field) => {
			if (!field?.name) return;
			if (field.defaultValue !== undefined) {
				nextItem[field.name] = field.defaultValue;
				return;
			}

			const type = String(field.type || 'text').toLowerCase();
			if (type === 'checkbox' || type === 'switch') {
				nextItem[field.name] = Array.isArray(field.options) && field.options.length > 0 ? [] : false;
				return;
			}

			if (type === 'multi-select' || type === 'multiselect' || field.multiple) {
				nextItem[field.name] = [];
				return;
			}

			nextItem[field.name] = '';
		});

		updateRepeatedArray([...(repeatedItems || []), nextItem]);
	};

	const removeRepeatedItem = (itemIndex) => {
		const nextItems = repeatedItems.filter((_, index) => index !== itemIndex);
		updateRepeatedArray(nextItems);
	};

	const handleRepeatedDragEnd = (event) => {
		const { active, over } = event;
		if (!over || active.id === over.id) return;

		const oldIndex = Number(active.id);
		const newIndex = Number(over.id);

		if (Number.isNaN(oldIndex) || Number.isNaN(newIndex)) return;
		updateRepeatedArray(arrayMove(repeatedItems, oldIndex, newIndex));
	};

	const renderControl = (field, sourceValues = values, itemIndex = null, fieldIndex = 0) => {
		const name = field?.name;
		if (!name) return null;

		const type = String(field.type || 'text').toLowerCase();
		const value = getFieldValue(sourceValues, name, field.defaultValue ?? '');
		const options = getOptionsForField(field);
		const key = `${name}-${itemIndex ?? 'base'}-${fieldIndex}`;

		const applyValueChange = (nextValue) => {
			if (itemIndex !== null) {
				updateRepeatedItemField(itemIndex, name, nextValue);
				return;
			}

			onFieldChange(name, nextValue);
		};

		const commonProps = {
			required: !!field.required,
			disabled: !!field.disabled,
			readOnly: !!field.readOnly,
			autoFocus: !!field.autoFocus,
			placeholder: typeof field.placeholder === 'string' ? field.placeholder : undefined,
			minLength: field.minLength,
			maxLength: field.maxLength,
			min: field.min,
			max: field.max,
			step: field.step,
			pattern: field.pattern,
			className: inputClass,
		};

		switch (type) {
			case 'hidden':
				return (
					<input
						key={key}
						type="hidden"
						value={value ?? ''}
						onChange={(e) => applyValueChange(e.target.value)}
					/>
				);

			case 'textarea':
				return (
					<textarea
						{...commonProps}
						value={value ?? ''}
						rows={field.rows || 4}
						cols={field.cols}
						onChange={(e) => applyValueChange(e.target.value)}
					/>
				);

			case 'select':
			case 'multi-select':
			case 'multiselect': {
				const multiple = supportsMultiple(type, field.multiple);
				const currentValue = toSelectValue(value, multiple);

				return (
					<select
						{...commonProps}
						multiple={multiple}
						value={currentValue}
						onChange={(e) => {
							if (multiple) {
								const selectedValues = Array.from(e.target.selectedOptions).map((option) => option.value);
								applyValueChange(selectedValues);
								return;
							}

							applyValueChange(e.target.value);
						}}
					>
						{!multiple && <option value="">{field.placeholder || `Select ${field.label || name}`}</option>}
						{options.map((option, optionIndex) => (
							<option key={`${key}-option-${optionIndex}`} value={option.value}>
								{option.label}
							</option>
						))}
					</select>
				);
			}

			case 'radio':
				return (
					<div className={`rounded border p-2 ${darkMode ? 'border-gray-700' : 'border-gray-200'} ${field.subClass || ''}`}>
						{options.map((option, optionIndex) => (
							<label
								key={`${key}-radio-${optionIndex}`}
								className={`mb-1 flex items-center gap-2 text-sm ${darkMode ? 'text-gray-200' : 'text-gray-700'}`}
							>
								<input
									type="radio"
									name={name}
									checked={String(value) === String(option.value)}
									disabled={!!field.disabled}
									onChange={() => applyValueChange(option.value)}
								/>
								<span>{option.label}</span>
							</label>
						))}
					</div>
				);

			case 'checkbox':
			case 'switch': {
				if (options.length > 0) {
					const checkedValues = Array.isArray(value) ? value : [];

					return (
						<div className={`rounded border p-2 ${darkMode ? 'border-gray-700' : 'border-gray-200'} ${field.subClass || ''}`}>
							{options.map((option, optionIndex) => {
								const isChecked = checkedValues.some((item) => String(item) === String(option.value));

								return (
									<label
										key={`${key}-checkbox-${optionIndex}`}
										className={`mb-1 flex items-center gap-2 text-sm ${darkMode ? 'text-gray-200' : 'text-gray-700'}`}
									>
										<input
											type="checkbox"
											checked={isChecked}
											disabled={!!field.disabled}
											onChange={(e) => {
												const nextChecked = new Set(checkedValues);

												if (e.target.checked) {
													nextChecked.add(option.value);
												} else {
													nextChecked.forEach((item) => {
														if (String(item) === String(option.value)) nextChecked.delete(item);
													});
												}

												applyValueChange([...nextChecked]);
											}}
										/>
										<span>{option.label}</span>
									</label>
								);
							})}
						</div>
					);
				}

				return (
					<div className={`flex items-center justify-between rounded border px-3 py-2 ${darkMode ? 'border-gray-700' : 'border-gray-200'}`}>
						<span className={darkMode ? 'text-sm text-gray-200' : 'text-sm text-gray-700'}>{field.label || name}</span>
						<input
							type="checkbox"
							checked={!!value}
							disabled={!!field.disabled}
							onChange={(e) => applyValueChange(e.target.checked)}
						/>
					</div>
				);
			}

			case 'file':
				return (
					<input
						type="file"
						required={!!field.required}
						disabled={!!field.disabled}
						accept={field.accept}
						multiple={!!field.multiple}
						onChange={(e) => {
							const files = Array.from(e.target.files || []);
							applyValueChange(field.multiple ? files : files[0] || null);
						}}
						className={`${inputClass} file:mr-2 file:rounded file:border-0 file:bg-blue-600 file:px-2 file:py-1 file:text-xs file:text-white`}
					/>
				);

			default: {
				const inputType = type || 'text';

				return (
					<input
						{...commonProps}
						type={inputType}
						value={value ?? ''}
						onChange={(e) => {
							if (numericFieldTypes.has(inputType)) {
								const raw = e.target.value;
								applyValueChange(raw === '' ? '' : Number(raw));
								return;
							}

							applyValueChange(e.target.value);
						}}
					/>
				);
			}
		}
	};

	if (isRepeatedMode) {
		if (!repeatedFieldName) {
			return <p className="text-gray-400 italic">Repeated field key not found in content data.</p>;
		}

		return (
			<div className="space-y-3">
				<DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleRepeatedDragEnd}>
					<SortableContext items={repeatedItems.map((_, index) => index)} strategy={verticalListSortingStrategy}>
						{repeatedItems.map((item, index) => (
							<SortableRepeatedItem
								key={`repeated-item-${index}`}
								id={index}
								index={index}
								item={item}
								fields={fields}
								darkMode={darkMode}
								renderControl={renderControl}
								onRemove={() => removeRepeatedItem(index)}
							/>
						))}
					</SortableContext>
				</DndContext>

				<button
					type="button"
					onClick={addRepeatedItem}
					className="mt-1 rounded-2xl px-3 py-1.5 text-xs text-blue-600 outline-1 outline-blue-600 hover:bg-blue-600 hover:text-white"
				>
					+ Add More
				</button>
			</div>
		);
	}

	return (
		<div className="space-y-3">
			{visibleFields.map((field, index) => {
				if (!field || !field.name) return null;

				if (String(field.type || '').toLowerCase() === 'hidden') {
					return renderControl(field, values, null, index);
				}

				return (
					<div key={`${field.name}-${index}`} className="space-y-1">
						<label className={labelClass}>
							{field.label || field.name}
							{field.required ? <span className="text-red-500">*</span> : null}
						</label>
						{renderControl(field, values, null, index)}
					</div>
				);
			})}
		</div>
	);
}
