import { useMemo } from 'react';

import { useBuilderSections } from '@backend/contexts/BuilderContext';

import { getSectionNavigationOptions } from '../../utils/sectionNavigationOptions';
import RepeaterControl from '../controls/RepeaterControl';

const inputClass = 'mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800 focus:border-blue-500';

export default function SectionNavigationContent({ section, handleContentChange }) {
    const { sections } = useBuilderSections();
    const content = section?.content || {};
    const items = Array.isArray(content.items) ? content.items : [];
    const choices = useMemo(() => getSectionNavigationOptions(sections, section?.id), [sections, section?.id]);
    const choicesById = useMemo(() => new Map(choices.map((choice) => [choice.id, choice])), [choices]);
    const updateItem = (index, changes) => handleContentChange('items', items.map((item, itemIndex) => itemIndex === index ? { ...item, ...changes } : item));

    return <RepeaterControl title="Navigation links" itemLabel="Link" items={items}
        onChange={(next) => handleContentChange('items', next)}
        createItem={() => ({ label: '', targetType: 'section', sectionId: '', anchor: '' })}
        getItemLabel={(item, index) => item.label || choicesById.get(String(item.sectionId))?.label || `Link ${index + 1}`}
        addButtonPosition="bottom" emptyMessage="Add a link, then choose the section it should open.">
        {(item, index) => {
            const mode = item.targetType || (item.sectionId ? 'section' : 'custom');
            const selectedId = String(item.sectionId || '');
            const selected = choicesById.get(selectedId);
            return <>
                <label className="block text-xs font-semibold text-gray-600">Link text
                    <input className={inputClass} value={item.label || ''} placeholder={selected?.label || 'Documents'} onChange={(event) => updateItem(index, { label: event.target.value })} />
                </label>
                <label className="block text-xs font-semibold text-gray-600">Link to
                    <select className={inputClass} value={mode} onChange={(event) => updateItem(index, { targetType: event.target.value })}>
                        <option value="section">Section on this page</option>
                        <option value="custom">Custom anchor</option>
                    </select>
                </label>
                {mode === 'section' ? <>
                    <label className="block text-xs font-semibold text-gray-600">Select section
                        <select className={inputClass} value={selectedId} onChange={(event) => {
                            const next = choicesById.get(event.target.value);
                            updateItem(index, { sectionId: event.target.value, ...(!String(item.label || '').trim() && next ? { label: next.label } : {}) });
                        }}>
                            <option value="">Select a section</option>
                            {selectedId && !selected ? <option value={selectedId} disabled>Section no longer exists</option> : null}
                            {choices.map((choice) => <option key={choice.id} value={choice.id} disabled={choice.hidden}>{choice.position}. {choice.label}{choice.hidden ? ' (Hidden)' : ''}</option>)}
                        </select>
                    </label>
                    {!choices.length ? <p className="text-xs text-gray-500">Add another section to this page to select it here.</p> : null}
                    {selectedId && !selected ? <p role="status" className="text-xs text-amber-700">This section was removed. Choose another section for this link.</p> : null}
                    {selected?.hidden ? <p role="status" className="text-xs text-amber-700">This section is hidden. Show it on the page or choose another section.</p> : null}
                </> : <label className="block text-xs font-semibold text-gray-600">Custom anchor
                    <input className={inputClass} value={item.anchor || ''} placeholder="#documents" onChange={(event) => updateItem(index, { anchor: event.target.value })} />
                    <span className="mt-1 block font-normal leading-5 text-gray-500">Use # followed by an existing CSS ID from Advanced settings.</span>
                </label>}
            </>;
        }}
    </RepeaterControl>;

}
