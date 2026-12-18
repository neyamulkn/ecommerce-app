import { Upload } from "lucide-react";
import React from "react";

import { getUploadAcceptForFileType, getUploadHelpText, getUploadTitleText } from "./mediaUploadRules";

const MediaUploadDropzone = ({ fileInputRef, mediaSettings, multiUpload, fileType = "all", onFiles }) => {
    const accept = getUploadAcceptForFileType(mediaSettings, fileType);
    const helpText = getUploadHelpText(mediaSettings, fileType);
    const titleText = getUploadTitleText(mediaSettings, fileType);

    return (
        <div
            title={titleText}
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
                event.preventDefault();
                onFiles(event.dataTransfer.files);
            }}
            className="border-2 border-dashed border-gray-300 rounded-lg mb-2 p-5 cursor-pointer transition hover:border-blue-400 hover:bg-blue-50 flex flex-col items-center justify-center min-h-25"
        >
            <Upload size={32} className="mx-auto mb-2 text-gray-400" />
            <p>Drag & drop or click to upload</p>
            <p className="text-xs text-gray-500 mt-1">
                {helpText}
            </p>
            <input
                ref={fileInputRef}
                type="file"
                hidden
                multiple={multiUpload}
                onChange={(event) => onFiles(event.target.files)}
                accept={accept}
            />
        </div>
    );
};

export default React.memo(MediaUploadDropzone);
