import { XCircle } from "lucide-react";
import React from "react";

const MediaUploadQueue = ({ uploadQueue, onCancel }) => {
    if (!uploadQueue.length) return null;

    return (
        <div className="px-4 overflow-y-auto">
            {uploadQueue.map((item) => (
                <div key={item.id} className="mb-2 flex items-center gap-2">
                    <div className="flex-1">
                        <p className="text-xs text-gray-600">{item.file.name}</p>
                        <div className="w-full h-4 bg-gray-200 rounded">
                            <div
                                className={`h-full text-white text-xs text-center ${item.status === "error" ? "bg-red-500" : "bg-blue-500"} rounded`}
                                style={{ width: `${item.progress}%` }}
                            >
                                {item.status === "error" ? item.msg : "Uploading..."}
                            </div>
                        </div>
                    </div>
                    {(item.status === "uploading" || item.status === "error") && (
                        <button type="button" onClick={() => onCancel(item.id)} className="text-red-500 mt-4">
                            <XCircle size={16} />
                        </button>
                    )}
                </div>
            ))}
        </div>
    );
};

export default React.memo(MediaUploadQueue);
