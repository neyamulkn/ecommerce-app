import GroupHeader from '@backend/builder/settings/controls/GroupHeader';

const inputClass = 'w-full rounded border border-gray-200 px-3 py-2 text-sm';

export default function BusinessShowcaseCollectionContentSettings({ section, handleContentChange, itemLabel, max = 24, sourceFields = null, sourceMode, sourceOptions = null, onSourceModeChange, sourceControl = null, hideLimit = false }) {
    const content = section?.content || {};
    const activeSourceMode = sourceMode || (content.featuredOnly === true ? 'featured' : 'all');

    return (
        <>
            <GroupHeader title="Heading & Text">
                <Field label="Section label" help="Optional small text above the title."><input className={inputClass} value={content.eyebrow || ''} onChange={(event) => handleContentChange('eyebrow', event.target.value)} /></Field>
                <Field label="Title" help="Leave blank to hide the title."><input className={inputClass} value={content.title || ''} onChange={(event) => handleContentChange('title', event.target.value)} /></Field>
                <Field label="Subtitle" help="Optional supporting text below the title."><textarea className={inputClass} rows={3} value={content.subtitle || ''} onChange={(event) => handleContentChange('subtitle', event.target.value)} /></Field>
            </GroupHeader>

            <GroupHeader title="Content Source">
                <Field label="Items to show">
                    <select className={inputClass} value={activeSourceMode} onChange={(event) => onSourceModeChange ? onSourceModeChange(event.target.value) : handleContentChange('featuredOnly', event.target.value === 'featured')}>
                        {sourceOptions || <>
                            <option value="all">All published {itemLabel}</option>
                            <option value="featured">Featured {itemLabel} only</option>
                        </>}
                    </select>
                </Field>
                {sourceControl}
                {sourceFields}
                {!hideLimit ? <Field label={`Maximum ${itemLabel}`} help={`Choose how many ${itemLabel} appear in this section.`}><input type="number" min="1" max={max} className={inputClass} value={Number(content.limit) || 6} onChange={(event) => handleContentChange('limit', Number(event.target.value))} /></Field> : null}
            </GroupHeader>

            <GroupHeader title="View All Button">
                <Field label="Button text" help="Leave blank to hide the button."><input className={inputClass} value={content.buttonText || ''} onChange={(event) => handleContentChange('buttonText', event.target.value)} /></Field>
                <Field label="Button link"><input className={inputClass} value={content.buttonLink || ''} onChange={(event) => handleContentChange('buttonLink', event.target.value)} /></Field>
            </GroupHeader>
        </>
    );
}

export function Field({ label, help, children }) {
    return <label className="mb-3 block"><span className="mb-1 block text-xs font-semibold text-gray-600">{label}</span>{children}{help ? <small className="mt-1 block text-[11px] leading-4 text-gray-400">{help}</small> : null}</label>;
}

export { inputClass };
