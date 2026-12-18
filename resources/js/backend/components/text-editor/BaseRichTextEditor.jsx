import Quill from "quill";
import { useEffect, useRef } from "react";

import { EMPTY_HTML, normalizeHtml, sanitizeHtml } from "./utils/html";
import "quill/dist/quill.snow.css";

export default function BaseRichTextEditor({
    disabled = false,
    formats = [],
    maxHeight = 200,
    minHeight = 120,
    onChange,
    onEditorReady,
    onImageRequest,
    placeholder = "Write content...",
    semanticHtml = false,
    theme = "snow",
    toolbarOptions = [],
    value = "",
}) {
    const editorRef = useRef(null);
    const quillRef = useRef(null);
    const onChangeRef = useRef(onChange);
    const onEditorReadyRef = useRef(onEditorReady);
    const onImageRequestRef = useRef(onImageRequest);
    const lastValueRef = useRef(normalizeHtml(sanitizeHtml(value || "")));

    useEffect(() => {
        onChangeRef.current = onChange;
    }, [onChange]);

    useEffect(() => {
        onEditorReadyRef.current = onEditorReady;
        onImageRequestRef.current = onImageRequest;
    }, [onEditorReady, onImageRequest]);

    useEffect(() => {
        const normalizedValue = normalizeHtml(sanitizeHtml(value || ""));
        const quill = quillRef.current;

        if (!quill) {
            lastValueRef.current = normalizedValue;
            return;
        }

        const currentHtml = normalizeHtml(sanitizeHtml(editorHtml(quill, semanticHtml)));
        if (currentHtml === normalizedValue || lastValueRef.current === normalizedValue) return;

        quill.clipboard.dangerouslyPasteHTML(normalizedValue || EMPTY_HTML, "silent");
        lastValueRef.current = normalizedValue;
    }, [semanticHtml, value]);

    useEffect(() => {
        if (!editorRef.current || quillRef.current) return undefined;

        let quill;
        quill = new Quill(editorRef.current, {
            theme,
            formats,
            modules: {
                toolbar: onImageRequestRef.current
                    ? {
                        container: toolbarOptions,
                        handlers: {
                            image: () => onImageRequestRef.current?.(quill),
                        },
                    }
                    : toolbarOptions,
                history: {
                    delay: 700,
                    maxStack: 50,
                    userOnly: true,
                },
            },
            placeholder,
        });

        quill.root.style.minHeight = `${minHeight}px`;
        quill.root.style.maxHeight = `${maxHeight}px`;
        quill.clipboard.dangerouslyPasteHTML(lastValueRef.current || EMPTY_HTML, "silent");

        const handleChange = (_delta, _oldDelta, source) => {
            if (source === "silent") return;

            const nextHtml = normalizeHtml(sanitizeHtml(editorHtml(quill, semanticHtml)));
            if (nextHtml === lastValueRef.current) return;

            lastValueRef.current = nextHtml;
            onChangeRef.current?.(nextHtml);
        };

        quill.on("text-change", handleChange);
        quillRef.current = quill;
        onEditorReadyRef.current?.(quill);

        return () => {
            quill.off("text-change", handleChange);
            quill.disable();
            quillRef.current = null;
            onEditorReadyRef.current?.(null);
            quill.getModule('toolbar')?.container?.remove();
            quill.container.replaceChildren();
            quill.container.classList.remove('ql-container', 'ql-snow', 'ql-bubble', 'ql-disabled');
        };
    }, [formats, maxHeight, minHeight, placeholder, semanticHtml, theme, toolbarOptions]);

    useEffect(() => {
        quillRef.current?.enable(!disabled);
        if (disabled) quillRef.current?.theme.tooltip?.hide();
    }, [disabled, formats, theme, toolbarOptions]);

    return <div ref={editorRef} />;
}

function editorHtml(editor, semanticHtml) {
    return semanticHtml && typeof editor.getSemanticHTML === "function"
        ? editor.getSemanticHTML()
        : editor.root.innerHTML;
}
