import { lazy, Suspense, useRef, useState } from "react";

import BaseRichTextEditor from "./BaseRichTextEditor";
import { applyEditorImageDefaults, resolveImageUrl } from "./utils/images";

const MediaManagerModal = lazy(() => import("@backend/modal/media/MediaManagerModal"));

const MINI_TOOLBAR_OPTIONS = [
    ["bold", "italic", "underline"],
    [{ list: "ordered" }, { list: "bullet" }],
    [{ align: [] }],
    ["link"],
    ["clean"],
];

const MINI_FORMATS = ["bold", "italic", "underline", "list", "align", "link"];
const MINI_IMAGE_TOOLBAR_OPTIONS = [
    ...MINI_TOOLBAR_OPTIONS.slice(0, -1),
    ["image"],
    MINI_TOOLBAR_OPTIONS.at(-1),
];
const MINI_IMAGE_FORMATS = [...MINI_FORMATS, "image"];
const MINI_COLOR_TOOLBAR_OPTIONS = [[{ color: [] }], ...MINI_TOOLBAR_OPTIONS];
const MINI_COLOR_FORMATS = [...MINI_FORMATS, "color"];

export default function MiniTextEditor({
    value = "",
    onChange,
    placeholder = "Write content...",
    minHeight = 120,
    maxHeight = 200,
    className = "rounded-lg border border-slate-200 shadow-sm",
    disabled = false,
    semanticHtml = false,
    allowImage = false,
    allowColor = false,
    resizable = false,
}) {
    const [mediaOpen, setMediaOpen] = useState(false);
    const editorRef = useRef(null);
    const selectionRef = useRef(null);

    const openMedia = (editor) => {
        editorRef.current = editor;
        selectionRef.current = editor?.getSelection(true);
        setMediaOpen(true);
    };

    const insertImage = (selected) => {
        const editor = editorRef.current;
        const imageUrl = resolveImageUrl(selected);

        if (editor && imageUrl) {
            const range = selectionRef.current || editor.getSelection(true) || {
                index: editor.getLength(),
                length: 0,
            };
            editor.insertEmbed(range.index, "image", imageUrl, "user");
            editor.insertText(range.index + 1, "\n", "user");
            applyEditorImageDefaults(editor);
            editor.setSelection(range.index + 2, 0, "silent");
        }

        selectionRef.current = null;
        setMediaOpen(false);
    };

    return (
        <>
            <div
                className={`mini-rich-text-editor overflow-hidden bg-white transition focus-within:border-sky-300 focus-within:ring-4 focus-within:ring-sky-50 ${disabled ? "opacity-70" : ""} ${className}`}
            >
                <style>
                    {`
                    .mini-rich-text-editor .ql-toolbar {
                        border: 0;
                        border-bottom: 1px solid #e2e8f0;
                        background: linear-gradient(180deg, #ffffff 0%, #f8fafc 100%);
                        padding: 8px 10px;
                        display: flex;
                        flex-wrap: wrap;
                        gap: 5px;
                    }
                    .mini-rich-text-editor .ql-toolbar .ql-formats {
                        margin-right: 6px;
                        display: inline-flex;
                        align-items: center;
                        gap: 2px;
                    }
                    .mini-rich-text-editor .ql-toolbar button {
                        width: 28px;
                        height: 28px;
                        border-radius: 7px;
                        color: #475569;
                        transition: background-color 150ms ease, color 150ms ease;
                    }
                    .mini-rich-text-editor .ql-toolbar button:hover {
                        background: #f1f5f9;
                        color: #334155;
                    }
                    .mini-rich-text-editor .ql-toolbar button:focus-visible {
                        outline: 2px solid #7dd3fc;
                        outline-offset: 1px;
                    }
                    .mini-rich-text-editor .ql-toolbar button.ql-active {
                        background: #e0f2fe;
                        color: #0369a1;
                    }
                    .mini-rich-text-editor .ql-toolbar button svg {
                        width: 16px;
                        height: 16px;
                    }
                    .mini-rich-text-editor .ql-container {
                        border: 0;
                        font-size: 0.875rem;
                        font-family: inherit;
                    }
                    .mini-rich-text-editor .ql-editor {
                        min-height: ${minHeight}px;
                        max-height: ${maxHeight}px;
                        color: #334155;
                        padding: 12px 14px;
                        line-height: 1.6;
                        overflow-y: auto;
                        resize: ${resizable ? "vertical" : "none"};
                    }
                    .mini-rich-text-editor .ql-editor p {
                        margin-bottom: 0.35rem;
                    }
                    .mini-rich-text-editor .ql-editor p:last-child {
                        margin-bottom: 0;
                    }
                    .mini-rich-text-editor .ql-editor.ql-blank::before {
                        color: #94a3b8;
                        font-style: normal;
                        left: 14px;
                        right: 14px;
                    }
                    `}
                </style>
                <BaseRichTextEditor
                    disabled={disabled}
                    formats={allowImage ? MINI_IMAGE_FORMATS : allowColor ? MINI_COLOR_FORMATS : MINI_FORMATS}
                    maxHeight={maxHeight}
                    minHeight={minHeight}
                    onChange={onChange}
                    onEditorReady={(editor) => {
                        editorRef.current = editor;
                    }}
                    onImageRequest={allowImage ? openMedia : undefined}
                    placeholder={placeholder}
                    semanticHtml={semanticHtml}
                    toolbarOptions={allowImage ? MINI_IMAGE_TOOLBAR_OPTIONS : allowColor ? MINI_COLOR_TOOLBAR_OPTIONS : MINI_TOOLBAR_OPTIONS}
                    value={value}
                />
            </div>

            {allowImage && mediaOpen ? (
                <Suspense fallback={null}>
                    <MediaManagerModal
                        isOpen
                        onClose={() => setMediaOpen(false)}
                        onSelect={insertImage}
                        fileType="image"
                        multiSelect={false}
                        multiUpload={false}
                    />
                </Suspense>
            ) : null}
        </>
    );
}
