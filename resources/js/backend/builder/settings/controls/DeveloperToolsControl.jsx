import GroupHeader from './GroupHeader';

const inputClassName = 'w-full rounded border border-gray-300 px-3 py-2 text-sm text-gray-600 focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-100';

export default function DeveloperToolsControl({
    settings = {},
    onChange,
    scopeLabel = 'element',
}) {
    return (
        <GroupHeader
            id={`developer_tools_${scopeLabel}`}
            title="Developer Tools"
            defaultOpen={false}
        >
            <p className="mb-3 text-[10px] leading-4 text-gray-400">
                Optional controls for developers. Custom CSS is limited to this {scopeLabel}.
            </p>

            <label className="mb-1 block text-xs font-medium text-gray-500">CSS ID</label>
            <input
                type="text"
                value={settings.cssId || ''}
                onChange={(event) => onChange('cssId', event.target.value)}
                className={`${inputClassName} mb-3`}
                placeholder={`${scopeLabel}-name`}
                autoComplete="off"
                spellCheck={false}
            />

            <label className="mb-1 block text-xs font-medium text-gray-500">CSS Classes</label>
            <input
                type="text"
                value={settings.customClass || ''}
                onChange={(event) => onChange('customClass', event.target.value)}
                className={`${inputClassName} mb-3`}
                placeholder="class-one class-two"
                autoComplete="off"
                spellCheck={false}
            />

            <label className="mb-1 block text-xs font-medium text-gray-500">Custom CSS</label>
            <textarea
                value={settings.customCSS || ''}
                onChange={(event) => onChange('customCSS', event.target.value)}
                className={`${inputClassName} min-h-32 resize-y font-mono text-xs leading-5`}
                placeholder={'color: #111827;\n\n&:hover {\n  opacity: 0.9;\n}'}
                spellCheck={false}
            />
            <p className="mt-2 text-[10px] leading-4 text-gray-400">
                Use <code className="rounded bg-gray-100 px-1">&amp;</code> for this {scopeLabel}, for example <code className="rounded bg-gray-100 px-1">&amp;:hover</code>.
            </p>
        </GroupHeader>
    );
}
