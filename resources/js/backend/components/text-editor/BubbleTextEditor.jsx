import { useMemo, useRef } from 'react';

import BaseRichTextEditor from './BaseRichTextEditor';
import floatBubbleToolbar from './utils/floatBubbleToolbar';
import { applyTextStyle, setupTextDropdown, TEXT_STYLES } from './utils/textDropdown';
import 'quill/dist/quill.bubble.css';
import './BubbleTextEditor.css';

const DEFAULT_TOOLS = ['bold', 'italic', 'color', 'link'];
const TOOLS = {
    bold: { control: 'bold', format: 'bold' },
    italic: { control: 'italic', format: 'italic' },
    underline: { control: 'underline', format: 'underline' },
    strike: { control: 'strike', format: 'strike' },
    color: { control: { color: [] }, format: 'color' },
    background: { control: { background: [] }, format: 'background' },
    link: { control: 'link', format: 'link' },
    align: { control: { align: [] }, format: 'align' },
    bullet: { control: { list: 'bullet' }, format: 'list' },
    ordered: { control: { list: 'ordered' }, format: 'list' },
    clean: { control: 'clean' },
    text: { control: { block: Object.keys(TEXT_STYLES) }, formats: ['header', 'list'] },
};

/** Configure tools per field; include 'text' for the heading/list dropdown. */
export default function BubbleTextEditor({
    value = '', onChange, tools = DEFAULT_TOOLS, placeholder = 'Write content...',
    minHeight = 80, maxHeight = 200, disabled = false,
    className = '', semanticHtml = true,
}) {
    const cleanupRef = useRef(null);
    const toolsKey = [...new Set((Array.isArray(tools) ? tools : DEFAULT_TOOLS)
        .filter((tool) => Object.hasOwn(TOOLS, tool)))].join('|');
    const options = useMemo(() => {
        const selected = toolsKey ? toolsKey.split('|').map((key) => TOOLS[key]) : [];
        return {
            toolbar: selected.length ? {
                container: [selected.map((tool) => tool.control)],
                handlers: { block: applyTextStyle },
            } : false,
            formats: [...new Set(selected.flatMap((tool) => tool.formats || [tool.format]).filter(Boolean))],
        };
    }, [toolsKey]);

    return <div className={`bubble-text-editor rounded-lg border border-slate-200 bg-white focus-within:border-sky-400 ${disabled ? 'opacity-60' : ''} ${className}`}>
        <BaseRichTextEditor value={value} onChange={onChange} theme={options.toolbar ? 'bubble' : null}
            toolbarOptions={options.toolbar} formats={options.formats} semanticHtml={semanticHtml}
            placeholder={placeholder} minHeight={minHeight} maxHeight={maxHeight} disabled={disabled}
            onEditorReady={(editor) => {
                cleanupRef.current?.();
                if (!editor?.theme.tooltip) {
                    cleanupRef.current = null;
                    return;
                }
                const stopFloating = floatBubbleToolbar(editor);
                const stopDropdown = setupTextDropdown(editor);
                cleanupRef.current = () => { stopDropdown(); stopFloating(); };
            }} />
    </div>;
}
