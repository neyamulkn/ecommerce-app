import { lazy, Suspense, useRef, useState } from "react";

import BaseRichTextEditor from "@backend/components/text-editor/BaseRichTextEditor";
import { applyEditorImageDefaults, resolveImageUrl } from "@backend/components/text-editor/utils/images";

const MediaManagerModal = lazy(() => import("@backend/modal/media/MediaManagerModal"));

const TOOLBAR = [
    ["bold", "italic", "underline"],
    [{ list: "ordered" }, { list: "bullet" }],
    [{ align: [] }],
    ["link", "image"],
    ["clean"],
];
const FORMATS = ["bold", "italic", "underline", "list", "align", "link", "image"];

export default function EmailTemplateContentEditor({
    value,
    onChange,
    disabled,
    onEditorReady,
    minHeight = 260,
    maxHeight = 520,
}) {
    const [mediaOpen, setMediaOpen] = useState(false);
    const editorRef = useRef(null);
    const selectionRef = useRef(null);

    const requestImage = (editor) => {
        editorRef.current = editor;
        selectionRef.current = editor?.getSelection(true);
        setMediaOpen(true);
    };

    const insertImage = (selected) => {
        const editor = editorRef.current;
        const imageUrl = resolveImageUrl(selected);
        if (editor && imageUrl) {
            const range = selectionRef.current || { index: editor.getLength(), length: 0 };
            editor.insertEmbed(range.index, "image", imageUrl, "user");
            editor.insertText(range.index + 1, "\n", "user");
            applyEditorImageDefaults(editor);
            editor.setSelection(range.index + 2, 0, "silent");
        }
        setMediaOpen(false);
    };

    return (
        <>
            <div className={`email-template-editor overflow-hidden rounded-lg border border-slate-200 bg-white ${disabled ? "opacity-70" : ""}`}>
                <style>{`
                    .email-template-editor .ql-toolbar { border:0; border-bottom:1px solid #e2e8f0; padding:8px 10px; }
                    .email-template-editor .ql-container { border:0; font-family:inherit; font-size:.875rem; }
                    .email-template-editor .ql-editor { min-height:${minHeight}px; max-height:${maxHeight}px; overflow-y:auto; resize:vertical; padding:12px 14px; color:#334155; line-height:1.6; }
                `}</style>
                <BaseRichTextEditor
                    disabled={disabled}
                    formats={FORMATS}
                    maxHeight={maxHeight}
                    minHeight={minHeight}
                    onChange={onChange}
                    onEditorReady={(editor) => {
                        editorRef.current = editor;
                        onEditorReady?.(editor);
                    }}
                    onImageRequest={requestImage}
                    placeholder="Write the email content..."
                    semanticHtml={false}
                    toolbarOptions={TOOLBAR}
                    value={value}
                />
            </div>
            {mediaOpen ? (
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
