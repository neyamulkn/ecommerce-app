export default function UploadProgress({ uploadProgress }) {
    if (!uploadProgress?.active) return null;

    return (
        <div className="mb-2 rounded border border-blue-200 bg-blue-50 p-2">
            <div className="mb-1 flex items-center justify-between text-xs text-blue-700">
                <span>{uploadProgress.label}</span>
                <span>{uploadProgress.percent}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded bg-blue-100">
                <div className="h-full bg-blue-600 transition-all" style={{ width: `${uploadProgress.percent}%` }} />
            </div>
        </div>
    );
}
