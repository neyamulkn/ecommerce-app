import { useEffect, useState } from 'react';

import api from '@backend/api/axios';
import BuilderImageUploadControl from '@backend/builder/settings/controls/BuilderImageUploadControl';
import GroupHeader from '@backend/builder/settings/controls/GroupHeader';
import ImageIconControl from '@backend/builder/settings/controls/ImageIconControl';
import RepeaterControl from '@backend/builder/settings/controls/RepeaterControl';
import ToggleControl from '@backend/builder/settings/controls/ToggleControl';
import AsyncSearchableSelect from '@backend/components/input/AsyncSearchableSelect';
import { VideoUpload } from '@backend/components/media/video/VideoField';

// Use the same visibility rule for fields, groups and repeaters.
const isVisible = (entry, values, context) => (
    typeof entry.visibleWhen !== 'function' || entry.visibleWhen(values, context)
);

const inputClass = 'w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10';

function ImageField({ value, onChange }) {
    const [imageSource, setImageSource] = useState('url');

    return (
        <BuilderImageUploadControl
            value={{ image: value || '', imageSource, overlayColor: 'transparent', overlayOpacity: 0 }}
            update={(key, nextValue) => {
                if (key === 'imageSource') setImageSource(nextValue);
                if (key === 'image') onChange(nextValue || '');
            }}
            showOverlay={false}
        />
    );
}

let menuOptionsRequest = null;

/** Menu Builder menus (same endpoint as the core Menu widget editor). */
function MenuField({ value, onChange }) {
    const [menus, setMenus] = useState([]);

    useEffect(() => {
        let active = true;

        menuOptionsRequest ??= api.get('/menus/options').then((response) => (
            Array.isArray(response.data?.data) ? response.data.data : []
        ));
        menuOptionsRequest
            .then((options) => active && setMenus(options))
            .catch(() => {
                menuOptionsRequest = null;
            });

        return () => {
            active = false;
        };
    }, []);

    return (
        <select className={inputClass} value={value ?? ''} onChange={(event) => onChange(event.target.value)}>
            <option value="">Select a menu</option>
            {menus.map((menu) => <option key={menu.id} value={menu.id}>{menu.title}</option>)}
        </select>
    );
}

function Field({ field, value, onChange, values = {} }) {
    const help = typeof field.help === 'function' ? field.help(values) : field.help;
    const selectedHelp = field.options?.find((option) => String(option.value) === String(value ?? field.default))?.help;
    if (field.type === 'switch') {
        return <div><ToggleControl label={field.label} checked={value ?? field.default ?? false} onChange={onChange} />{help ? <p className="mt-1 text-xs leading-5 text-gray-500">{help}</p> : null}</div>;
    }

    return (
        <div className="block">
            <span className="mb-1 block text-xs font-semibold text-gray-600">{field.label}</span>
            {field.render ? field.render({ value, onChange, values }) : field.type === 'remote-select' ? (
                <AsyncSearchableSelect endpoint={field.endpoint} value={value || ''} onChange={onChange}
                    placeholder={field.placeholder} searchPlaceholder={field.searchPlaceholder} limit={20} />
            ) : field.type === 'image' ? (
                <ImageField value={value} onChange={onChange} />
            ) : field.type === 'media' ? (
                <ImageIconControl value={value || {}} onChange={onChange} />
            ) : field.type === 'video' ? (
                <VideoUpload source={values[field.sourceField] || 'local'} value={value || ''} onChange={onChange} inputClassName={inputClass} />
            ) : field.type === 'menu' ? (
                <MenuField value={value} onChange={onChange} />
            ) : field.type === 'textarea' ? (
                <textarea placeholder={field.placeholder} className={inputClass} rows={field.rows || 3} value={value ?? ''} onChange={(event) => onChange(event.target.value)} />
            ) : field.type === 'select' ? (
                <select className={inputClass} value={value ?? field.default ?? ''} onChange={(event) => onChange(event.target.value)}>
                    {field.options.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                </select>
            ) : (
                <input
                    className={inputClass}
                    placeholder={field.placeholder}
                    min={field.min}
                    max={field.max}
                    step={field.step}
                    type={field.type || 'text'}
                    value={value ?? ''}
                    onChange={(event) => onChange(field.type === 'number' ? Math.min(field.max ?? Infinity, Math.max(field.min ?? -Infinity, Number(event.target.value) || 0)) : event.target.value)}
                />
            )}
            {selectedHelp || help ? <p className="mt-1 text-xs leading-5 text-gray-500">{selectedHelp || help}</p> : null}
        </div>
    );
}

/** Ungrouped fields first, then one collapsible group per `group` name (in the order they first appear). */
const splitByGroup = (fields) => {
    const groups = new Map();
    const ungrouped = [];

    fields.forEach((field) => {
        if (!field.group) return ungrouped.push(field);
        if (!groups.has(field.group)) groups.set(field.group, []);
        groups.get(field.group).push(field);
    });

    return { ungrouped, groups: [...groups.entries()] };
};

/**
 * Builds a content settings panel from a config:
 *   { fields: [...], collections: [{ key, title, itemLabel, defaultItem, fields }] }
 * Field types: text (default), textarea, url, image, media, number, select, switch, menu (Menu Builder).
 * Give fields a `group: 'Sidebar'` to collect them under a collapsible heading.
 * Use visibleWhen(values, { content, settings }) on fields or collections for conditional controls.
 * Fields and groups retain their configured order; empty groups are hidden.
 * sortableGroups: { field, labels, normalize } renders selected groups as draggable accordion items.
 */
export default function createContentEditor(config) {
    return function ContentEditor({ section, handleContentChange, updateNestedField }) {
        const content = section?.content || {};
        const context = { content, settings: section?.settings || {} };
        const renderField = (field) => <Field key={field.name} field={field} values={content}
            value={content[field.name]} onChange={(value) => handleContentChange(field.name, value)} />;
        const renderCollection = (collection) => {
            const items = Array.isArray(content[collection.key]) ? content[collection.key] : [];
            return <div key={collection.key} className="space-y-2">
                {collection.help ? <p className="text-xs leading-5 text-gray-500">{collection.help}</p> : null}
                <RepeaterControl title={collection.title} itemLabel={collection.itemLabel}
                    getItemLabel={collection.getItemLabel} items={items}
                    onChange={(nextItems) => handleContentChange(collection.key, nextItems)}
                    createItem={(index) => typeof collection.defaultItem === 'function' ? collection.defaultItem(index) : structuredClone(collection.defaultItem || {})}
                    addLabel={collection.addLabel || `Add ${collection.itemLabel}`}
                    addButtonPosition={collection.addButtonPosition || 'bottom'}
                    maxItems={collection.maxItems}
                    emptyMessage={`No ${collection.itemLabel.toLowerCase()} yet. Add the first one.`}>
                    {(item, index) => {
                        const visibleFields = collection.fields.filter((field) => isVisible(field, item, context));
                        const { ungrouped: itemFields, groups: itemGroups } = splitByGroup(visibleFields);
                        const renderItemField = (field) => <Field key={field.name} field={field} values={item}
                            value={item?.[field.name]} onChange={(value) => updateNestedField(collection.key, index, field.name, value)} />;
                        return <>
                            {itemFields.map(renderItemField)}
                            {itemGroups.map(([title, fields]) => <GroupHeader key={title} title={title} defaultOpen={false}>
                                <div className="space-y-3 pb-2">{fields.map(renderItemField)}</div>
                            </GroupHeader>)}
                        </>;
                    }}
                </RepeaterControl>
            </div>;
        };
        // Fields and repeaters belonging to the same group stay together in the panel.
        const panels = [];
        const groups = new Map();
        const addPanel = (entry, collection = false) => {
            if (!isVisible(entry, content, context)) return;
            const panel = { entry, collection };
            if (!entry.group) { panels.push(panel); return; }
            if (!groups.has(entry.group)) {
                const group = { title: entry.group, children: [] };
                groups.set(entry.group, group);
                panels.push(group);
            }
            groups.get(entry.group).children.push(panel);
        };
        (config.fields || []).forEach((field) => addPanel(field));
        (config.collections || []).forEach((collection) => addPanel(collection, true));
        if (config.groupOrder?.length) {
            const order = new Map(config.groupOrder.map((title, index) => [title, index]));
            panels.sort((a, b) => (order.get(a.title) ?? config.groupOrder.length)
                - (order.get(b.title) ?? config.groupOrder.length));
        }
        const renderPanel = (panel) => panel.collection ? renderCollection(panel.entry) : renderField(panel.entry);
        const sortable = config.sortableGroups;
        const sortableTitles = Object.values(sortable?.labels || {});
        const firstSortableIndex = panels.findIndex((panel) => sortableTitles.includes(panel.title));
        const renderGroup = (panel, index) => panel.children ? (
            <GroupHeader key={panel.title} title={panel.title} defaultOpen={index === 0}>
                <div className="space-y-3 pb-2">{panel.children.map(renderPanel)}</div>
            </GroupHeader>
        ) : renderPanel(panel);

        return <div className="space-y-4">{panels.map((panel, index) => {
            if (!sortableTitles.includes(panel.title)) return renderGroup(panel, index);
            if (index !== firstSortableIndex) return null;

            const keys = sortable.normalize(content[sortable.field]);
            return <RepeaterControl key="sortable-groups" items={keys} itemLabel="Tab" fixedItems defaultOpenIndex={-1}
                getItemLabel={(key) => sortable.labels[key]}
                onChange={(nextKeys) => handleContentChange(sortable.field, nextKeys)}>
                {(key) => <div className="space-y-3">{groups.get(sortable.labels[key])?.children.map(renderPanel)}</div>}
            </RepeaterControl>;
        })}</div>;
    };
}
