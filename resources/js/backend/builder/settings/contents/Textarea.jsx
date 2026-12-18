export default function Textarea({ section, handleContentChange }) {
  return (
    <>
        <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
            <textarea
            type="text"
            value={section.content.title || ''}
            onChange={(e) => handleContentChange('title', e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            > </textarea>
        </div>
        </>
  );
}
