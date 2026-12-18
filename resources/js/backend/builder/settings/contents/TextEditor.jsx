import RichTextEditor from '@/backend/components/text-editor/TextEditor';

export default function TextEditor({handleContentChange, section }) {
    return (
        <div className="mb-4">
            <label htmlFor="content" className="block text-sm font-medium text-gray-700 mb-1">Content</label>
            <RichTextEditor content={section?.content?.html} handleContentChange={handleContentChange} />
        </div>
    )
}
