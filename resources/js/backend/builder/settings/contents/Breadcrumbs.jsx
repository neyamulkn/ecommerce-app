import BackgroundControl from '../controls/BackgroundControl';
import GroupHeader from '../controls/GroupHeader';

const inputClass = 'w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500';

function Field({ label, value, onChange, placeholder = '' }) {
    return (
        <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>
            <input
                type="text"
                value={String(value || '')}
                onChange={(event) => onChange(event.target.value)}
                placeholder={placeholder}
                className={inputClass}
            />
        </label>
    );
}

export default function BreadcrumbsContent({ section, handleContentChange, handleSettingChange }) {
    const content = section?.content || {};
    const breadcrumbs = section?.settings?.breadcrumbs || {};
    const isHeader = content.displayStyle === 'header';

    return (
        <div className="space-y-4">
            <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600">Display style</span>
                <select value={content.displayStyle || 'simple'} onChange={(event) => handleContentChange('displayStyle', event.target.value)} className={inputClass}>
                    <option value="simple">Breadcrumbs only</option>
                    <option value="header">Page title &amp; breadcrumbs</option>
                </select>
            </label>
            <GroupHeader title="Background">
                <BackgroundControl value={breadcrumbs.background || { type: isHeader ? 'color' : 'none', color: '#0f2f57' }}
                    onChange={(value) => handleSettingChange('breadcrumbs', { ...breadcrumbs, background: value })} />
            </GroupHeader>
            {content.displayStyle === 'header' ? <div className="space-y-3">
                <Field label="Page title" value={content.title} placeholder="Leave empty to use the page name" onChange={(value) => handleContentChange('title', value)} />
                <label className="block"><span className="mb-1 block text-xs font-medium text-slate-600">Heading level</span><select className={inputClass} value={content.headingTag || 'h1'} onChange={(event) => handleContentChange('headingTag', event.target.value)}>{['h1', 'h2', 'h3'].map((tag) => <option key={tag} value={tag}>{tag.toUpperCase()}</option>)}</select></label>
                <label className="block"><span className="mb-1 block text-xs font-medium text-slate-600">Description</span><textarea rows={3} value={content.description || ''} onChange={(event) => handleContentChange('description', event.target.value)} placeholder="Optional supporting text" className={inputClass} /></label>
                <label className="block"><span className="mb-1 block text-xs font-medium text-slate-600">Breadcrumb position</span><select className={inputClass} value={content.navigationPosition || 'below'} onChange={(event) => handleContentChange('navigationPosition', event.target.value)}><option value="below">Below title</option><option value="above">Above title</option></select></label>
            </div> : null}

            <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                    type="checkbox"
                    checked={content?.showHome !== false}
                    onChange={(event) => handleContentChange('showHome', event.target.checked)}
                />
                Show home link
            </label>

            {content?.showHome !== false ? (
                <div className="grid gap-3 rounded-lg border border-slate-200 p-3">
                    <Field
                        label="Home label"
                        value={content?.homeLabel}
                        placeholder="Home"
                        onChange={(value) => handleContentChange('homeLabel', value)}
                    />
                    <Field
                        label="Home link"
                        value={content?.homeLink}
                        placeholder="/"
                        onChange={(value) => handleContentChange('homeLink', value)}
                    />
                </div>
            ) : null}

            <details className="rounded-lg border border-slate-200 bg-slate-50/70">
                <summary className="cursor-pointer px-3 py-2 text-xs font-semibold text-slate-700">
                    Optional middle item
                </summary>
                <div className="grid gap-3 border-t border-slate-200 bg-white p-3">
                    <Field
                        label="Label"
                        value={content?.parentLabel}
                        placeholder="Products"
                        onChange={(value) => handleContentChange('parentLabel', value)}
                    />
                    <Field
                        label="Link"
                        value={content?.parentLink}
                        placeholder="/country"
                        onChange={(value) => handleContentChange('parentLink', value)}
                    />
                </div>
            </details>

            <details className="rounded-lg border border-slate-200 bg-slate-50/70">
                <summary className="cursor-pointer px-3 py-2 text-xs font-semibold text-slate-700">
                    Current label override
                </summary>
                <div className="border-t border-slate-200 bg-white p-3">
                    <Field
                        label="Custom current label"
                        value={content?.currentLabel}
                        placeholder="Leave empty to use page or package name"
                        onChange={(value) => handleContentChange('currentLabel', value)}
                    />
                </div>
            </details>

            <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600">Separator</span>
                <select
                    value={content?.separator || 'chevron'}
                    onChange={(event) => handleContentChange('separator', event.target.value)}
                    className={inputClass}
                >
                    <option value="chevron">Chevron</option>
                    <option value="double-arrow">Double arrow</option>
                    <option value="slash">Slash</option>
                    <option value="dot">Dot</option>
                    <option value="arrow">Arrow</option>
                </select>
            </label>
        </div>
    );
}
